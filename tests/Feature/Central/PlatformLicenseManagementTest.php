<?php

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Models\PlatformRole;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Models\CompanyLocation;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Enums\UserStatus;
use App\Modules\Identity\Models\Membership;
use App\Modules\Licensing\Enums\BillingCycle;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Enums\LicenseValidityStatus;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Licensing\Services\LicenseResolverService;
use Database\Seeders\CentralModuleSeeder;
use Database\Seeders\CentralPermissionSeeder;
use Illuminate\Support\Carbon;

describe('Platform License, Renewal & Modules Catalog Management (/platform/licenses)', function () {
    beforeEach(function () {
        $this->seed(CentralModuleSeeder::class);
        $this->seed(CentralPermissionSeeder::class);

        $viewPerm = Permission::firstOrCreate(
            ['slug' => 'platform.licenses.view'],
            ['scope' => PermissionScope::Platform, 'name' => 'Ver Licencias']
        );

        $managePerm = Permission::firstOrCreate(
            ['slug' => 'platform.licenses.manage'],
            ['scope' => PermissionScope::Platform, 'name' => 'Administrar Licencias']
        );

        $modulesPerm = Permission::firstOrCreate(
            ['slug' => 'platform.modules.manage'],
            ['scope' => PermissionScope::Platform, 'name' => 'Administrar Catálogo de Módulos']
        );

        $viewerRole = PlatformRole::firstOrCreate(
            ['slug' => 'license_viewer_test'],
            ['name' => 'Visor de Licencias']
        );
        $viewerRole->permissions()->sync([$viewPerm->id]);

        $managerRole = PlatformRole::firstOrCreate(
            ['slug' => 'license_manager_test'],
            ['name' => 'Administrador de Licencias y Módulos']
        );
        $managerRole->permissions()->sync([$viewPerm->id, $managePerm->id, $modulesPerm->id]);

        $this->viewer = User::factory()->create([
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
            'two_factor_secret' => encrypt('secret'),
            'two_factor_confirmed_at' => now(),
        ]);
        $this->viewer->platformRoles()->attach($viewerRole->id);

        $this->manager = User::factory()->create([
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
            'two_factor_secret' => encrypt('secret'),
            'two_factor_confirmed_at' => now(),
        ]);
        $this->manager->platformRoles()->attach($managerRole->id);

        $this->company = Company::create([
            'legal_name' => 'Comercial E-Commerce Perú SAC',
            'trade_name' => 'EcomPeru',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20608889991',
            'slug' => 'ecom-peru',
            'contact_email' => 'gerencia@ecomperu.pe',
            'administrative_status' => CompanyStatus::Active,
        ]);
    });

    test('operator with view permission can list licenses and modules catalog but cannot issue licenses', function () {
        $this->actingAs($this->viewer)->withSession(['auth.2fa_passed' => true]);

        $response = $this->getJson('/platform/licenses');
        $response->assertOk();
        $response->assertJsonStructure([
            'status',
            'message',
            'licenses',
            'companies',
            'modulesCatalog',
            'stats',
            'filters',
            'can',
        ]);
        expect($response->json('can.manage_licenses'))->toBeFalse();
        expect($response->json('modulesCatalog'))->toHaveCount(7);

        $forbidden = $this->postJson('/platform/licenses', [
            'company_id' => $this->company->id,
            'plan_name' => 'Plan Básico',
            'starts_at' => '2026-01-01',
            'expires_at' => '2026-12-31',
            'max_users' => 5,
            'max_branches' => 1,
        ]);
        $forbidden->assertForbidden();
    });

    test('operator with manage permission can issue a license with core and dependent modules and audit log', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        $inventory = Module::where('slug', 'inventory')->firstOrFail();
        $sales = Module::where('slug', 'sales')->firstOrFail();

        $response = $this->postJson('/platform/licenses', [
            'company_id' => $this->company->id,
            'plan_name' => 'Plan Corporativo E-Commerce',
            'starts_at' => '2026-01-01',
            'expires_at' => '2026-12-31',
            'grace_period_days' => 7,
            'max_users' => 15,
            'max_branches' => 3,
            'module_ids' => [$inventory->id, $sales->id],
            'notes' => 'Contrato anual e-commerce',
        ]);

        $response->assertCreated();
        $response->assertJsonPath('status', 'ok');

        $license = License::where('company_id', $this->company->id)->firstOrFail();
        expect($license->plan_name)->toBe('Plan Corporativo E-Commerce');
        expect($license->max_users)->toBe(15);
        expect($license->grace_period_days)->toBe(7);
        expect($license->effectiveEndsAt()?->toDateString())->toBe('2027-01-07');

        // Core module 'core_commercial' must be automatically included along with inventory and sales
        $enabledSlugs = $license->modules()->pluck('slug')->all();
        expect($enabledSlugs)->toContain('core_commercial', 'inventory', 'sales');

        $audit = CentralAuditLog::where('action', 'platform.license.issued')
            ->where('company_id', $this->company->id)
            ->first();
        expect($audit)->not->toBeNull();
        expect($audit->user_id)->toBe($this->manager->id);
    });

    test('rejects issuing a license when a selected module is missing its required dependency', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        $sunatBilling = Module::where('slug', 'sunat_billing')->firstOrFail();

        // sunat_billing requires sales (which requires inventory)
        $response = $this->postJson('/platform/licenses', [
            'company_id' => $this->company->id,
            'plan_name' => 'Plan Incompleto',
            'starts_at' => '2026-01-01',
            'expires_at' => '2026-12-31',
            'max_users' => 5,
            'max_branches' => 1,
            'module_ids' => [$sunatBilling->id],
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['module_ids']);
    });

    test('rejects issuing an overlapping license for the same company', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        $this->postJson('/platform/licenses', [
            'company_id' => $this->company->id,
            'plan_name' => 'Plan Inicial',
            'starts_at' => '2026-01-01',
            'expires_at' => '2026-06-01',
            'grace_period_days' => 10, // covers up to 2026-06-11
            'max_users' => 5,
            'max_branches' => 1,
        ])->assertCreated();

        // Overlapping start date (2026-06-05 is inside grace period)
        $overlapResponse = $this->postJson('/platform/licenses', [
            'company_id' => $this->company->id,
            'plan_name' => 'Plan Solapado',
            'starts_at' => '2026-06-05',
            'expires_at' => '2026-12-31',
            'grace_period_days' => 5,
            'max_users' => 5,
            'max_branches' => 1,
        ]);

        $overlapResponse->assertStatus(422);
        $overlapResponse->assertJsonValidationErrors(['starts_at']);
    });

    test('renewing a license during grace period truncates previous grace period cleanly without overlap', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        $inventory = Module::where('slug', 'inventory')->firstOrFail();

        $previous = License::create([
            'company_id' => $this->company->id,
            'license_key' => 'REC-PREV-2026',
            'plan_name' => 'Plan Semestral',
            'administrative_status' => LicenseAdministrativeStatus::Active,
            'starts_at' => Carbon::parse('2026-01-01 00:00:00'),
            'expires_at' => Carbon::parse('2026-06-01 00:00:00'),
            'grace_period_days' => 10, // originally ends 2026-06-11
            'max_users' => 5,
            'max_branches' => 1,
        ]);
        $previous->modules()->sync([$inventory->id]);

        // Renew starting on 2026-06-04 (during the 10-day grace window)
        $renewResponse = $this->postJson('/platform/licenses/renew', [
            'company_id' => $this->company->id,
            'plan_name' => 'Plan Anual Renovado',
            'starts_at' => '2026-06-04',
            'expires_at' => '2027-06-04',
            'grace_period_days' => 5,
            'max_users' => 20,
            'max_branches' => 4,
            'module_ids' => [$inventory->id],
        ]);

        $renewResponse->assertCreated();

        $previous->refresh();
        expect($previous->grace_period_days)->toBe(3);
        expect($previous->effectiveEndsAt()?->toDateString())->toBe('2026-06-04');

        $audit = CentralAuditLog::where('action', 'platform.license.renewed')
            ->where('company_id', $this->company->id)
            ->first();
        expect($audit)->not->toBeNull();
        expect($audit->old_values['previous_license_id'])->toBe($previous->id);
    });

    test('updating a license recalculates effective_ends_at and syncs modules', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        $core = Module::where('slug', 'core_commercial')->firstOrFail();
        $inventory = Module::where('slug', 'inventory')->firstOrFail();
        $sales = Module::where('slug', 'sales')->firstOrFail();

        $license = License::create([
            'company_id' => $this->company->id,
            'license_key' => 'REC-UPD-001',
            'plan_name' => 'Plan Base',
            'administrative_status' => LicenseAdministrativeStatus::Active,
            'starts_at' => Carbon::parse('2026-01-01 00:00:00'),
            'expires_at' => Carbon::parse('2026-06-01 00:00:00'),
            'grace_period_days' => 5,
            'max_users' => 5,
            'max_branches' => 1,
        ]);
        $license->modules()->sync([$core->id]);

        $updateResponse = $this->putJson("/platform/licenses/{$license->id}", [
            'plan_name' => 'Plan Expandido',
            'starts_at' => '2026-01-01',
            'expires_at' => '2026-09-01',
            'grace_period_days' => 10,
            'max_users' => 25,
            'max_branches' => 5,
            'module_ids' => [$core->id, $inventory->id, $sales->id],
            'notes' => 'Ampliación de contrato',
        ]);

        $updateResponse->assertOk();

        $license->refresh();
        expect($license->plan_name)->toBe('Plan Expandido');
        expect($license->max_users)->toBe(25);
        expect($license->grace_period_days)->toBe(10);
        // 2026-09-01 + 10 days = 2026-09-11
        expect($license->effectiveEndsAt()?->toDateString())->toBe('2026-09-11');
        expect($license->modules()->pluck('slug')->all())->toContain('core_commercial', 'inventory', 'sales');

        expect(
            CentralAuditLog::where('action', 'platform.license.updated')
                ->where('auditable_id', (string) $license->id)
                ->exists()
        )->toBeTrue();
    });

    test('suspending and reactivating a license updates effective commercial access immediately', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        $license = License::create([
            'company_id' => $this->company->id,
            'license_key' => 'REC-STAT-001',
            'plan_name' => 'Plan Activo',
            'administrative_status' => LicenseAdministrativeStatus::Active,
            'starts_at' => now()->subMonth(),
            'expires_at' => now()->addMonths(6),
            'grace_period_days' => 5,
            'max_users' => 5,
            'max_branches' => 1,
        ]);

        $resolver = app(LicenseResolverService::class);
        expect($resolver->resolveEffectiveLicense($this->company)->validityStatus)->toBe(LicenseValidityStatus::Active);

        // Suspend license
        $this->patchJson("/platform/licenses/{$license->id}/status", [
            'administrative_status' => LicenseAdministrativeStatus::Suspended->value,
            'reason' => 'Suspensión operativa por mora en factura B2B',
        ])->assertOk();

        expect($resolver->resolveEffectiveLicense($this->company)->validityStatus)->toBe(LicenseValidityStatus::None);

        // Reactivate license
        $this->patchJson("/platform/licenses/{$license->id}/status", [
            'administrative_status' => LicenseAdministrativeStatus::Active->value,
        ])->assertOk();

        expect($resolver->resolveEffectiveLicense($this->company)->validityStatus)->toBe(LicenseValidityStatus::Active);
    });

    test('protects core modules and modules with active dependents from deactivation in catalog', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        $core = Module::where('slug', 'core_commercial')->firstOrFail();
        $inventory = Module::where('slug', 'inventory')->firstOrFail();
        $storefront = Module::where('slug', 'storefront_api')->firstOrFail();

        // 1. Core module cannot be deactivated
        $this->patchJson("/platform/modules/{$core->id}/status", [
            'status' => 'inactive',
        ])->assertStatus(422);

        // 2. Module with active dependents (inventory -> sales, purchases) cannot be deactivated
        $this->patchJson("/platform/modules/{$inventory->id}/status", [
            'status' => 'inactive',
        ])->assertStatus(422);

        // 3. Leaf module without active dependents (storefront_api) can be deactivated and reactivated
        $this->patchJson("/platform/modules/{$storefront->id}/status", [
            'status' => 'inactive',
            'reason' => 'Mantenimiento programado de integraciones API',
        ])->assertOk();

        expect($storefront->fresh()->status)->toBe('inactive');

        expect(
            CentralAuditLog::where('action', 'platform.module.status_changed')
                ->where('auditable_id', (string) $storefront->id)
                ->exists()
        )->toBeTrue();
    });

    test('sanitizes inputs, normalizes license_key case-insensitively, and rejects invalid keys or pricing', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        // Invalid license key characters -> 422
        $this->postJson('/platform/licenses', [
            'company_id' => $this->company->id,
            'license_key' => '@@!',
            'plan_name' => 'Plan Seguro',
            'starts_at' => '2026-01-01',
            'expires_at' => '2026-12-31',
            'max_users' => 5,
            'max_branches' => 1,
        ])->assertStatus(422)->assertJsonValidationErrors(['license_key']);

        // Discount exceeding base price -> 422
        $this->postJson('/platform/licenses', [
            'company_id' => $this->company->id,
            'plan_name' => 'Plan Descuento Inválido',
            'billing_cycle' => 'monthly',
            'currency_code' => 'PEN',
            'price' => 100,
            'discount_amount' => 150,
            'starts_at' => '2026-01-01',
            'expires_at' => '2026-12-31',
            'max_users' => 5,
            'max_branches' => 1,
        ])->assertStatus(422)->assertJsonValidationErrors(['discount_amount']);

        // Invalid currency -> 422
        $this->postJson('/platform/licenses', [
            'company_id' => $this->company->id,
            'plan_name' => 'Plan Moneda Inválida',
            'currency_code' => 'EUR',
            'starts_at' => '2026-01-01',
            'max_users' => 5,
            'max_branches' => 1,
        ])->assertStatus(422)->assertJsonValidationErrors(['currency_code']);

        // Valid creation with XSS tags and lowercase license_key + one_time cycle
        $created = $this->postJson('/platform/licenses', [
            'company_id' => $this->company->id,
            'license_key' => '  rec-custom-2026  ',
            'plan_name' => '<b>Plan</b>   Perpetuo  ',
            'billing_cycle' => BillingCycle::OneTime->value,
            'currency_code' => 'usd',
            'price' => 2500,
            'discount_amount' => 250,
            'starts_at' => '2026-01-01',
            'max_users' => 10,
            'max_branches' => 2,
            'notes' => '<script>alert(1)</script>Contrato corporativo',
        ]);
        $created->assertCreated();

        $license = License::where('company_id', $this->company->id)->firstOrFail();
        expect($license->license_key)->toBe('REC-CUSTOM-2026');
        expect($license->plan_name)->toBe('Plan Perpetuo');
        expect($license->billing_cycle)->toBe(BillingCycle::OneTime);
        expect($license->currency_code)->toBe('USD');
        expect($license->mrrEquivalent())->toBe(0.0);
        expect($license->notes)->toBe('alert(1)Contrato corporativo');

        // Case-insensitive duplicate key check catches before SQL unique error -> 422
        $otherCompany = Company::create([
            'legal_name' => 'Otra Empresa SAC',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20601112224',
            'slug' => 'otra-empresa-lic',
            'contact_email' => 'otra@example.com',
            'administrative_status' => CompanyStatus::Active,
        ]);

        $this->postJson('/platform/licenses', [
            'company_id' => $otherCompany->id,
            'license_key' => 'rec-custom-2026',
            'plan_name' => 'Plan Duplicado',
            'starts_at' => '2026-01-01',
            'max_users' => 5,
            'max_branches' => 1,
        ])->assertStatus(422)->assertJsonValidationErrors(['license_key']);

        // Renew discount > price -> 422, and update discount > price -> 422
        $this->postJson('/platform/licenses/renew', [
            'company_id' => $this->company->id,
            'price' => 200,
            'discount_amount' => 300,
        ])->assertStatus(422)->assertJsonValidationErrors(['discount_amount']);

        $this->putJson("/platform/licenses/{$license->id}", [
            'plan_name' => 'Plan Editado',
            'price' => 500,
            'discount_amount' => 600,
            'starts_at' => '2026-01-01',
            'grace_period_days' => 0,
            'max_users' => 10,
            'max_branches' => 2,
        ])->assertStatus(422)->assertJsonValidationErrors(['discount_amount']);
    });

    test('enforces lifecycle invariants: cancelled companies, cancelled licenses, reason & key confirmation', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        $cancelledCompany = Company::create([
            'legal_name' => 'Empresa Cancelada SAC',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20607778885',
            'slug' => 'empresa-cancelada-lic',
            'contact_email' => 'cancel@example.com',
            'administrative_status' => CompanyStatus::Cancelled,
        ]);

        $this->postJson('/platform/licenses', [
            'company_id' => $cancelledCompany->id,
            'plan_name' => 'Plan Bloqueado',
            'starts_at' => '2026-01-01',
            'max_users' => 5,
            'max_branches' => 1,
        ])->assertStatus(422)->assertJsonValidationErrors(['company_id']);

        $license = License::create([
            'company_id' => $this->company->id,
            'license_key' => 'REC-LIFE-001',
            'plan_name' => 'Plan Ciclo Vida',
            'administrative_status' => LicenseAdministrativeStatus::Active,
            'starts_at' => now()->subMonth(),
            'expires_at' => now()->addMonths(6),
            'grace_period_days' => 5,
            'max_users' => 10,
            'max_branches' => 2,
        ]);

        // Suspending without reason -> 422
        $this->patchJson("/platform/licenses/{$license->id}/status", [
            'administrative_status' => LicenseAdministrativeStatus::Suspended->value,
        ])->assertStatus(422)->assertJsonValidationErrors(['reason']);

        // Cancelling without confirm_license_key -> 422
        $this->patchJson("/platform/licenses/{$license->id}/status", [
            'administrative_status' => LicenseAdministrativeStatus::Cancelled->value,
            'reason' => 'Rescisión formal de contrato comercial',
            'confirm_license_key' => 'WRONG-KEY',
        ])->assertStatus(422)->assertJsonValidationErrors(['confirm_license_key']);

        // Cancelling with exact key + reason -> 200
        $this->patchJson("/platform/licenses/{$license->id}/status", [
            'administrative_status' => LicenseAdministrativeStatus::Cancelled->value,
            'reason' => 'Rescisión formal de contrato comercial',
            'confirm_license_key' => 'rec-life-001',
        ])->assertOk();

        expect($license->fresh()->administrative_status)->toBe(LicenseAdministrativeStatus::Cancelled);

        // Editing a cancelled license -> 422
        $this->putJson("/platform/licenses/{$license->id}", [
            'plan_name' => 'Intento Edición',
            'starts_at' => now()->subMonth()->toDateString(),
            'grace_period_days' => 5,
            'max_users' => 10,
            'max_branches' => 2,
        ])->assertStatus(422)->assertJsonValidationErrors(['plan_name']);

        // Reactivating a cancelled license -> 422
        $this->patchJson("/platform/licenses/{$license->id}/status", [
            'administrative_status' => LicenseAdministrativeStatus::Active->value,
        ])->assertStatus(422)->assertJsonValidationErrors(['administrative_status']);
    });

    test('prevents lowering max_users or max_branches below active company usage', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        // 3 active members
        for ($i = 0; $i < 3; $i++) {
            $member = User::factory()->create(['status' => UserStatus::Active]);
            Membership::create([
                'user_id' => $member->id,
                'company_id' => $this->company->id,
                'status' => MembershipStatus::Active,
                'is_owner' => $i === 0,
            ]);
        }

        // 2 active locations
        for ($j = 1; $j <= 2; $j++) {
            CompanyLocation::create([
                'company_id' => $this->company->id,
                'name' => "Sede {$j}",
                'is_primary' => $j === 1,
                'address' => "Av. Principal {$j}00, Lima",
                'is_active' => true,
            ]);
        }

        // Issue below 3 seats -> 422
        $this->postJson('/platform/licenses', [
            'company_id' => $this->company->id,
            'plan_name' => 'Plan Insuficiente',
            'starts_at' => now()->toDateString(),
            'max_users' => 2,
            'max_branches' => 3,
        ])->assertStatus(422)->assertJsonValidationErrors(['max_users']);

        // Issue below 2 active branches -> 422
        $this->postJson('/platform/licenses', [
            'company_id' => $this->company->id,
            'plan_name' => 'Plan Sedes Insuficientes',
            'starts_at' => now()->toDateString(),
            'max_users' => 5,
            'max_branches' => 1,
        ])->assertStatus(422)->assertJsonValidationErrors(['max_branches']);

        // Valid issue with 5 users & 3 branches
        $this->postJson('/platform/licenses', [
            'company_id' => $this->company->id,
            'plan_name' => 'Plan Válido',
            'starts_at' => now()->toDateString(),
            'max_users' => 5,
            'max_branches' => 3,
        ])->assertCreated();

        $license = License::where('company_id', $this->company->id)->firstOrFail();

        // Downgrading below active seats on update -> 422
        $this->putJson("/platform/licenses/{$license->id}", [
            'plan_name' => 'Plan Recortado',
            'starts_at' => now()->toDateString(),
            'grace_period_days' => 5,
            'max_users' => 2,
            'max_branches' => 2,
        ])->assertStatus(422)->assertJsonValidationErrors(['max_users']);
    });

    test('updates commercial module metadata with sanitization and tracks global KPI stats under filters', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        $inventory = Module::where('slug', 'inventory')->firstOrFail();

        $updateMod = $this->putJson("/platform/modules/{$inventory->id}", [
            'name' => '<b>Inventarios</b> y Almacenes  ',
            'description' => '<p>Control de kardex y multialmacén</p>',
        ]);
        $updateMod->assertOk();
        $inventory->refresh();
        expect($inventory->name)->toBe('Inventarios y Almacenes');
        expect($inventory->description)->toBe('Control de kardex y multialmacén');
        expect($inventory->slug)->toBe('inventory');

        expect(
            CentralAuditLog::where('action', 'platform.module.updated')
                ->where('auditable_id', (string) $inventory->id)
                ->exists()
        )->toBeTrue();

        // Expiring soon license (expires in 10 days)
        License::create([
            'company_id' => $this->company->id,
            'license_key' => 'REC-SOON-2026',
            'plan_name' => 'Plan Por Vencer',
            'administrative_status' => LicenseAdministrativeStatus::Active,
            'starts_at' => now()->subDays(20),
            'expires_at' => now()->addDays(10),
            'grace_period_days' => 5,
            'max_users' => 10,
            'max_branches' => 2,
        ]);

        // Uncovered company without any license
        Company::create([
            'legal_name' => 'Empresa Sin Licencia SAC',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20603334449',
            'slug' => 'empresa-sin-licencia',
            'contact_email' => 'sinlic@example.com',
            'administrative_status' => CompanyStatus::Active,
        ]);

        // Query with search filter matching nothing -> stats still reflect global counts
        $filtered = $this->getJson('/platform/licenses?search=NOEXISTE123');
        $filtered->assertOk();
        expect($filtered->json('licenses'))->toHaveCount(0);
        expect($filtered->json('stats.total_licenses'))->toBe(1);
        expect($filtered->json('stats.active_licenses'))->toBe(1);
        expect($filtered->json('stats.expiring_soon_licenses'))->toBe(1);
        expect($filtered->json('stats.companies_without_active_license'))->toBe(1);

        // Filter expiring_soon returns the expiring license
        $expiringRes = $this->getJson('/platform/licenses?validity_status=expiring_soon');
        $expiringRes->assertOk();
        expect($expiringRes->json('licenses'))->toHaveCount(1);
        expect($expiringRes->json('licenses.0.is_expiring_soon'))->toBeTrue();
    });
});
