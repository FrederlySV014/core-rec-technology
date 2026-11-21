<?php

use App\Models\User;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\PlatformRole;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Enums\UserStatus;
use App\Modules\Identity\Models\Membership;
use App\Modules\Licensing\Enums\BillingCycle;
use App\Modules\Licensing\Enums\InvoiceStatus;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Licensing\Models\PlatformInvoice;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Services\TenantProvisioningService;
use Database\Seeders\CentralDatabaseSeeder;

beforeEach(function () {
    $this->seed(CentralDatabaseSeeder::class);
});

function createSaasCompanyOperator(string $roleSlug = 'super_admin'): User
{
    $user = User::factory()->create([
        'status' => UserStatus::Active,
        'email_verified_at' => now(),
        'two_factor_secret' => encrypt('secret'),
        'two_factor_confirmed_at' => now(),
    ]);

    $role = PlatformRole::where('slug', $roleSlug)->firstOrFail();
    $user->platformRoles()->attach($role->id, ['assigned_at' => now()]);

    return $user;
}

describe('Fase 8: Gestión Central de Empresas, Plantillas de Roles y Aprovisionamiento', function () {
    $provisionedCleanup = [];

    afterEach(function () use (&$provisionedCleanup) {
        $service = app(TenantProvisioningService::class);
        foreach ($provisionedCleanup as $company) {
            try {
                $service->dropTenantDatabase($company);
                $company->forceDelete();
            } catch (Throwable) {
                // Ignore cleanup errors
            }
        }
        $provisionedCleanup = [];
    });

    test('creating a company materializes role templates, assigns initial owner, and records audit log', function () {
        $operator = createSaasCompanyOperator('sales_operator');

        $response = $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/companies', [
                'legal_name' => 'Comercializadora E-Commerce Perú S.A.C.',
                'trade_name' => 'EcomPeru',
                'country_code' => 'pe',
                'tax_id_type' => 'ruc',
                'tax_id' => '20608889991',
                'contact_email' => 'gerencia@ecomperu.pe',
                'contact_phone' => '+51 999 111 222',
                'owner_email' => 'fundador@ecomperu.pe',
                'owner_name' => 'Lucía Fundadora',
            ]);

        $response->assertCreated()
            ->assertJsonPath('status', 'ok')
            ->assertJsonPath('company.slug', 'ecomperu');

        $company = Company::where('slug', 'ecomperu')->firstOrFail();
        expect($company->country_code)->toBe('PE')
            ->and($company->tax_id_type)->toBe('RUC')
            ->and($company->administrative_status)->toBe(CompanyStatus::Active)
            ->and($company->technical_provisioning_status)->toBe(ProvisioningStatus::Pending);

        // Role templates must be materialized into company_roles
        $roles = CompanyRole::where('company_id', $company->id)->get()->keyBy('slug');
        expect($roles)->toHaveKeys(['company_owner', 'company_admin', 'sales_cashier', 'warehouse_keeper'])
            ->and($roles['company_owner']->is_system)->toBeTrue()
            ->and($roles['company_admin']->is_system)->toBeTrue()
            ->and($roles['sales_cashier']->is_system)->toBeFalse()
            ->and($roles['company_owner']->permissions()->count())->toBeGreaterThan(5);

        // Initial owner membership must be active and hold company_owner role
        $ownerUser = User::where('email', 'fundador@ecomperu.pe')->firstOrFail();
        expect($ownerUser->name)->toBe('Lucía Fundadora');

        $membership = Membership::where('company_id', $company->id)
            ->where('user_id', $ownerUser->id)
            ->firstOrFail();

        expect($membership->is_owner)->toBeTrue()
            ->and($membership->status)->toBe(MembershipStatus::Active)
            ->and($membership->roles->pluck('slug')->all())->toContain('company_owner');

        // Central audit log recorded
        $audit = CentralAuditLog::where('action', 'platform.company.created')
            ->where('company_id', $company->id)
            ->first();
        expect($audit)->not->toBeNull()
            ->and($audit->user_id)->toBe($operator->id);
    });

    test('rejects duplicate fiscal identity or duplicate slug when registering companies', function () {
        $operator = createSaasCompanyOperator('sales_operator');

        Company::create([
            'legal_name' => 'Empresa Existente S.A.C.',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20501234567',
            'slug' => 'empresa-existente',
            'contact_email' => 'info@existente.pe',
        ]);

        // Duplicate tax_id for same country + tax_id_type
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/companies', [
                'legal_name' => 'Otra Razón Social S.A.C.',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20501234567',
                'slug' => 'otra-razon-social',
                'contact_email' => 'otra@existente.pe',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['tax_id']);

        // Duplicate slug
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/companies', [
                'legal_name' => 'Otra Razón Social S.A.C.',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20509998887',
                'slug' => 'empresa-existente',
                'contact_email' => 'otra@existente.pe',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['slug']);
    });

    test('updates company details and assigns owner if company had no owner', function () {
        $operator = createSaasCompanyOperator('sales_operator');

        $createRes = $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/companies', [
                'legal_name' => 'Sin Titular S.A.C.',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20607776665',
                'slug' => 'sin-titular',
                'contact_email' => 'contacto@sintitular.pe',
            ]);
        $createRes->assertCreated();

        $company = Company::where('slug', 'sin-titular')->firstOrFail();
        expect($company->memberships()->where('is_owner', true)->exists())->toBeFalse();

        // Update company details and set initial owner
        $updateRes = $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->putJson("/platform/companies/{$company->id}", [
                'legal_name' => 'Con Titular Renovado S.A.C.',
                'trade_name' => 'Titular Store',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20607776665',
                'slug' => 'con-titular-store',
                'contact_email' => 'nuevo@titular.pe',
                'contact_phone' => '987654321',
                'owner_email' => 'propietario@titular.pe',
                'owner_name' => 'Propietario Asignado',
            ]);

        $updateRes->assertOk()
            ->assertJsonPath('company.slug', 'con-titular-store');

        $company->refresh();
        expect($company->legal_name)->toBe('Con Titular Renovado S.A.C.')
            ->and($company->trade_name)->toBe('Titular Store')
            ->and($company->memberships()->where('is_owner', true)->exists())->toBeTrue();

        expect(CentralAuditLog::where('action', 'platform.company.updated')
            ->where('company_id', $company->id)
            ->exists())->toBeTrue();
    });

    test('suspending company administrative status immediately blocks commercial workspace access', function () {
        $operator = createSaasCompanyOperator('sales_operator');

        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/companies', [
                'legal_name' => 'Empresa Suspendible S.A.C.',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20603334445',
                'slug' => 'empresa-suspendible',
                'contact_email' => 'info@suspendible.pe',
                'owner_email' => 'owner@suspendible.pe',
            ])
            ->assertCreated();

        $company = Company::where('slug', 'empresa-suspendible')->firstOrFail();
        $owner = User::where('email', 'owner@suspendible.pe')->firstOrFail();
        $owner->update([
            'two_factor_secret' => encrypt('secret'),
            'two_factor_confirmed_at' => now(),
        ]);

        // Issue active license so the company can normally operate
        $license = License::create([
            'company_id' => $company->id,
            'license_key' => 'LIC-SUSP-TEST',
            'plan_name' => 'Plan Pro',
            'administrative_status' => LicenseAdministrativeStatus::Active,
            'starts_at' => now()->subDay(),
            'expires_at' => now()->addDays(30),
            'grace_period_days' => 5,
        ]);
        $license->modules()->sync(Module::pluck('id')->all());

        // While active, owner can access workspace
        $this->flushSession();
        $this->actingAs($owner)
            ->withSession(['auth.2fa_passed' => true])
            ->get('/app/empresa-suspendible')
            ->assertOk();

        // Operator suspends the company from Platform
        $this->flushSession();
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->patchJson("/platform/companies/{$company->id}/status", [
                'administrative_status' => 'suspended',
            ])
            ->assertOk()
            ->assertJsonPath('administrative_status', 'suspended');

        // Commercial workspace access is now blocked (404 by ResolveCompanyContext)
        $this->flushSession();
        $this->actingAs($owner)
            ->withSession(['auth.2fa_passed' => true])
            ->get('/app/empresa-suspendible')
            ->assertNotFound();

        // Reactivating restores access
        $this->flushSession();
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->patchJson("/platform/companies/{$company->id}/status", [
                'administrative_status' => 'active',
            ])
            ->assertOk();

        $this->flushSession();
        $this->actingAs($owner)
            ->withSession(['auth.2fa_passed' => true])
            ->get('/app/empresa-suspendible')
            ->assertOk();
    });

    test('platform operator can execute incremental tenant migrations on a ready company database', function () use (&$provisionedCleanup) {
        $superAdmin = createSaasCompanyOperator('super_admin');

        $company = Company::create([
            'legal_name' => 'Migrate UI Test S.A.C.',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20609991112',
            'slug' => 'migrate-ui-test',
            'contact_email' => 'migrate@test.pe',
            'administrative_status' => CompanyStatus::Active,
        ]);
        $provisionedCleanup[] = $company;

        // Trying to run incremental migrations before provisioning fails with 422
        $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/companies/{$company->id}/provision/migrate")
            ->assertUnprocessable();

        // Provision the database via platform endpoint
        $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/companies/{$company->id}/provision")
            ->assertOk();

        // Now running incremental migrations succeeds and records audit trail
        $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/companies/{$company->id}/provision/migrate")
            ->assertOk()
            ->assertJsonPath('status', 'success');

        expect(CentralAuditLog::where('action', 'tenant.migrations_executed')
            ->where('company_id', $company->id)
            ->exists())->toBeTrue();

        // Issue an active license and B2B invoices (1 paid, 1 overdue) to verify 360° dossier & PostgreSQL physical size
        $license = License::create([
            'company_id' => $company->id,
            'license_key' => 'LIC-360-TEST',
            'plan_name' => 'Plan Pro 360',
            'billing_cycle' => BillingCycle::Monthly,
            'currency_code' => 'PEN',
            'price' => 349.00,
            'discount_amount' => 0.00,
            'administrative_status' => LicenseAdministrativeStatus::Active,
            'starts_at' => now()->subDays(5),
            'expires_at' => now()->addYear(),
            'grace_period_days' => 5,
            'effective_ends_at' => now()->addYear()->addDays(5),
            'max_users' => 10,
            'max_branches' => 2,
        ]);
        $license->modules()->sync(Module::pluck('id')->all());

        PlatformInvoice::create([
            'company_id' => $company->id,
            'license_id' => $license->id,
            'invoice_number' => 'REC-360-001',
            'concept' => 'Mes 1 Pagado',
            'currency_code' => 'PEN',
            'subtotal' => 295.76,
            'tax_amount' => 53.24,
            'total_amount' => 349.00,
            'status' => InvoiceStatus::Paid,
            'issued_at' => now()->subMonth()->toDateString(),
            'due_at' => now()->subDays(20)->toDateString(),
            'paid_at' => now()->subDays(22),
            'payment_method' => 'transfer',
        ]);

        PlatformInvoice::create([
            'company_id' => $company->id,
            'license_id' => $license->id,
            'invoice_number' => 'REC-360-002',
            'concept' => 'Mes 2 Vencido',
            'currency_code' => 'PEN',
            'subtotal' => 295.76,
            'tax_amount' => 53.24,
            'total_amount' => 349.00,
            'status' => InvoiceStatus::Overdue,
            'issued_at' => now()->subDays(10)->toDateString(),
            'due_at' => now()->subDays(2)->toDateString(),
        ]);

        $indexRes = $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->getJson('/platform/companies?search=migrate-ui-test')
            ->assertOk();

        $companyPayload = $indexRes->json('companies.0');
        expect((float) $companyPayload['billing']['mrr'])->toBe(349.00)
            ->and((float) $companyPayload['billing']['ltv_paid'])->toBe(349.00)
            ->and((float) $companyPayload['billing']['pending_balance'])->toBe(349.00)
            ->and((float) $companyPayload['billing']['overdue_balance'])->toBe(349.00)
            ->and($companyPayload['provisioning']['database_size_bytes'])->toBeGreaterThan(0)
            ->and($companyPayload['provisioning']['database_size_pretty'])->toBeString()->not->toBeEmpty();
    });
});
