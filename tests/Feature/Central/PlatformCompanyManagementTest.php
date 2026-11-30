<?php

use App\Models\User;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\PlatformRole;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Models\CompanyLocation;
use App\Modules\Companies\Notifications\OwnerAccountSetupNotification;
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
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;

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

describe('Empresas y Bases: Normativa Peruana, Multi-País, Inmutabilidad, Onboarding y Provisioning', function () {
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

    test('creating a company materializes role templates, sanitizes inputs, sends owner setup emails without auto-verifying, and records audit log', function () {
        Notification::fake();

        $operator = createSaasCompanyOperator('sales_operator');

        $response = $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/companies', [
                'legal_name' => '  <b>Comercializadora E-Commerce Perú S.A.C.</b>  ',
                'trade_name' => '  EcomPeru  ',
                'country_code' => 'pe',
                'tax_id_type' => 'ruc',
                'tax_id' => '20608889990',
                'legal_entity_type' => 'SAC',
                'tax_regime' => 'RMT',
                'fiscal_address' => 'Av. Javier Prado Este 4200',
                'ubigeo' => '150140',
                'state_region' => 'Lima',
                'city_province' => 'Lima',
                'district' => 'Santiago de Surco',
                'legal_rep_doc_type' => 'DNI',
                'legal_rep_doc_number' => '41234567',
                'legal_rep_name' => 'Lucía Mendoza Ríos',
                'legal_rep_position' => 'Gerente General',
                'contact_email' => 'GERENCIA@ECOMPERU.PE',
                'contact_phone' => '+51 999 111 222',
                'owner_email' => 'fundador@ecomperu.pe',
                'owner_name' => 'Lucía Fundadora',
            ]);

        $response->assertCreated()
            ->assertJsonPath('status', 'ok')
            ->assertJsonPath('company.slug', 'ecomperu')
            ->assertJsonPath('company.taxpayer_type', 'legal_entity')
            ->assertJsonPath('owner_setup.attempted', true)
            ->assertJsonPath('owner_setup.sent', true);

        $company = Company::where('slug', 'ecomperu')->firstOrFail();
        expect($company->legal_name)->toBe('Comercializadora E-Commerce Perú S.A.C.')
            ->and($company->country_code)->toBe('PE')
            ->and($company->tax_id_type)->toBe('RUC')
            ->and($company->taxpayer_type)->toBe('legal_entity')
            ->and($company->tax_regime)->toBe('RMT')
            ->and($company->tax_status)->toBeNull()
            ->and($company->ubigeo)->toBe('150140')
            ->and($company->administrative_status)->toBe(CompanyStatus::Active)
            ->and($company->technical_provisioning_status)->toBe(ProvisioningStatus::Pending);

        // Role templates must be materialized into company_roles
        $roles = CompanyRole::where('company_id', $company->id)->get()->keyBy('slug');
        expect($roles)->toHaveKeys(['company_owner', 'company_admin', 'sales_cashier', 'warehouse_keeper'])
            ->and($roles['company_owner']->is_system)->toBeTrue()
            ->and($roles['company_admin']->is_system)->toBeTrue()
            ->and($roles['sales_cashier']->is_system)->toBeFalse();

        // New initial owner must NOT be auto-verified and must receive password setup + verification notifications
        $ownerUser = User::where('email', 'fundador@ecomperu.pe')->firstOrFail();
        expect($ownerUser->name)->toBe('Lucía Fundadora')
            ->and($ownerUser->email_verified_at)->toBeNull();

        Notification::assertSentTo($ownerUser, OwnerAccountSetupNotification::class);
        Notification::assertSentTo($ownerUser, VerifyEmail::class);

        $membership = Membership::where('company_id', $company->id)
            ->where('user_id', $ownerUser->id)
            ->firstOrFail();

        expect($membership->is_owner)->toBeTrue()
            ->and($membership->status)->toBe(MembershipStatus::Active)
            ->and($membership->roles->pluck('slug')->all())->toContain('company_owner');

        // Resending owner setup link succeeds and records audit
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/companies/{$company->id}/owner/resend-setup")
            ->assertOk()
            ->assertJsonPath('owner_setup.sent', true);

        expect(CentralAuditLog::where('action', 'platform.company.owner_setup_resent')
            ->where('company_id', $company->id)
            ->exists())->toBeTrue();
    });

    test('supports RUC 10 natural business and multi-country LATAM companies while rejecting invalid RUC, phone letters, and reserved slugs', function () {
        $operator = createSaasCompanyOperator('sales_operator');

        // 1. Valid RUC 10 (Persona Natural con Negocio)
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/companies', [
                'legal_name' => 'Juan Pérez Bodega',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '10412345679',
                'slug' => 'bodega-juan',
                'contact_email' => 'juan@bodega.pe',
                'contact_phone' => '987654321',
            ])
            ->assertCreated()
            ->assertJsonPath('company.taxpayer_type', 'natural_business');

        // 2. Valid Colombia NIT & Mexico RFC
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/companies', [
                'legal_name' => 'Andes Colombia SAS',
                'country_code' => 'CO',
                'tax_id_type' => 'NIT',
                'tax_id' => '9001234567',
                'slug' => 'andes-colombia',
                'contact_email' => 'hola@andes.co',
                'contact_phone' => '+57 300 123 4567',
            ])
            ->assertCreated();

        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/companies', [
                'legal_name' => 'Soluciones Norte SA de CV',
                'country_code' => 'MX',
                'tax_id_type' => 'RFC',
                'tax_id' => 'XAXX010101000',
                'slug' => 'soluciones-mx',
                'contact_email' => 'contacto@soluciones.mx',
            ])
            ->assertCreated();

        // 3. Rejects invalid Modulo 11 RUC, letters in phone, invalid country/doc pair, reserved slug, invalid ubigeo
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/companies', [
                'legal_name' => 'Inválida SAC',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20601234567', // fails Modulo 11 (expected dv=5)
                'slug' => 'platform', // reserved slug
                'contact_email' => 'bad@test.pe',
                'contact_phone' => '999ABC111',
                'ubigeo' => '1501',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['tax_id', 'slug', 'contact_phone', 'ubigeo']);

        // 4. Rejects mismatched tax_id_type for PE (NIT is for CO/BO, not PE)
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/companies', [
                'legal_name' => 'Mismatched Doc SAC',
                'country_code' => 'PE',
                'tax_id_type' => 'NIT',
                'tax_id' => '9001234567',
                'slug' => 'mismatch-doc',
                'contact_email' => 'doc@test.pe',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['tax_id_type', 'tax_id']);

        // 5. Rejects tampered initial status (suspended/cancelled), owner_name without owner_email, and invalid PE phone starting with 8
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/companies', [
                'legal_name' => 'Tampered Status SAC',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20607776661',
                'slug' => 'tampered-status',
                'administrative_status' => 'suspended',
                'contact_email' => 'tampered@test.pe',
                'contact_phone' => '+51 812 345 678',
                'owner_name' => 'Sin Correo',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['administrative_status', 'contact_phone', 'owner_email']);
    });

    test('rejects duplicate fiscal identity or duplicate slug when registering companies', function () {
        $operator = createSaasCompanyOperator('sales_operator');

        Company::create([
            'legal_name' => 'Empresa Existente S.A.C.',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20501234568',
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
                'tax_id' => '20501234568',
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
                'tax_id' => '20509998885',
                'slug' => 'empresa-existente',
                'contact_email' => 'otra@existente.pe',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['slug']);
    });

    test('enforces strict slug immutability and restricts normal fiscal identity editing to pending unprovisioned companies', function () {
        Notification::fake();

        $operator = createSaasCompanyOperator('sales_operator');

        // Pending company without DB or invoices CAN correct tax_id via normal update, but NEVER slug
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/companies', [
                'legal_name' => 'Pendiente SAC',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20607776661',
                'slug' => 'pendiente-sac',
                'administrative_status' => 'pending',
                'contact_email' => 'contacto@pendiente.pe',
            ])
            ->assertCreated();

        $pendingCompany = Company::where('slug', 'pendiente-sac')->firstOrFail();

        // Attempting to change slug fails with 422
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->putJson("/platform/companies/{$pendingCompany->id}", [
                'legal_name' => 'Pendiente SAC',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20607776661',
                'slug' => 'nuevo-slug-prohibido',
                'contact_email' => 'contacto@pendiente.pe',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['slug']);

        // Keeping same slug while pending allows fixing tax_id + assigning owner
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->putJson("/platform/companies/{$pendingCompany->id}", [
                'legal_name' => 'Pendiente Renovado S.A.C.',
                'trade_name' => 'Pendiente Store',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20603334443',
                'slug' => 'pendiente-sac',
                'contact_email' => 'nuevo@pendiente.pe',
                'contact_phone' => '987654321',
                'owner_email' => 'propietario@pendiente.pe',
                'owner_name' => 'Propietario Asignado',
            ])
            ->assertOk()
            ->assertJsonPath('company.slug', 'pendiente-sac');

        $pendingCompany->refresh();
        expect($pendingCompany->tax_id)->toBe('20603334443')
            ->and($pendingCompany->slug)->toBe('pendiente-sac')
            ->and($pendingCompany->contact_phone)->toBe('+51 987 654 321')
            ->and($pendingCompany->memberships()->where('is_owner', true)->exists())->toBeTrue();

        // Injecting owner_email when an active owner already exists is rejected with 422
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->putJson("/platform/companies/{$pendingCompany->id}", [
                'legal_name' => 'Pendiente Renovado S.A.C.',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20603334443',
                'slug' => 'pendiente-sac',
                'contact_email' => 'nuevo@pendiente.pe',
                'owner_email' => 'otro-titular@pendiente.pe',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['owner_email']);

        // Once activated, normal update CANNOT mutate tax_id anymore
        $pendingCompany->update(['administrative_status' => CompanyStatus::Active]);

        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->putJson("/platform/companies/{$pendingCompany->id}", [
                'legal_name' => 'Pendiente Renovado S.A.C.',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20607776661',
                'slug' => 'pendiente-sac',
                'contact_email' => 'nuevo@pendiente.pe',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['tax_id']);
    });

    test('extraordinary fiscal identity correction requires super_admin, validates slug and reason, and atomically syncs tenant_identity', function () use (&$provisionedCleanup) {
        $salesOp = createSaasCompanyOperator('sales_operator');
        $superAdmin = createSaasCompanyOperator('super_admin');

        $company = Company::create([
            'legal_name' => 'Corrección Fiscal Sync S.A.C.',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20601234565',
            'taxpayer_type' => 'legal_entity',
            'slug' => 'correccion-fiscal-sync',
            'contact_email' => 'fiscal@sync.pe',
            'administrative_status' => CompanyStatus::Active,
        ]);
        $provisionedCleanup[] = $company;

        // Provision tenant database
        $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/companies/{$company->id}/provision")
            ->assertOk();

        // Sales operator (even with platform.companies.manage) is forbidden from extraordinary fiscal correction
        $this->flushSession();
        $this->actingAs($salesOp)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/companies/{$company->id}/fiscal-identity/correct", [
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20609876541',
                'confirm_slug' => 'correccion-fiscal-sync',
                'reason' => 'Intento no autorizado por operador comercial.',
            ])
            ->assertForbidden();

        // Superadmin succeeds and atomically updates central + tenant_identity
        $this->flushSession();
        $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/companies/{$company->id}/fiscal-identity/correct", [
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '10412345679',
                'confirm_slug' => 'correccion-fiscal-sync',
                'reason' => 'Rectificación extraordinaria por Ficha RUC oficial presentada por el cliente.',
            ])
            ->assertOk()
            ->assertJsonPath('company.tax_id', '10412345679')
            ->assertJsonPath('company.taxpayer_type', 'natural_business')
            ->assertJsonPath('tenant_synced', true);

        $company->refresh();
        expect($company->tax_id)->toBe('10412345679')
            ->and($company->taxpayer_type)->toBe('natural_business');

        // Verify physical tenant_identity row inside rec_tenant_{id}
        $conn = $company->databaseConnection()->firstOrFail();
        $pdo = app(TenantProvisioningService::class)->getDatabaseAdminPdo($conn->database);
        $stmt = $pdo->prepare('SELECT tax_id FROM tenant_identity WHERE company_id = :id');
        $stmt->execute(['id' => $company->id]);
        expect($stmt->fetchColumn())->toBe('10412345679');

        // Verify app_username still CANNOT mutate tenant_identity
        $appPdo = new PDO(
            "pgsql:host={$conn->host};port={$conn->port};dbname={$conn->database}",
            $conn->app_username,
            $conn->app_password,
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
        );
        expect(fn () => $appPdo->exec("UPDATE tenant_identity SET tax_id = '99999999999'"))
            ->toThrow(PDOException::class);

        expect(CentralAuditLog::where('action', 'platform.company.fiscal_identity_corrected')
            ->where('company_id', $company->id)
            ->exists())->toBeTrue();
    });

    test('extraordinary fiscal correction rolls back central changes if tenant sync fails and rejects unauthorized users', function () use (&$provisionedCleanup) {
        $supportAgent = createSaasCompanyOperator('support_agent');
        $superAdmin = createSaasCompanyOperator('super_admin');

        $company = Company::create([
            'legal_name' => 'Rollback Sync SAC',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20601234565',
            'taxpayer_type' => 'legal_entity',
            'slug' => 'rollback-sync-sac',
            'contact_email' => 'rollback@sync.pe',
            'administrative_status' => CompanyStatus::Active,
        ]);
        $provisionedCleanup[] = $company;

        $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/companies/{$company->id}/provision")
            ->assertOk();

        // Unauthorized platform role (support_agent) receives 403 on all company mutations
        $this->flushSession();
        $this->actingAs($supportAgent)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/companies/{$company->id}/fiscal-identity/correct", [
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '10412345679',
                'confirm_slug' => 'rollback-sync-sac',
                'reason' => 'Intento sin permisos.',
            ])
            ->assertForbidden();

        $this->actingAs($supportAgent)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/companies/{$company->id}/owner/resend-setup")
            ->assertForbidden();

        // Simulate tenant_identity sync failure (e.g., corrupted/missing row in tenant_identity)
        $conn = $company->databaseConnection()->firstOrFail();
        $pdo = app(TenantProvisioningService::class)->getDatabaseAdminPdo($conn->database);
        $pdo->exec("DELETE FROM tenant_identity WHERE company_id = {$company->id}");

        $this->flushSession();
        $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/companies/{$company->id}/fiscal-identity/correct", [
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '10412345679',
                'confirm_slug' => 'rollback-sync-sac',
                'reason' => 'Prueba de atomicidad y rollback cuando falla sincronización tenant.',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['tax_id']);

        // Central company tax_id MUST remain unchanged (rolled back!)
        $company->refresh();
        expect($company->tax_id)->toBe('20601234565')
            ->and($company->taxpayer_type)->toBe('legal_entity')
            ->and(CentralAuditLog::where('action', 'platform.company.fiscal_identity_corrected')
                ->where('company_id', $company->id)
                ->exists())->toBeFalse();
    });

    test('suspending and cancelling company requires auditable reason and blocks commercial workspace access', function () {
        $operator = createSaasCompanyOperator('sales_operator');

        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/companies', [
                'legal_name' => 'Empresa Suspendible S.A.C.',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20603334443',
                'slug' => 'empresa-suspendible',
                'contact_email' => 'info@suspendible.pe',
                'owner_email' => 'owner@suspendible.pe',
            ])
            ->assertCreated();

        $company = Company::where('slug', 'empresa-suspendible')->firstOrFail();
        $owner = User::where('email', 'owner@suspendible.pe')->firstOrFail();
        $owner->forceFill([
            'email_verified_at' => now(),
            'two_factor_secret' => encrypt('secret'),
            'two_factor_confirmed_at' => now(),
        ])->save();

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

        // Suspending without reason fails validation
        $this->flushSession();
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->patchJson("/platform/companies/{$company->id}/status", [
                'administrative_status' => 'suspended',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason']);

        // Operator suspends with valid reason
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->patchJson("/platform/companies/{$company->id}/status", [
                'administrative_status' => 'suspended',
                'reason' => 'Falta de pago de factura B2B vencida.',
            ])
            ->assertOk()
            ->assertJsonPath('administrative_status', 'suspended')
            ->assertJsonPath('status_reason', 'Falta de pago de factura B2B vencida.');

        // Commercial workspace access is now blocked
        $this->flushSession();
        $this->actingAs($owner)
            ->withSession(['auth.2fa_passed' => true])
            ->get('/app/empresa-suspendible')
            ->assertNotFound();

        // Reactivating clears status_reason and restores access
        $this->flushSession();
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->patchJson("/platform/companies/{$company->id}/status", [
                'administrative_status' => 'active',
            ])
            ->assertOk()
            ->assertJsonPath('status_reason', null);

        $this->flushSession();
        $this->actingAs($owner)
            ->withSession(['auth.2fa_passed' => true])
            ->get('/app/empresa-suspendible')
            ->assertOk();

        // Cancelling requires both reason and confirm_slug
        $this->flushSession();
        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->patchJson("/platform/companies/{$company->id}/status", [
                'administrative_status' => 'cancelled',
                'reason' => 'Baja solicitada por gerencia.',
                'confirm_slug' => 'slug-erroneo',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['confirm_slug']);

        $this->actingAs($operator)
            ->withSession(['auth.2fa_passed' => true])
            ->patchJson("/platform/companies/{$company->id}/status", [
                'administrative_status' => 'cancelled',
                'reason' => 'Baja solicitada por gerencia.',
                'confirm_slug' => 'empresa-suspendible',
            ])
            ->assertOk()
            ->assertJsonPath('administrative_status', 'cancelled');
    });

    test('platform operator can execute incremental tenant migrations on a ready company database and view 360 dossier + fiscalCatalog', function () use (&$provisionedCleanup) {
        $superAdmin = createSaasCompanyOperator('super_admin');

        $company = Company::create([
            'legal_name' => 'Migrate UI Test S.A.C.',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20609991110',
            'taxpayer_type' => 'legal_entity',
            'tax_regime' => 'RG',
            'fiscal_address' => 'Av. Arequipa 1200',
            'ubigeo' => '150101',
            'slug' => 'migrate-ui-test',
            'contact_email' => 'migrate@test.pe',
            'administrative_status' => CompanyStatus::Active,
        ]);
        $provisionedCleanup[] = $company;

        $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/companies/{$company->id}/provision/migrate")
            ->assertUnprocessable();

        $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/companies/{$company->id}/provision")
            ->assertOk();

        $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/platform/companies/{$company->id}/provision/migrate")
            ->assertOk()
            ->assertJsonPath('status', 'success');

        expect(CentralAuditLog::where('action', 'tenant.migrations_executed')
            ->where('company_id', $company->id)
            ->exists())->toBeTrue();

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
            ->and($companyPayload['can_edit_fiscal_identity'])->toBeFalse()
            ->and($companyPayload['tax_regime'])->toBe('RG')
            ->and($companyPayload['ubigeo'])->toBe('150101')
            ->and($companyPayload['provisioning']['database_size_bytes'])->toBeGreaterThan(0)
            ->and($companyPayload['provisioning']['database_size_pretty'])->toBeString()->not->toBeEmpty()
            ->and($indexRes->json('fiscalCatalog.countries.0.code'))->toBe('PE');
    });

    test('company creation and multipart update store, replace, and delete branding images and synchronize headquarters plus branches', function () {
        Storage::fake('public');
        Notification::fake();

        $superAdmin = createSaasCompanyOperator('super_admin');

        $tinyPng = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', true) ?: '';

        $logo = UploadedFile::fake()->createWithContent('logo.png', $tinyPng);
        $cover = UploadedFile::fake()->createWithContent('fachada.png', $tinyPng);
        $repPhoto = UploadedFile::fake()->createWithContent('representante.png', $tinyPng);

        $createRes = $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->post('/platform/companies', [
                'legal_name' => 'Corporación Andina Media S.A.C.',
                'trade_name' => 'Andina Media',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20608889990',
                'slug' => 'andina-media',
                'contact_email' => 'contacto@andina.pe',
                'contact_phone' => '+51 987 654 321',
                'logo' => $logo,
                'cover_image' => $cover,
                'legal_rep_photo' => $repPhoto,
                'locations' => [
                    [
                        'name' => 'Sede Principal Surco',
                        'code' => '0000',
                        'is_primary' => true,
                        'address' => 'Av. Javier Prado Este 4200',
                        'district' => 'Santiago de Surco',
                        'city_province' => 'Lima',
                        'state_region' => 'Lima',
                        'ubigeo' => '150140',
                        'phone' => '+51 987 654 321',
                        'latitude' => '-12.086500',
                        'longitude' => '-76.976200',
                        'is_active' => true,
                    ],
                    [
                        'name' => 'Sucursal Miraflores',
                        'code' => 'SUC-01',
                        'is_primary' => false,
                        'address' => 'Av. Larco 812',
                        'district' => 'Miraflores',
                        'city_province' => 'Lima',
                        'state_region' => 'Lima',
                        'ubigeo' => '150122',
                        'latitude' => '-12.121900',
                        'longitude' => '-77.029700',
                        'is_active' => true,
                    ],
                ],
            ]);

        $createRes->assertRedirect();

        $company = Company::where('slug', 'andina-media')->firstOrFail();
        $oldLogoPath = $company->logo_path;
        $oldCoverPath = $company->cover_image_path;
        $oldRepPath = $company->legal_rep_photo_path;

        expect($oldLogoPath)->not->toBeNull()
            ->and($oldCoverPath)->not->toBeNull()
            ->and($oldRepPath)->not->toBeNull()
            ->and($company->fiscal_address)->toBe('Av. Javier Prado Este 4200')
            ->and($company->ubigeo)->toBe('150140');

        Storage::disk('public')->assertExists((string) $oldLogoPath);
        Storage::disk('public')->assertExists((string) $oldCoverPath);
        Storage::disk('public')->assertExists((string) $oldRepPath);

        $locations = CompanyLocation::where('company_id', $company->id)->orderBy('id')->get();
        expect($locations)->toHaveCount(2)
            ->and($locations[0]->is_primary)->toBeTrue()
            ->and($locations[1]->is_primary)->toBeFalse();

        $indexRes = $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->getJson('/platform/companies?search=andina-media')
            ->assertOk();

        expect($indexRes->json('companies.0.logo_url'))->toBeString()->toContain('/storage/')
            ->and($indexRes->json('companies.0.cover_image_url'))->toBeString()->toContain('/storage/')
            ->and($indexRes->json('companies.0.legal_rep_photo_url'))->toBeString()->toContain('/storage/')
            ->and($indexRes->json('companies.0.locations'))->toHaveCount(2);

        // Now update via multipart POST + _method=PUT: replace logo, remove cover, promote Sucursal Miraflores to primary, remove old primary, add a 3rd branch.
        $newLogo = UploadedFile::fake()->createWithContent('nuevo-logo.png', $tinyPng);
        $branchId = $locations[1]->id;

        $updateRes = $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->post("/platform/companies/{$company->id}", [
                '_method' => 'PUT',
                'legal_name' => 'Corporación Andina Media S.A.C.',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20608889990',
                'contact_email' => 'contacto@andina.pe',
                'logo' => $newLogo,
                'remove_cover_image' => '1',
                'remove_legal_rep_photo' => '0',
                'locations_present' => '1',
                'locations' => [
                    [
                        'id' => $branchId,
                        'name' => 'Sucursal Miraflores Principal',
                        'code' => '0000',
                        'is_primary' => true,
                        'address' => 'Av. Larco 812',
                        'district' => 'Miraflores',
                        'city_province' => 'Lima',
                        'state_region' => 'Lima',
                        'ubigeo' => '150122',
                        'latitude' => '-12.121900',
                        'longitude' => '-77.029700',
                        'is_active' => true,
                    ],
                    [
                        'name' => 'Almacén Callao',
                        'code' => 'ALM-02',
                        'is_primary' => false,
                        'address' => 'Av. Argentina 2100',
                        'district' => 'Callao',
                        'latitude' => '-12.049900',
                        'longitude' => '-77.095000',
                        'is_active' => true,
                    ],
                ],
            ]);

        $updateRes->assertRedirect();

        $company->refresh();
        expect($company->logo_path)->not->toBe($oldLogoPath)
            ->and($company->cover_image_path)->toBeNull()
            ->and($company->legal_rep_photo_path)->toBe($oldRepPath);

        Storage::disk('public')->assertMissing((string) $oldLogoPath);
        Storage::disk('public')->assertMissing((string) $oldCoverPath);
        Storage::disk('public')->assertExists((string) $company->logo_path);
        Storage::disk('public')->assertExists((string) $oldRepPath);

        $updatedLocations = CompanyLocation::where('company_id', $company->id)->orderByDesc('is_primary')->orderBy('id')->get();
        expect($updatedLocations)->toHaveCount(2)
            ->and($updatedLocations[0]->id)->toBe($branchId)
            ->and($updatedLocations[0]->is_primary)->toBeTrue()
            ->and($updatedLocations[1]->name)->toBe('Almacén Callao')
            ->and($updatedLocations[1]->is_primary)->toBeFalse();
    });

    test('rejects disallowed svg image uploads, multiple primary locations, and invalid map coordinates', function () {
        Storage::fake('public');

        $superAdmin = createSaasCompanyOperator('super_admin');
        $fakeSvg = UploadedFile::fake()->create('malicious.svg', 10, 'image/svg+xml');

        $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/companies', [
                'legal_name' => 'Empresa Imagen Inválida S.A.C.',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20608889990',
                'slug' => 'empresa-invalida-media',
                'contact_email' => 'info@invalida.pe',
                'logo' => $fakeSvg,
                'locations' => [
                    [
                        'name' => 'Principal 1',
                        'is_primary' => true,
                        'address' => 'Av. Principal 100',
                        'latitude' => '95.1234',
                        'longitude' => '-77.0000',
                    ],
                    [
                        'name' => 'Principal 2',
                        'is_primary' => true,
                        'address' => 'Av. Secundaria 200',
                    ],
                ],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['logo', 'locations', 'locations.0.latitude']);
    });

    test('platform geocoding search and reverse endpoints normalize OpenStreetMap Nominatim responses safely', function () {
        Http::fake([
            'https://nominatim.openstreetmap.org/search*' => Http::response([
                [
                    'lat' => '-12.0865',
                    'lon' => '-76.9762',
                    'display_name' => 'Avenida Javier Prado Este 4200, Santiago de Surco, Lima, Perú',
                    'address' => [
                        'road' => 'Avenida Javier Prado Este',
                        'house_number' => '4200',
                        'suburb' => 'Santiago de Surco',
                        'province' => 'Lima',
                        'state' => 'Lima Metropolitana',
                        'postcode' => '15023',
                        'country_code' => 'pe',
                    ],
                ],
            ], 200),
            'https://nominatim.openstreetmap.org/reverse*' => Http::response([
                'lat' => '-12.1219',
                'lon' => '-77.0297',
                'display_name' => 'Avenida José Larco 812, Miraflores, Lima, Perú',
                'address' => [
                    'road' => 'Avenida José Larco',
                    'house_number' => '812',
                    'suburb' => 'Miraflores',
                    'city' => 'Lima',
                    'state' => 'Lima',
                    'postcode' => '15074',
                    'country_code' => 'pe',
                ],
            ], 200),
        ]);

        $viewer = createSaasCompanyOperator('super_admin');

        $searchRes = $this->actingAs($viewer)
            ->withSession(['auth.2fa_passed' => true])
            ->getJson('/platform/geocoding/search?q=Javier+Prado+4200&country_code=PE')
            ->assertOk();

        expect($searchRes->json('results.0.address'))->toBe('Avenida Javier Prado Este 4200')
            ->and($searchRes->json('results.0.district'))->toBe('Santiago de Surco')
            ->and($searchRes->json('results.0.country_code'))->toBe('PE');

        $reverseRes = $this->actingAs($viewer)
            ->withSession(['auth.2fa_passed' => true])
            ->getJson('/platform/geocoding/reverse?lat=-12.1219&lng=-77.0297')
            ->assertOk();

        expect($reverseRes->json('result.address'))->toBe('Avenida José Larco 812')
            ->and($reverseRes->json('result.district'))->toBe('Miraflores');

        $this->actingAs($viewer)
            ->withSession(['auth.2fa_passed' => true])
            ->getJson('/platform/geocoding/reverse?lat=200&lng=-77.0297')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['lat']);
    });

    test('enforces representative document type-number pairing, document-specific formats, and strict text sanitization', function () {
        $superAdmin = createSaasCompanyOperator('super_admin');

        $company = Company::create([
            'legal_name' => 'Validación Representante S.A.C.',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20608889990',
            'slug' => 'validacion-rep-sac',
            'contact_email' => 'rep@validacion.pe',
            'administrative_status' => CompanyStatus::Active,
        ]);

        // 1. Rejects document number when doc type is omitted, letters/numbers in names/positions, pure digits in district, 4-digit PE postal code, and duplicate sede codes
        $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->putJson("/platform/companies/{$company->id}", [
                'legal_name' => 'Validación Representante S.A.C.',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20608889990',
                'contact_email' => 'rep@validacion.pe',
                'legal_rep_doc_number' => '41234567',
                'legal_rep_name' => 'Carlos 123',
                'legal_rep_position' => 'Gerente 01',
                'district' => '12345',
                'postal_code' => '1502',
                'locations' => [
                    [
                        'name' => 'Sede A',
                        'code' => '0000',
                        'is_primary' => true,
                        'address' => 'Av. Principal 100',
                    ],
                    [
                        'name' => 'Sede B',
                        'code' => '0000',
                        'is_primary' => false,
                        'address' => 'Av. Secundaria 200',
                    ],
                ],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'legal_rep_doc_type',
                'legal_rep_name',
                'legal_rep_position',
                'district',
                'postal_code',
                'locations',
            ]);

        // 2. Rejects DNI with letters or wrong length, and rejects CE shorter than 9 digits
        $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->putJson("/platform/companies/{$company->id}", [
                'legal_name' => 'Validación Representante S.A.C.',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20608889990',
                'contact_email' => 'rep@validacion.pe',
                'legal_rep_doc_type' => 'DNI',
                'legal_rep_doc_number' => '4123ABCD',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['legal_rep_doc_number']);

        $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->putJson("/platform/companies/{$company->id}", [
                'legal_name' => 'Validación Representante S.A.C.',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20608889990',
                'contact_email' => 'rep@validacion.pe',
                'legal_rep_doc_type' => 'CE',
                'legal_rep_doc_number' => '12345',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['legal_rep_doc_number']);

        // 3. Accepts valid PASAPORTE + valid territorial & PE postal code + unique sede codes
        $this->actingAs($superAdmin)
            ->withSession(['auth.2fa_passed' => true])
            ->putJson("/platform/companies/{$company->id}", [
                'legal_name' => 'Validación Representante S.A.C.',
                'country_code' => 'PE',
                'tax_id_type' => 'RUC',
                'tax_id' => '20608889990',
                'contact_email' => 'rep@validacion.pe',
                'legal_rep_doc_type' => 'PASAPORTE',
                'legal_rep_doc_number' => 'ab1234567',
                'legal_rep_name' => 'Carlos Mendoza Ríos',
                'legal_rep_position' => 'Gerente General',
                'district' => 'Santiago de Surco',
                'postal_code' => '15023',
                'locations' => [
                    [
                        'name' => 'Sede Principal',
                        'code' => '0000',
                        'is_primary' => true,
                        'address' => 'Av. Principal 100',
                        'phone' => '+51 987 654 321',
                    ],
                    [
                        'name' => 'Sucursal Norte',
                        'code' => 'SUC-01',
                        'is_primary' => false,
                        'address' => 'Av. Secundaria 200',
                        'phone' => '+51 912 345 678',
                    ],
                ],
            ])
            ->assertOk();

        $company->refresh();
        expect($company->legal_rep_doc_type)->toBe('PASAPORTE')
            ->and($company->legal_rep_doc_number)->toBe('AB1234567')
            ->and($company->locations()->count())->toBe(2);
    });
});
