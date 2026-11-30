<?php

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Models\PlatformRole;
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
use App\Modules\Licensing\Services\PlatformDunningService;
use Database\Seeders\CentralModuleSeeder;
use Database\Seeders\CentralPermissionSeeder;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;

describe('Executive SaaS Dashboard & Adaptive Central View (/dashboard)', function () {
    beforeEach(function () {
        $this->seed(CentralModuleSeeder::class);
        $this->seed(CentralPermissionSeeder::class);

        $perm = Permission::firstOrCreate(
            ['slug' => 'platform.companies.view'],
            ['scope' => PermissionScope::Platform, 'name' => 'Ver Empresas']
        );

        $operatorRole = PlatformRole::firstOrCreate(
            ['slug' => 'executive_operator_test'],
            ['name' => 'Operador Ejecutivo SaaS']
        );
        $operatorRole->permissions()->sync([$perm->id]);

        $this->operator = User::factory()->create([
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
            'two_factor_secret' => encrypt('secret'),
            'two_factor_confirmed_at' => now(),
        ]);
        $this->operator->platformRoles()->attach($operatorRole->id);

        $this->commercialUser = User::factory()->create([
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
        ]);
    });

    test('SaaS operator receives consolidated executive saasOverview with financial, operational, module adoption and proactive alerts', function () {
        $companyActive = Company::create([
            'legal_name' => 'Retail Pacífico SAC',
            'trade_name' => 'PacíficoStore',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20601112223',
            'slug' => 'retail-pacifico',
            'contact_email' => 'admin@pacificostore.pe',
            'administrative_status' => CompanyStatus::Active,
        ]);

        $core = Module::where('slug', 'core_commercial')->firstOrFail();
        $inventory = Module::where('slug', 'inventory')->firstOrFail();

        // Active license expiring in 10 days (triggers expiring_soon alert)
        $startsAt = now()->subMonths(11);
        $expiresAt = now()->addDays(10);
        $license = License::create([
            'company_id' => $companyActive->id,
            'license_key' => 'LIC-EXEC-001',
            'plan_name' => 'Plan Pro Comercial',
            'billing_cycle' => BillingCycle::Monthly,
            'currency_code' => 'PEN',
            'price' => 349.00,
            'discount_amount' => 0.00,
            'administrative_status' => LicenseAdministrativeStatus::Active,
            'starts_at' => $startsAt,
            'expires_at' => $expiresAt,
            'grace_period_days' => 5,
            'effective_ends_at' => $expiresAt->copy()->addDays(5),
            'max_users' => 10,
            'max_branches' => 2,
        ]);
        $license->modules()->sync([$core->id, $inventory->id]);

        // Overdue B2B invoice (triggers invoice_overdue alert)
        PlatformInvoice::create([
            'company_id' => $companyActive->id,
            'license_id' => $license->id,
            'invoice_number' => 'REC-2026-99001',
            'concept' => 'Mensualidad Pendiente',
            'currency_code' => 'PEN',
            'subtotal' => 295.76,
            'tax_amount' => 53.24,
            'total_amount' => 349.00,
            'status' => InvoiceStatus::Overdue,
            'issued_at' => now()->subDays(15)->toDateString(),
            'due_at' => now()->subDays(5)->toDateString(),
        ]);

        $this->actingAs($this->operator);

        $response = $this->getJson('/dashboard');
        $response->assertOk();
        $response->assertJsonStructure([
            'memberships',
            'canAccessPlatform',
            'saasOverview' => [
                'financial' => [
                    'mrr',
                    'arr',
                    'arpu',
                    'overdue_receivables',
                ],
                'operational' => [
                    'companies_total',
                    'companies_active',
                    'licenses_active',
                    'licenses_expiring_30d',
                    'tenants_ready',
                    'tenants_pending',
                ],
                'module_adoption',
                'action_alerts',
                'recent_activity',
            ],
        ]);

        expect($response->json('canAccessPlatform'))->toBeTrue()
            ->and((float) $response->json('saasOverview.financial.mrr'))->toBe(349.00)
            ->and((float) $response->json('saasOverview.financial.overdue_receivables'))->toBe(349.00)
            ->and($response->json('saasOverview.operational.licenses_expiring_30d'))->toBe(1);

        $alertTypes = collect($response->json('saasOverview.action_alerts'))->pluck('type')->all();
        expect($alertTypes)->toContain('expiring_soon', 'tenant_unprovisioned', 'invoice_overdue');

        // Confirm default connection remains central
        expect(DB::getDefaultConnection())->toBe('central');
    });

    test('standard commercial user does not receive saasOverview and only sees authorized company memberships', function () {
        $company = Company::create([
            'legal_name' => 'Bodega Digital Lima SAC',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20604445556',
            'slug' => 'bodega-digital-lima',
            'contact_email' => 'hola@bodegadigital.pe',
            'administrative_status' => CompanyStatus::Active,
        ]);

        Membership::create([
            'company_id' => $company->id,
            'user_id' => $this->commercialUser->id,
            'status' => MembershipStatus::Active,
            'is_owner' => true,
        ]);

        $this->actingAs($this->commercialUser);

        $response = $this->getJson('/dashboard');
        $response->assertOk();

        expect($response->json('canAccessPlatform'))->toBeFalse()
            ->and($response->json('saasOverview'))->toBeNull()
            ->and($response->json('memberships'))->toHaveCount(1)
            ->and($response->json('memberships.0.company.slug'))->toBe('bodega-digital-lima');
    });

    test('multi-company worker sees enriched authorizedCompanies switcher prop, tax identity, module names, and 2FA indicator', function () {
        $worker = User::factory()->create([
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
            'two_factor_secret' => null,
            'two_factor_confirmed_at' => null,
        ]);

        $companyZ = Company::create([
            'legal_name' => 'Zeta Inversiones SAC',
            'trade_name' => 'Zeta Market',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20609001111',
            'slug' => 'zeta-market',
            'contact_email' => 'hola@zeta.pe',
            'administrative_status' => CompanyStatus::Active,
        ]);

        $companyA = Company::create([
            'legal_name' => 'Alpha Retail SAC',
            'trade_name' => 'Alpha Store',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20609002222',
            'slug' => 'alpha-store',
            'contact_email' => 'hola@alpha.pe',
            'administrative_status' => CompanyStatus::Active,
        ]);

        Membership::create([
            'company_id' => $companyZ->id,
            'user_id' => $worker->id,
            'status' => MembershipStatus::Active,
            'is_owner' => true,
        ]);
        Membership::create([
            'company_id' => $companyA->id,
            'user_id' => $worker->id,
            'status' => MembershipStatus::Active,
            'is_owner' => false,
        ]);

        $this->actingAs($worker);

        $jsonRes = $this->getJson('/dashboard');
        $jsonRes->assertOk();

        // Alphabetically sorted by trade_name: Alpha Store first, Zeta Market second
        expect($jsonRes->json('memberships'))->toHaveCount(2)
            ->and($jsonRes->json('memberships.0.company.slug'))->toBe('alpha-store')
            ->and($jsonRes->json('memberships.0.company.tax_id'))->toBe('20609002222')
            ->and($jsonRes->json('memberships.0.requires_two_factor_setup'))->toBeFalse()
            ->and($jsonRes->json('memberships.1.company.slug'))->toBe('zeta-market')
            ->and($jsonRes->json('memberships.1.requires_two_factor_setup'))->toBeTrue();

        // Inertia shared auth.authorizedCompanies exposes both active companies for the sidebar switcher
        $this->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('dashboard')
                ->has('auth.authorizedCompanies', 2)
                ->where('auth.authorizedCompanies.0.slug', 'alpha-store')
                ->where('auth.authorizedCompanies.1.slug', 'zeta-market')
            );
    });

    test('restricted memberships expose dunning payment link exclusively to owner and isolate suspended memberships', function () {
        $owner = User::factory()->create(['status' => UserStatus::Active, 'email_verified_at' => now()]);
        $employee = User::factory()->create(['status' => UserStatus::Active, 'email_verified_at' => now()]);

        $dunningCompany = Company::create([
            'legal_name' => 'Morosa Comercial SAC',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20605553331',
            'slug' => 'morosa-comercial',
            'contact_email' => 'finanzas@morosa.pe',
            'administrative_status' => CompanyStatus::Suspended,
            'status_reason' => PlatformDunningService::DUNNING_REASON_PREFIX.' Suspensión automática por mora vencida (REC-MORA-01)',
        ]);

        PlatformInvoice::create([
            'company_id' => $dunningCompany->id,
            'invoice_number' => 'REC-MORA-01',
            'concept' => 'Mensualidad vencida',
            'currency_code' => 'PEN',
            'subtotal' => 295.76,
            'tax_amount' => 53.24,
            'total_amount' => 349.00,
            'status' => InvoiceStatus::Overdue,
            'issued_at' => now()->subDays(20)->toDateString(),
            'due_at' => now()->subDays(10)->toDateString(),
            'payment_token' => 'pay_tok_dunning_owner_01',
        ]);

        $activeCompanySuspendedMember = Company::create([
            'legal_name' => 'Activa Pero Miembro Suspendido SAC',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20605554442',
            'slug' => 'activa-susp-member',
            'contact_email' => 'rrhh@activa.pe',
            'administrative_status' => CompanyStatus::Active,
        ]);

        Membership::create([
            'company_id' => $dunningCompany->id,
            'user_id' => $owner->id,
            'status' => MembershipStatus::Active,
            'is_owner' => true,
        ]);
        Membership::create([
            'company_id' => $dunningCompany->id,
            'user_id' => $employee->id,
            'status' => MembershipStatus::Active,
            'is_owner' => false,
        ]);
        Membership::create([
            'company_id' => $activeCompanySuspendedMember->id,
            'user_id' => $employee->id,
            'status' => MembershipStatus::Suspended,
            'is_owner' => false,
        ]);

        // Owner sees checkout_url and invoice details
        $ownerRes = $this->actingAs($owner)->getJson('/dashboard');
        $ownerRes->assertOk();
        expect($ownerRes->json('memberships'))->toHaveCount(0)
            ->and($ownerRes->json('restrictedMemberships'))->toHaveCount(1)
            ->and($ownerRes->json('restrictedMemberships.0.restriction_type'))->toBe('company_suspended_dunning')
            ->and($ownerRes->json('restrictedMemberships.0.checkout_url'))->toContain('/pay/pay_tok_dunning_owner_01')
            ->and($ownerRes->json('restrictedMemberships.0.pending_invoice_number'))->toBe('REC-MORA-01');

        // Employee does NOT receive checkout_url or billing figures, and sees both restrictions cleanly
        $empRes = $this->actingAs($employee)->getJson('/dashboard');
        $empRes->assertOk();
        expect($empRes->json('memberships'))->toHaveCount(0)
            ->and($empRes->json('restrictedMemberships'))->toHaveCount(2);

        $dunningEntry = collect($empRes->json('restrictedMemberships'))->firstWhere('company.slug', 'morosa-comercial');
        $memberSuspEntry = collect($empRes->json('restrictedMemberships'))->firstWhere('company.slug', 'activa-susp-member');

        expect($dunningEntry['checkout_url'])->toBeNull()
            ->and($dunningEntry['pending_invoice_number'])->toBeNull()
            ->and($memberSuspEntry['restriction_type'])->toBe('membership_suspended');
    });
});
