<?php

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Models\PlatformRole;
use App\Modules\Access\Notifications\PlatformOperatorOnboardingNotification;
use App\Modules\Access\Services\PlatformAuthorizationService;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Enums\UserStatus;
use App\Modules\Identity\Models\Membership;
use Database\Seeders\CentralDatabaseSeeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;

beforeEach(function () {
    $this->seed(CentralDatabaseSeeder::class);
});

function createPlatformAdminUser(array $attributes = []): User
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

describe('Parte B: Plataforma SaaS - Gestión de Personal y Accesos', function () {
    test('unauthorized users and operators without permission cannot view platform staff', function () {
        $user = User::factory()->create([
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
            'two_factor_secret' => encrypt('secret'),
            'two_factor_confirmed_at' => now(),
        ]);

        // Non-operator is denied
        $this->actingAs($user)
            ->withSession(['auth.2fa_passed' => true])
            ->get('/platform/staff')
            ->assertForbidden();

        // Operator with different role (e.g. support_agent without platform.staff.view) is denied
        $supportRole = PlatformRole::where('slug', 'support_agent')->firstOrFail();
        $user->platformRoles()->attach($supportRole->id, ['assigned_at' => now()]);

        $this->actingAs($user)
            ->withSession(['auth.2fa_passed' => true])
            ->get('/platform/staff')
            ->assertForbidden();
    });

    test('operator with platform.staff.view can list operators and available roles', function () {
        $admin = createPlatformAdminUser();

        $response = $this->actingAs($admin)
            ->withSession(['auth.2fa_passed' => true])
            ->getJson('/platform/staff');

        $response->assertOk()
            ->assertJsonStructure([
                'operators',
                'platformRoles',
                'canManage',
            ]);

        expect($response->json('canManage'))->toBeTrue();
        expect(collect($response->json('operators'))->pluck('email'))->toContain($admin->email);
    });

    test('operator with platform.staff.manage can onboard new operator and assign roles', function () {
        $admin = createPlatformAdminUser();
        $salesRole = PlatformRole::where('slug', 'sales_operator')->firstOrFail();

        $response = $this->actingAs($admin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/staff', [
                'email' => 'nuevo.operador@platform.test',
                'name' => 'Carlos Operador',
                'role_ids' => [$salesRole->id],
            ]);

        $response->assertCreated();

        $newOperator = User::where('email', 'nuevo.operador@platform.test')->first();
        expect($newOperator)->not->toBeNull()
            ->and($newOperator->name)->toBe('Carlos Operador')
            ->and($newOperator->status)->toBe(UserStatus::Active)
            ->and($newOperator->platformRoles)->toHaveCount(1)
            ->and($newOperator->platformRoles->first()->slug)->toBe('sales_operator');

        $auditLog = CentralAuditLog::where('action', 'platform.staff.roles_assigned')
            ->where('auditable_id', (string) $newOperator->id)
            ->first();
        expect($auditLog)->not->toBeNull();
    });

    test('suspending platform access disables SaaS operations without deleting user or company memberships', function () {
        $admin = createPlatformAdminUser();

        // Operator has both platform role and an active membership in Company A
        $operator = User::factory()->create([
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
            'two_factor_secret' => encrypt('secret'),
            'two_factor_confirmed_at' => now(),
        ]);
        $supportRole = PlatformRole::where('slug', 'support_agent')->firstOrFail();
        $operator->platformRoles()->attach($supportRole->id, ['assigned_at' => now()]);

        $company = Company::create([
            'legal_name' => 'Comercial Andina S.A.C.',
            'trade_name' => 'Andina Store',
            'slug' => 'andina-store',
            'tax_id' => '20123456789',
            'tax_id_type' => 'RUC',
            'contact_email' => 'admin@andina.test',
            'country_code' => 'PE',
            'administrative_status' => CompanyStatus::Active,
        ]);

        $membership = Membership::create([
            'company_id' => $company->id,
            'user_id' => $operator->id,
            'status' => MembershipStatus::Active,
            'joined_at' => now(),
        ]);

        $platformAuth = app(PlatformAuthorizationService::class);
        expect($platformAuth->isOperator($operator))->toBeTrue();

        // Suspend operator's platform access (with mandatory audit reason)
        $suspendResponse = $this->actingAs($admin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/staff/{$operator->id}/toggle-suspension", [
                'reason' => 'Suspensión preventiva por revisión operativa',
            ]);
        $suspendResponse->assertOk();

        // Platform access is now denied
        expect($platformAuth->isOperator($operator->fresh()))->toBeFalse();
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->get('/platform/companies')
            ->assertForbidden();

        // Global user status remains Active
        expect($operator->fresh()->status)->toBe(UserStatus::Active);

        // Membership in Company A remains Active
        expect($membership->fresh()->status)->toBe(MembershipStatus::Active);

        // Reactivate platform access
        $reactivateResponse = $this->actingAs($admin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/staff/{$operator->id}/toggle-suspension");
        $reactivateResponse->assertOk();
        expect($platformAuth->isOperator($operator->fresh()))->toBeTrue();
    });

    test('revoking platform access detaches platform roles while preserving user and company memberships', function () {
        $admin = createPlatformAdminUser();

        $operator = User::factory()->create(['status' => UserStatus::Active, 'email_verified_at' => now()]);
        $supportRole = PlatformRole::where('slug', 'support_agent')->firstOrFail();
        $operator->platformRoles()->attach($supportRole->id, ['assigned_at' => now()]);

        $response = $this->actingAs($admin)
            ->withSession(['auth.2fa_passed' => true])
            ->deleteJson("/platform/staff/{$operator->id}", [
                'reason' => 'Desvinculación del equipo administrativo central',
            ]);
        $response->assertOk();

        expect($operator->fresh()->platformRoles)->toHaveCount(0);
        expect(User::where('id', $operator->id)->exists())->toBeTrue();

        $auditLog = CentralAuditLog::where('action', 'platform.staff.access_revoked')
            ->where('auditable_id', (string) $operator->id)
            ->first();
        expect($auditLog)->not->toBeNull();
    });

    test('platform strictly prevents revoking or suspending the last active administrator', function () {
        $soleAdmin = createPlatformAdminUser();

        // Attempting to revoke access from the sole admin fails
        $revokeResponse = $this->actingAs($soleAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->deleteJson("/platform/staff/{$soleAdmin->id}", [
                'reason' => 'Intento de auto-revocación siendo único administrador',
            ]);
        $revokeResponse->assertUnprocessable()
            ->assertJsonValidationErrors(['user']);

        // Attempting to suspend the sole admin fails
        $suspendResponse = $this->actingAs($soleAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/staff/{$soleAdmin->id}/toggle-suspension", [
                'reason' => 'Intento de auto-suspensión siendo único administrador',
            ]);
        $suspendResponse->assertUnprocessable()
            ->assertJsonValidationErrors(['user']);

        // Attempting to strip the admin role down to support_agent fails
        $supportRole = PlatformRole::where('slug', 'support_agent')->firstOrFail();
        $updateRolesResponse = $this->actingAs($soleAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->putJson("/platform/staff/{$soleAdmin->id}/roles", [
                'role_ids' => [$supportRole->id],
            ]);
        $updateRolesResponse->assertUnprocessable()
            ->assertJsonValidationErrors(['user']);

        // Adding a second admin enables managing the first admin safely
        $secondAdmin = createPlatformAdminUser();

        $allowedSuspend = $this->actingAs($secondAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/staff/{$soleAdmin->id}/toggle-suspension", [
                'reason' => 'Reemplazo autorizado tras incorporar segundo administrador',
            ]);
        $allowedSuspend->assertOk();
    });

    test('artisan platform:create-admin command provisions superadmin without hardcoded credentials', function () {
        $exitCode = Artisan::call('platform:create-admin', [
            'email' => 'primer.superadmin@rec-technology.test',
            '--name' => 'Admin Fundador',
            '--password' => 'PassSegura123#',
        ]);

        expect($exitCode)->toBe(0);

        $createdUser = User::where('email', 'primer.superadmin@rec-technology.test')->first();
        expect($createdUser)->not->toBeNull()
            ->and($createdUser->status)->toBe(UserStatus::Active)
            ->and($createdUser->email_verified_at)->not->toBeNull()
            ->and($createdUser->platformRoles->first()->slug)->toBe('super_admin');

        $log = CentralAuditLog::where('action', 'platform.admin_created')
            ->where('auditable_id', (string) $createdUser->id)
            ->first();
        expect($log)->not->toBeNull();
    });

    test('audit endpoint lists platform administrative actions', function () {
        $admin = createPlatformAdminUser();

        CentralAuditLog::create([
            'user_id' => $admin->id,
            'action' => 'platform.staff.test_event',
            'auditable_type' => 'App\Models\User',
            'auditable_id' => (string) $admin->id,
            'ip_address' => '127.0.0.1',
            'payload' => ['sample' => 'audit_data'],
            'created_at' => now(),
        ]);

        $response = $this->actingAs($admin)
            ->withSession(['auth.2fa_passed' => true])
            ->getJson('/platform/audit');
        $response->assertOk();
        expect(collect($response->json('data'))->pluck('action'))->toContain('platform.staff.test_event');
    });

    test('audit endpoint supports filtering by category, company_id and search text', function () {
        $admin = createPlatformAdminUser();

        $company = Company::create([
            'legal_name' => 'Corporación Auditada SAC',
            'trade_name' => 'CorpAudit',
            'slug' => 'corp-audit',
            'tax_id' => '20609998887',
            'tax_id_type' => 'RUC',
            'contact_email' => 'audit@corpaudit.pe',
            'country_code' => 'PE',
            'administrative_status' => CompanyStatus::Active,
        ]);

        CentralAuditLog::create([
            'user_id' => $admin->id,
            'company_id' => $company->id,
            'action' => 'tenant.migrations_executed',
            'auditable_type' => Company::class,
            'auditable_id' => (string) $company->id,
            'ip_address' => '10.0.0.25',
            'new_values' => ['database' => 'rec_tenant_99'],
            'created_at' => now(),
        ]);

        CentralAuditLog::create([
            'user_id' => $admin->id,
            'company_id' => null,
            'action' => 'platform.module.status_changed',
            'auditable_type' => 'App\Modules\Licensing\Models\Module',
            'auditable_id' => '5',
            'ip_address' => '10.0.0.26',
            'new_values' => ['status' => 'inactive'],
            'created_at' => now(),
        ]);

        // Filter by category = tenant and company_id
        $tenantResponse = $this->actingAs($admin)
            ->withSession(['auth.2fa_passed' => true])
            ->getJson("/platform/audit?category=tenant&company_id={$company->id}");

        $tenantResponse->assertOk();
        $actions = collect($tenantResponse->json('data'))->pluck('action')->all();
        expect($actions)->toContain('tenant.migrations_executed');
        expect($actions)->not->toContain('platform.module.status_changed');
        expect($tenantResponse->json('data.0.company.slug'))->toBe('corp-audit');

        // Inertia page load also shares auth.platform context
        $pageResponse = $this->actingAs($admin)
            ->withSession(['auth.2fa_passed' => true])
            ->get('/platform/audit');
        $pageResponse->assertOk();
    });

    test('anti-privilege-escalation blocks delegated manager from assigning super_admin or higher permissions or modifying super_admin', function () {
        $superAdmin = createPlatformAdminUser();

        $delegatedRole = PlatformRole::create([
            'name' => 'Gestor Delegado de Personal',
            'slug' => 'delegated_staff_manager',
            'description' => 'Solo gestiona personal dentro de su mismo alcance.',
        ]);
        $staffPermIds = Permission::whereIn('slug', ['platform.staff.view', 'platform.staff.manage'])->pluck('id')->all();
        $delegatedRole->permissions()->sync($staffPermIds);

        $delegatedManager = User::factory()->create([
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
            'two_factor_secret' => encrypt('secret'),
            'two_factor_confirmed_at' => now(),
        ]);
        $delegatedManager->platformRoles()->attach($delegatedRole->id, ['assigned_at' => now()]);

        $superAdminRole = PlatformRole::where('slug', 'super_admin')->firstOrFail();
        $financeRole = PlatformRole::where('slug', 'finance_analyst')->firstOrFail();

        $this->actingAs($delegatedManager)->withSession(['auth.2fa_passed' => true]);

        // Cannot onboard an operator as super_admin
        $this->postJson('/platform/staff', [
            'email' => 'escalated.admin@platform.test',
            'name' => 'Escalada',
            'role_ids' => [$superAdminRole->id],
        ])->assertUnprocessable()->assertJsonValidationErrors(['role_ids']);

        // Cannot assign finance_analyst because actor does not hold billing permissions
        $this->postJson('/platform/staff', [
            'email' => 'delegated.finance@platform.test',
            'name' => 'Finance Escalation',
            'role_ids' => [$financeRole->id],
        ])->assertUnprocessable()->assertJsonValidationErrors(['role_ids']);

        // Cannot suspend or modify an existing super_admin
        $this->postJson("/platform/staff/{$superAdmin->id}/toggle-suspension", [
            'reason' => 'Intento no autorizado sobre super_admin',
        ])->assertUnprocessable()->assertJsonValidationErrors(['user']);
    });

    test('enforces self-protection even when multiple active administrators exist', function () {
        $adminA = createPlatformAdminUser();
        createPlatformAdminUser();

        $this->actingAs($adminA)->withSession(['auth.2fa_passed' => true]);

        $this->postJson("/platform/staff/{$adminA->id}/toggle-suspension", [
            'reason' => 'Intento de auto-suspensión',
        ])->assertUnprocessable()->assertJsonValidationErrors(['user']);

        $this->deleteJson("/platform/staff/{$adminA->id}", [
            'reason' => 'Intento de auto-revocación',
        ])->assertUnprocessable()->assertJsonValidationErrors(['user']);

        $this->postJson("/platform/staff/{$adminA->id}/terminate-sessions", [
            'reason' => 'Intento de cerrar propia sesión',
        ])->assertUnprocessable()->assertJsonValidationErrors(['user']);
    });

    test('onboarding sends activation email, prevents case-insensitive duplicate overwrite, and preserves suspension when editing roles', function () {
        Notification::fake();
        $admin = createPlatformAdminUser();
        $auditorRole = PlatformRole::where('slug', 'platform_auditor')->firstOrFail();
        $financeRole = PlatformRole::where('slug', 'finance_analyst')->firstOrFail();

        $this->actingAs($admin)->withSession(['auth.2fa_passed' => true]);

        // Mixed-case email + tags in name are normalized & sanitized, onboarding email dispatched
        $this->postJson('/platform/staff', [
            'email' => '  Auditor.B2B@Platform.Test ',
            'name' => '<b>Lucía</b>   Torres ',
            'role_ids' => [$auditorRole->id],
        ])->assertCreated();

        $operator = User::where('email', 'auditor.b2b@platform.test')->firstOrFail();
        expect($operator->name)->toBe('Lucía Torres');

        Notification::assertSentTo($operator, PlatformOperatorOnboardingNotification::class, function (PlatformOperatorOnboardingNotification $notification): bool {
            return $notification->isNewAccount === true
                && str_contains($notification->actionUrl, '/reset-password/');
        });

        // Suspend operator
        $this->postJson("/platform/staff/{$operator->id}/toggle-suspension", [
            'reason' => 'Suspensión de prueba antes de editar roles',
        ])->assertOk();

        // Attempting to re-onboard via POST /platform/staff must NOT overwrite or reactivate
        $this->postJson('/platform/staff', [
            'email' => 'AUDITOR.B2B@platform.test',
            'name' => 'Otro Nombre',
            'role_ids' => [$financeRole->id],
        ])->assertUnprocessable()->assertJsonValidationErrors(['email']);

        // Updating roles via PUT preserves suspended_at status
        $this->putJson("/platform/staff/{$operator->id}/roles", [
            'role_ids' => [$financeRole->id],
        ])->assertOk();

        $reloadedRoles = $operator->fresh()->platformRoles;
        expect($reloadedRoles)->toHaveCount(1)
            ->and($reloadedRoles->first()->slug)->toBe('finance_analyst')
            ->and($reloadedRoles->every(fn (PlatformRole $r): bool => $r->pivot->suspended_at !== null))->toBeTrue();

        // Reactivate and test resend-onboarding endpoint
        $this->postJson("/platform/staff/{$operator->id}/toggle-suspension")->assertOk();
        $this->postJson("/platform/staff/{$operator->id}/resend-onboarding")->assertOk();

        Notification::assertSentToTimes($operator, PlatformOperatorOnboardingNotification::class, 2);
        expect(CentralAuditLog::where('action', 'platform.staff.onboarding_resent')->where('auditable_id', (string) $operator->id)->exists())->toBeTrue();
    });

    test('mandatory audit reason, enriched audit log, and active DB session termination work on suspend, revoke, and manual terminate', function () {
        $admin = createPlatformAdminUser();
        $auditorRole = PlatformRole::where('slug', 'platform_auditor')->firstOrFail();

        $operator = User::factory()->create([
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
            'remember_token' => 'old_token_12345',
        ]);
        $operator->platformRoles()->attach($auditorRole->id, ['assigned_at' => now()]);

        DB::connection('central')->table((string) config('session.table', 'sessions'))->insert([
            'id' => 'sess_staff_test_001',
            'user_id' => $operator->id,
            'ip_address' => '192.168.10.20',
            'user_agent' => 'TestBrowser/1.0',
            'payload' => base64_encode('test'),
            'last_activity' => time(),
        ]);

        $this->actingAs($admin)->withSession(['auth.2fa_passed' => true]);

        // Missing or too-short reason on suspend -> 422
        $this->postJson("/platform/staff/{$operator->id}/toggle-suspension", [
            'reason' => 'abc',
        ])->assertUnprocessable()->assertJsonValidationErrors(['reason']);

        // Missing reason on revoke -> 422
        $this->deleteJson("/platform/staff/{$operator->id}", [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason']);

        // Manual session termination clears central sessions & rotates remember_token
        $termRes = $this->postJson("/platform/staff/{$operator->id}/terminate-sessions", [
            'reason' => 'Cierre preventivo de sesión por rotación de equipo',
        ]);
        $termRes->assertOk();
        expect($termRes->json('terminated_sessions'))->toBe(1)
            ->and(DB::connection('central')->table((string) config('session.table', 'sessions'))->where('user_id', $operator->id)->count())->toBe(0)
            ->and($operator->fresh()->remember_token)->not->toBe('old_token_12345');

        $audit = CentralAuditLog::where('action', 'platform.staff.sessions_terminated')
            ->where('auditable_id', (string) $operator->id)
            ->firstOrFail();
        expect($audit->new_values['reason'] ?? null)->toBe('Cierre preventivo de sesión por rotación de equipo')
            ->and($audit->ip_address)->not->toBeNull();
    });

    test('filters staff by search, status, and role with accurate security KPI summary', function () {
        $admin = createPlatformAdminUser(['name' => 'Root Maestro', 'email' => 'root.maestro@platform.test']);

        $pending2faUser = User::factory()->create([
            'name' => 'Valeria Pendiente',
            'email' => 'valeria.2fa@platform.test',
            'status' => UserStatus::Active,
            'email_verified_at' => null,
            'two_factor_secret' => null,
            'two_factor_confirmed_at' => null,
        ]);
        $financeRole = PlatformRole::where('slug', 'finance_analyst')->firstOrFail();
        $pending2faUser->platformRoles()->attach($financeRole->id, ['assigned_at' => now()]);

        $this->actingAs($admin)->withSession(['auth.2fa_passed' => true]);

        $pendingRes = $this->getJson('/platform/staff?status=pending_2fa&search=valeria&role=finance_analyst');
        $pendingRes->assertOk();

        expect($pendingRes->json('operators'))->toHaveCount(1)
            ->and($pendingRes->json('operators.0.email'))->toBe('valeria.2fa@platform.test')
            ->and($pendingRes->json('operators.0.two_factor_enabled'))->toBeFalse()
            ->and($pendingRes->json('summary.total_operators'))->toBe(2)
            ->and($pendingRes->json('summary.pending_two_factor'))->toBe(1)
            ->and($pendingRes->json('summary.active_admins'))->toBe(1);
    });

    test('super_admin can CRUD custom platform roles while protecting system and immutable roles and denying non-super_admin mutations', function () {
        $superAdmin = createPlatformAdminUser();
        $platformPerm = Permission::where('scope', PermissionScope::Platform)->where('slug', 'platform.audit.view')->firstOrFail();
        $companyPerm = Permission::where('scope', PermissionScope::Company)->firstOrFail();

        $this->actingAs($superAdmin)->withSession(['auth.2fa_passed' => true]);

        // Create custom role (company-scoped permission must be ignored/stripped cleanly; here include 1 valid platform perm)
        $createRes = $this->postJson('/platform/roles', [
            'name' => 'Auditor Externo Especial',
            'slug' => 'external_compliance_auditor',
            'description' => 'Acceso temporal de auditoría externa.',
            'permission_ids' => [$platformPerm->id],
        ]);
        $createRes->assertCreated();
        $customRole = PlatformRole::where('slug', 'external_compliance_auditor')->firstOrFail();

        // Update custom role
        $billingPerm = Permission::where('scope', PermissionScope::Platform)->where('slug', 'platform.billing.view')->firstOrFail();
        $this->putJson("/platform/roles/{$customRole->id}", [
            'name' => 'Auditor Externo Senior',
            'description' => 'Alcance ampliado a lectura financiera.',
            'permission_ids' => [$platformPerm->id, $billingPerm->id],
        ])->assertOk();
        expect($customRole->fresh()->permissions)->toHaveCount(2);

        // Reject creating role with only company-scoped permission
        $this->postJson('/platform/roles', [
            'name' => 'Rol Escalonado Invalido',
            'slug' => 'invalid_company_scope_role',
            'permission_ids' => [$companyPerm->id],
        ])->assertUnprocessable();

        // SuperAdmin role is immutable & system roles cannot be deleted
        $superAdminRole = PlatformRole::where('slug', 'super_admin')->firstOrFail();
        $this->putJson("/platform/roles/{$superAdminRole->id}", [
            'name' => 'Hack SuperAdmin',
            'permission_ids' => [$platformPerm->id],
        ])->assertUnprocessable()->assertJsonValidationErrors(['role']);

        $this->deleteJson("/platform/roles/{$superAdminRole->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['role']);

        // Cannot delete custom role while assigned to an operator
        $assignee = User::factory()->create(['status' => UserStatus::Active, 'email_verified_at' => now()]);
        $assignee->platformRoles()->attach($customRole->id, ['assigned_at' => now()]);

        $this->deleteJson("/platform/roles/{$customRole->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['role']);

        // Detach and delete succeeds
        $assignee->platformRoles()->detach();
        $this->deleteJson("/platform/roles/{$customRole->id}")->assertOk();
        expect(PlatformRole::where('id', $customRole->id)->exists())->toBeFalse();

        // Non-super_admin with platform.staff.manage cannot create roles
        $managerRole = PlatformRole::create([
            'name' => 'Delegated Manager',
            'slug' => 'delegated_mgr_test',
        ]);
        $managerRole->permissions()->sync(
            Permission::whereIn('slug', ['platform.staff.view', 'platform.staff.manage'])->pluck('id')->all()
        );
        $delegatedUser = User::factory()->create([
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
            'two_factor_secret' => encrypt('secret'),
            'two_factor_confirmed_at' => now(),
        ]);
        $delegatedUser->platformRoles()->attach($managerRole->id, ['assigned_at' => now()]);

        $this->actingAs($delegatedUser)->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/roles', [
                'name' => 'Rol Prohibido',
                'slug' => 'forbidden_role_test',
                'permission_ids' => [$platformPerm->id],
            ])->assertUnprocessable()->assertJsonValidationErrors(['role']);
    });
});
