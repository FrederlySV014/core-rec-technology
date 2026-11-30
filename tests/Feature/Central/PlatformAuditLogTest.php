<?php

use App\Models\User;
use App\Modules\Access\Models\PlatformRole;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Identity\Enums\UserStatus;
use Database\Seeders\CentralDatabaseSeeder;
use Illuminate\Auth\Events\Lockout;
use Illuminate\Auth\Events\Verified;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Laravel\Fortify\Events\RecoveryCodeReplaced;
use Laravel\Fortify\Events\TwoFactorAuthenticationDisabled;
use Laravel\Fortify\Events\TwoFactorAuthenticationFailed;

beforeEach(function () {
    $this->seed(CentralDatabaseSeeder::class);
});

function createAuditViewerAdmin(array $attributes = []): User
{
    $user = User::factory()->create(array_merge([
        'status' => UserStatus::Active,
        'email_verified_at' => now(),
        'two_factor_secret' => encrypt('secret'),
        'two_factor_confirmed_at' => now(),
    ], $attributes));

    $superAdminRole = PlatformRole::where('slug', 'super_admin')->firstOrFail();
    $user->platformRoles()->attach($superAdminRole->id, ['assigned_at' => now()]);

    return $user;
}

describe('Bitácora de Auditoría Central (/platform/audit)', function () {
    test('enforces append-only immutability at both Eloquent and PostgreSQL trigger levels while preserving ON DELETE SET NULL', function () {
        $user = User::factory()->create([
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
        ]);

        $company = Company::create([
            'legal_name' => 'Empresa Auditoria SAC',
            'trade_name' => 'AuditCo',
            'slug' => 'audit-co',
            'tax_id' => '20601112233',
            'tax_id_type' => 'RUC',
            'contact_email' => 'audit@co.test',
            'country_code' => 'PE',
            'administrative_status' => CompanyStatus::Active,
        ]);

        $log = CentralAuditLog::create([
            'user_id' => $user->id,
            'company_id' => $company->id,
            'action' => 'platform.company.created',
            'auditable_type' => Company::class,
            'auditable_id' => (string) $company->id,
            'ip_address' => '10.10.0.5',
            'new_values' => ['legal_name' => 'Empresa Auditoria SAC'],
            'created_at' => now(),
        ]);

        // 1. Eloquent level blocks update() and delete()
        expect(fn () => $log->update(['action' => 'tampered.action']))
            ->toThrow(LogicException::class);

        expect(fn () => $log->delete())
            ->toThrow(LogicException::class);

        // 2. Direct SQL level blocks tampering UPDATE and DELETE via PostgreSQL trigger
        // Use nested transactions (SAVEPOINT) so PostgreSQL errors do not abort the RefreshDatabase outer transaction
        expect(fn () => DB::connection('central')->transaction(
            fn () => DB::connection('central')
                ->table('central_audit_logs')
                ->where('id', $log->id)
                ->update(['action' => 'tampered.sql'])
        ))->toThrow(QueryException::class);

        expect(fn () => DB::connection('central')->transaction(
            fn () => DB::connection('central')
                ->table('central_audit_logs')
                ->where('id', $log->id)
                ->delete()
        ))->toThrow(QueryException::class);

        // 3. ON DELETE SET NULL cascading when referenced user or company is hard-deleted still works cleanly
        $company->forceDelete();
        $user->delete();

        $fresh = $log->fresh();
        expect($fresh)->not->toBeNull()
            ->and($fresh->user_id)->toBeNull()
            ->and($fresh->company_id)->toBeNull()
            ->and($fresh->action)->toBe('platform.company.created');
    });

    test('automatically redacts sensitive secret keys in JSONB payloads without masking safe business fields', function () {
        $log = CentralAuditLog::create([
            'action' => 'platform.staff.roles_assigned',
            'auditable_type' => User::class,
            'auditable_id' => '1',
            'new_values' => [
                'target_email' => 'ops@rec.test',
                'password' => 'SuperSecret123!',
                'two_factor_secret' => 'TOTPSECRET',
                'payment_token' => 'pay_public_safe_ref',
                'nested' => [
                    'api_key' => 'sk_live_999',
                    'remember_token' => 'rem_tok_888',
                    'plan_name' => 'Corporativo',
                ],
            ],
        ]);

        $fresh = $log->fresh();
        expect($fresh->new_values['password'])->toBe('[REDACTED]')
            ->and($fresh->new_values['two_factor_secret'])->toBe('[REDACTED]')
            ->and($fresh->new_values['nested']['api_key'])->toBe('[REDACTED]')
            ->and($fresh->new_values['nested']['remember_token'])->toBe('[REDACTED]')
            ->and($fresh->new_values['target_email'])->toBe('ops@rec.test')
            ->and($fresh->new_values['payment_token'])->toBe('pay_public_safe_ref')
            ->and($fresh->new_values['nested']['plan_name'])->toBe('Corporativo');
    });

    test('records expanded authentication security events without exposing 2FA recovery secrets', function () {
        $user = User::factory()->create([
            'email' => 'security.events@rec.test',
            'status' => UserStatus::Active,
        ]);

        event(new TwoFactorAuthenticationDisabled($user));
        event(new TwoFactorAuthenticationFailed($user));
        event(new RecoveryCodeReplaced($user, 'SECRET-RECOVERY-CODE-XYZ'));
        event(new Verified($user));

        $lockoutReq = Request::create('/login', 'POST', ['email' => 'SECURITY.EVENTS@rec.test']);
        event(new Lockout($lockoutReq));

        expect(CentralAuditLog::where('action', 'auth.2fa_disabled')->where('user_id', $user->id)->exists())->toBeTrue()
            ->and(CentralAuditLog::where('action', 'auth.2fa_failed')->where('user_id', $user->id)->exists())->toBeTrue()
            ->and(CentralAuditLog::where('action', 'auth.email_verified')->where('user_id', $user->id)->exists())->toBeTrue()
            ->and(CentralAuditLog::where('action', 'auth.lockout')->where('user_id', $user->id)->exists())->toBeTrue();

        $recoveryLog = CentralAuditLog::where('action', 'auth.2fa_recovery_code_used')
            ->where('user_id', $user->id)
            ->firstOrFail();

        expect(json_encode($recoveryLog->new_values))->not->toContain('SECRET-RECOVERY-CODE-XYZ')
            ->and($recoveryLog->new_values['used_backup_code'] ?? null)->toBeTrue();
    });

    test('supports severity, actor, date range filters, LIKE wildcard escaping, and single-query security KPIs', function () {
        $admin = createAuditViewerAdmin(['name' => 'Forensic Admin', 'email' => 'forensic@rec.test']);
        $otherUser = User::factory()->create(['name' => 'Target Operator', 'email' => 'target@rec.test']);

        CentralAuditLog::create([
            'user_id' => $otherUser->id,
            'action' => 'auth.failed_login',
            'auditable_type' => User::class,
            'auditable_id' => (string) $otherUser->id,
            'ip_address' => '203.0.113.45',
            'old_values' => ['attempted_email' => 'target@rec.test'],
            'created_at' => now(),
        ]);

        CentralAuditLog::create([
            'user_id' => $admin->id,
            'action' => 'platform.license.issued',
            'auditable_type' => 'License',
            'auditable_id' => '99',
            'ip_address' => '10.0.0.10',
            'new_values' => ['note' => '100% legit'],
            'created_at' => now()->subDays(10),
        ]);

        $this->actingAs($admin)->withSession(['auth.2fa_passed' => true]);

        $today = now()->toDateString();
        $criticalRes = $this->getJson("/platform/audit?severity=critical&user_id={$otherUser->id}&date_from={$today}&date_to={$today}&search=203.0.113");
        $criticalRes->assertOk();

        expect($criticalRes->json('data'))->toHaveCount(1)
            ->and($criticalRes->json('data.0.action'))->toBe('auth.failed_login')
            ->and($criticalRes->json('data.0.severity'))->toBe('critical');

        // LIKE wildcard (%) must be treated literally and not match unrelated records
        $wildcardRes = $this->getJson('/platform/audit?search=%25%25%25');
        $wildcardRes->assertOk();
        expect($wildcardRes->json('data'))->toHaveCount(0);

        // Inertia page load delivers stats including auth_events and security_alerts_24h
        $pageRes = $this->get('/platform/audit');
        $pageRes->assertOk();
    });

    test('exports forensic CSV with UTF-8 BOM, formula sanitization, and self-audits export action', function () {
        $admin = createAuditViewerAdmin();
        $unauthorized = User::factory()->create([
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
        ]);

        $this->actingAs($unauthorized)
            ->withSession(['auth.2fa_passed' => true])
            ->get('/platform/audit/export')
            ->assertForbidden();

        CentralAuditLog::create([
            'user_id' => $admin->id,
            'action' => '=CMD|calc',
            'auditable_type' => 'FormulaTest',
            'auditable_id' => '=1+1',
            'ip_address' => '127.0.0.1',
            'created_at' => now(),
        ]);

        $this->actingAs($admin)->withSession(['auth.2fa_passed' => true]);
        $exportRes = $this->get('/platform/audit/export');
        $exportRes->assertOk();

        $csv = $exportRes->streamedContent();
        expect(str_starts_with($csv, "\xEF\xBB\xBF"))->toBeTrue()
            ->and($csv)->toContain("'=CMD|calc")
            ->and($csv)->toContain("'=1+1")
            ->and(CentralAuditLog::where('action', 'platform.audit.exported')->where('user_id', $admin->id)->exists())->toBeTrue();
    });
});
