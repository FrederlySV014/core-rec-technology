<?php

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Models\PlatformRole;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Identity\Enums\UserStatus;
use App\Modules\Licensing\Enums\BillingCycle;
use App\Modules\Licensing\Enums\InvoiceStatus;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Licensing\Models\PlatformInvoice;
use App\Modules\Licensing\Models\SubscriptionPlan;
use Database\Seeders\CentralModuleSeeder;
use Database\Seeders\CentralPermissionSeeder;

describe('Platform Economic Model, Subscription Plans & B2B Billing (/platform/billing)', function () {
    beforeEach(function () {
        $this->seed(CentralModuleSeeder::class);
        $this->seed(CentralPermissionSeeder::class);

        $viewPerm = Permission::firstOrCreate(
            ['slug' => 'platform.billing.view'],
            ['scope' => PermissionScope::Platform, 'name' => 'Ver Finanzas SaaS']
        );

        $managePerm = Permission::firstOrCreate(
            ['slug' => 'platform.billing.manage'],
            ['scope' => PermissionScope::Platform, 'name' => 'Administrar Finanzas SaaS']
        );

        $licenseManagePerm = Permission::firstOrCreate(
            ['slug' => 'platform.licenses.manage'],
            ['scope' => PermissionScope::Platform, 'name' => 'Administrar Licencias']
        );

        $viewerRole = PlatformRole::firstOrCreate(
            ['slug' => 'billing_viewer_test'],
            ['name' => 'Visor Financiero SaaS']
        );
        $viewerRole->permissions()->sync([$viewPerm->id]);

        $managerRole = PlatformRole::firstOrCreate(
            ['slug' => 'billing_manager_test'],
            ['name' => 'Gestor Financiero SaaS']
        );
        $managerRole->permissions()->sync([$viewPerm->id, $managePerm->id, $licenseManagePerm->id]);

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
            'legal_name' => 'Inversiones Digitales Andinas SAC',
            'trade_name' => 'AndinaDigital',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20609911223',
            'slug' => 'andina-digital',
            'contact_email' => 'finanzas@andinadigital.pe',
            'administrative_status' => CompanyStatus::Active,
        ]);
    });

    test('operator with view permission can inspect billing dashboard and financial KPIs but cannot mutate plans or invoices', function () {
        $this->actingAs($this->viewer)->withSession(['auth.2fa_passed' => true]);

        $response = $this->getJson('/platform/billing');
        $response->assertOk();
        $response->assertJsonStructure([
            'status',
            'plans',
            'invoices',
            'summary' => [
                'mrr',
                'arr',
                'arpu',
                'active_paying_companies',
                'collected_total',
                'pending_receivables',
                'overdue_receivables',
                'overdue_invoices_count',
            ],
            'can',
        ]);
        expect($response->json('can.manage_billing'))->toBeFalse();

        $forbidden = $this->postJson('/platform/billing/plans', [
            'name' => 'Plan Prohibido',
            'code' => 'plan_prohibido',
            'billing_cycle' => 'monthly',
            'currency_code' => 'PEN',
            'price' => 199,
            'default_max_users' => 5,
            'default_max_branches' => 1,
            'default_grace_days' => 5,
            'module_ids' => [],
        ]);
        $forbidden->assertForbidden();
    });

    test('operator with manage permission can create and update a subscription plan with module dependency validation', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        $inventory = Module::where('slug', 'inventory')->firstOrFail();
        $sales = Module::where('slug', 'sales')->firstOrFail();

        // Attempting to create plan with 'sales' without 'inventory' should fail validation
        $invalid = $this->postJson('/platform/billing/plans', [
            'name' => 'Plan Incompleto',
            'code' => 'plan_incompleto',
            'billing_cycle' => 'monthly',
            'currency_code' => 'PEN',
            'price' => 299.00,
            'default_max_users' => 10,
            'default_max_branches' => 2,
            'default_grace_days' => 5,
            'module_ids' => [$sales->id],
        ]);
        $invalid->assertStatus(422);
        $invalid->assertJsonValidationErrors(['module_ids']);

        // Valid plan creation
        $response = $this->postJson('/platform/billing/plans', [
            'name' => 'Plan Pro E-Commerce',
            'code' => 'pro_ecommerce_test',
            'description' => 'Plan ideal para tiendas virtuales en expansión.',
            'billing_cycle' => 'monthly',
            'currency_code' => 'PEN',
            'price' => 349.00,
            'default_max_users' => 12,
            'default_max_branches' => 3,
            'default_grace_days' => 7,
            'is_active' => true,
            'module_ids' => [$inventory->id, $sales->id],
        ]);

        $response->assertCreated();

        $plan = SubscriptionPlan::where('code', 'pro_ecommerce_test')->firstOrFail();
        expect((float) $plan->price)->toBe(349.00)
            ->and($plan->billing_cycle)->toBe(BillingCycle::Monthly)
            ->and($plan->mrrEquivalent())->toBe(349.00)
            ->and($plan->modules()->pluck('slug')->all())->toContain('core_commercial', 'inventory', 'sales');

        // Update the plan to annual
        $updateResponse = $this->putJson("/platform/billing/plans/{$plan->id}", [
            'name' => 'Plan Pro E-Commerce Anual',
            'code' => 'pro_ecommerce_test',
            'description' => 'Actualizado a ciclo anual.',
            'billing_cycle' => 'annual',
            'currency_code' => 'PEN',
            'price' => 3480.00,
            'default_max_users' => 15,
            'default_max_branches' => 4,
            'default_grace_days' => 10,
            'is_active' => true,
            'module_ids' => [$inventory->id, $sales->id],
        ]);

        $updateResponse->assertOk();
        $plan->refresh();
        expect($plan->billing_cycle)->toBe(BillingCycle::Annual)
            ->and($plan->mrrEquivalent())->toBe(290.00);
    });

    test('issuing a license linked to a subscription plan calculates MRR and automatically generates a B2B invoice', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        $inventory = Module::where('slug', 'inventory')->firstOrFail();

        $plan = SubscriptionPlan::create([
            'name' => 'Plan Growth Mensual',
            'code' => 'growth_monthly',
            'billing_cycle' => BillingCycle::Monthly,
            'currency_code' => 'PEN',
            'price' => 400.00,
            'default_max_users' => 15,
            'default_max_branches' => 3,
            'default_grace_days' => 5,
            'is_active' => true,
        ]);
        $plan->modules()->sync([$inventory->id]);

        $response = $this->postJson('/platform/licenses', [
            'company_id' => $this->company->id,
            'subscription_plan_id' => $plan->id,
            'plan_name' => $plan->name,
            'billing_cycle' => 'monthly',
            'currency_code' => 'PEN',
            'price' => 400.00,
            'discount_amount' => 50.00,
            'starts_at' => now()->subDay()->toDateString(),
            'expires_at' => now()->addYear()->toDateString(),
            'grace_period_days' => 5,
            'max_users' => 15,
            'max_branches' => 3,
            'module_ids' => [$inventory->id],
            'generate_invoice' => true,
            'mark_invoice_paid' => false,
        ]);

        $response->assertCreated();

        $license = License::where('company_id', $this->company->id)->firstOrFail();
        expect($license->netPrice())->toBe(350.00)
            ->and($license->mrrEquivalent())->toBe(350.00);

        $invoice = PlatformInvoice::where('license_id', $license->id)->firstOrFail();
        expect((float) $invoice->total_amount)->toBe(350.00)
            ->and($invoice->status)->toBe(InvoiceStatus::Pending);

        // Verify financial summary reflects active MRR and pending receivable
        $billingSummary = $this->getJson('/platform/billing');
        $billingSummary->assertOk();
        expect((float) $billingSummary->json('summary.mrr'))->toBe(350.00)
            ->and((float) $billingSummary->json('summary.arr'))->toBe(4200.00)
            ->and((float) $billingSummary->json('summary.pending_receivables'))->toBe(350.00);
    });

    test('operator can record payment on pending invoice and void an erroneous invoice with full central audit trail', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        // Create manual B2B invoice
        $createRes = $this->postJson('/platform/billing/invoices', [
            'company_id' => $this->company->id,
            'concept' => 'Suscripción Corporativa Trimestral',
            'currency_code' => 'PEN',
            'total_amount' => 1062.00,
            'include_igv' => true,
            'issued_at' => now()->subDays(10)->toDateString(),
            'due_at' => now()->subDays(2)->toDateString(),
            'notes' => 'Factura vencida por cobrar',
        ]);

        $createRes->assertCreated();
        $invoiceId = $createRes->json('invoice.id');

        // Because due_at < today, status should automatically resolve to overdue
        $invoice = PlatformInvoice::findOrFail($invoiceId);
        expect($invoice->status)->toBe(InvoiceStatus::Overdue)
            ->and((float) $invoice->total_amount)->toBe(1062.00)
            ->and((float) $invoice->subtotal)->toBe(900.00)
            ->and((float) $invoice->tax_amount)->toBe(162.00);

        // Record payment
        $payRes = $this->postJson("/platform/billing/invoices/{$invoice->id}/pay", [
            'payment_method' => 'transfer',
            'payment_reference' => 'OP-99887766',
            'notes' => 'Abono verificado en cuenta corriente',
        ]);

        $payRes->assertOk();
        $invoice->refresh();
        expect($invoice->status)->toBe(InvoiceStatus::Paid)
            ->and($invoice->payment_method)->toBe('transfer')
            ->and($invoice->payment_reference)->toBe('OP-99887766')
            ->and($invoice->paid_at)->not->toBeNull();

        // Trying to void a paid invoice should fail with 422
        $voidPaidRes = $this->postJson("/platform/billing/invoices/{$invoice->id}/void");
        $voidPaidRes->assertStatus(422);

        // Create a second pending invoice and void it
        $secondRes = $this->postJson('/platform/billing/invoices', [
            'company_id' => $this->company->id,
            'concept' => 'Orden Duplicada por Error',
            'currency_code' => 'PEN',
            'total_amount' => 100.00,
            'include_igv' => false,
            'issued_at' => now()->toDateString(),
            'due_at' => now()->addDays(5)->toDateString(),
        ]);
        $secondId = $secondRes->json('invoice.id');

        $voidRes = $this->postJson("/platform/billing/invoices/{$secondId}/void");
        $voidRes->assertOk();

        expect(PlatformInvoice::findOrFail($secondId)->status)->toBe(InvoiceStatus::Voided)
            ->and(CentralAuditLog::where('action', 'platform.invoice.paid')->exists())->toBeTrue()
            ->and(CentralAuditLog::where('action', 'platform.invoice.voided')->exists())->toBeTrue();
    });
});
