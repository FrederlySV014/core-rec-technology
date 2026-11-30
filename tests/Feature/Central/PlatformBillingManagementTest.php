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
use App\Modules\Licensing\Enums\InvoiceType;
use App\Modules\Licensing\Enums\PaymentSource;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Licensing\Models\PlatformInvoice;
use App\Modules\Licensing\Models\SubscriptionPlan;
use App\Modules\Licensing\Services\PlatformBillingService;
use Database\Seeders\CentralModuleSeeder;
use Database\Seeders\CentralPermissionSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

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

    test('operator can record manual bank reconciliation with evidence on pending invoice and void an erroneous invoice with full central audit trail', function () {
        Storage::fake('local');
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        // Create manual extraordinary B2B charge
        $createRes = $this->postJson('/platform/billing/invoices', [
            'company_id' => $this->company->id,
            'extraordinary_category' => 'implementation',
            'concept' => 'Implementación Inicial y Migración',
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
            ->and($invoice->invoice_type)->toBe(InvoiceType::Extraordinary)
            ->and($invoice->extraordinary_category)->toBe('implementation')
            ->and($invoice->payment_token)->not->toBeEmpty()
            ->and((float) $invoice->total_amount)->toBe(1062.00)
            ->and((float) $invoice->subtotal)->toBe(900.00)
            ->and((float) $invoice->tax_amount)->toBe(162.00);

        // Manual reconciliation requires mandatory evidence upload + unique payment_reference
        $payRes = $this->post(
            "/platform/billing/invoices/{$invoice->id}/pay",
            [
                'payment_method' => 'transfer',
                'payment_reference' => 'OP-99887766',
                'evidence' => UploadedFile::fake()->create('voucher-bcp.pdf', 120, 'application/pdf'),
                'notes' => 'Abono verificado en cuenta corriente',
            ],
            ['Accept' => 'application/json'],
        );

        $payRes->assertOk();
        $invoice->refresh();
        expect($invoice->status)->toBe(InvoiceStatus::Paid)
            ->and($invoice->payment_source)->toBe(PaymentSource::ManualReconciliation)
            ->and($invoice->payment_method)->toBe('transfer')
            ->and($invoice->payment_reference)->toBe('OP-99887766')
            ->and($invoice->reconciled_by_user_id)->toBe($this->manager->id)
            ->and($invoice->evidence_hash)->not->toBeEmpty()
            ->and(Storage::disk('local')->exists((string) $invoice->evidence_path))->toBeTrue()
            ->and($invoice->paid_at)->not->toBeNull();

        // Viewer can inspect/download the attached voucher evidence
        $this->actingAs($this->viewer)
            ->withSession(['auth.2fa_passed' => true])
            ->get("/platform/billing/invoices/{$invoice->id}/evidence")
            ->assertOk();

        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        // Trying to void a paid invoice should fail with 422
        $voidPaidRes = $this->postJson("/platform/billing/invoices/{$invoice->id}/void", [
            'reason' => 'Intento de anulación sobre factura pagada',
        ]);
        $voidPaidRes->assertStatus(422);

        // Create a second pending invoice and void it
        $secondRes = $this->postJson('/platform/billing/invoices', [
            'company_id' => $this->company->id,
            'extraordinary_category' => 'other',
            'concept' => 'Orden Duplicada por Error',
            'currency_code' => 'PEN',
            'total_amount' => 100.00,
            'include_igv' => false,
            'issued_at' => now()->toDateString(),
            'due_at' => now()->addDays(5)->toDateString(),
        ]);
        $secondRes->assertCreated();
        $secondId = $secondRes->json('invoice.id');

        // Downloading evidence on an invoice without voucher returns 404
        $this->get("/platform/billing/invoices/{$secondId}/evidence")->assertNotFound();

        $voidRes = $this->postJson("/platform/billing/invoices/{$secondId}/void", [
            'reason' => 'Orden duplicada por error operativo',
        ]);
        $voidRes->assertOk();

        expect(PlatformInvoice::findOrFail($secondId)->status)->toBe(InvoiceStatus::Voided)
            ->and(CentralAuditLog::where('action', 'platform.invoice.paid')->exists())->toBeTrue()
            ->and(CentralAuditLog::where('action', 'platform.invoice.voided')->exists())->toBeTrue();
    });

    test('enforces cross-company license check, amount/date validation, sanitization, and invoice uniqueness', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        $otherCompany = Company::create([
            'legal_name' => 'Competidor SAC',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20601239876',
            'slug' => 'competidor-bill',
            'contact_email' => 'comp@example.com',
            'administrative_status' => CompanyStatus::Active,
        ]);

        $otherLicense = License::create([
            'company_id' => $otherCompany->id,
            'license_key' => 'REC-OTHER-COMP-01',
            'plan_name' => 'Plan Ajeno',
            'starts_at' => now()->subDay(),
            'max_users' => 5,
            'max_branches' => 1,
        ]);

        // Manual charge requires extraordinary_category -> 422
        $this->postJson('/platform/billing/invoices', [
            'company_id' => $this->company->id,
            'concept' => 'Cargo sin Categoria',
            'total_amount' => 199,
        ])->assertStatus(422)->assertJsonValidationErrors(['extraordinary_category']);

        // Cross-company license_id -> 422
        $this->postJson('/platform/billing/invoices', [
            'company_id' => $this->company->id,
            'license_id' => $otherLicense->id,
            'extraordinary_category' => 'other',
            'concept' => 'Suscripción Inválida',
            'total_amount' => 199,
        ])->assertStatus(422)->assertJsonValidationErrors(['license_id']);

        // Cancelled company -> 422
        $cancelledCompany = Company::create([
            'legal_name' => 'Cerrada SAC',
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20604561239',
            'slug' => 'cerrada-bill',
            'contact_email' => 'cerrada@example.com',
            'administrative_status' => CompanyStatus::Cancelled,
        ]);

        $this->postJson('/platform/billing/invoices', [
            'company_id' => $cancelledCompany->id,
            'extraordinary_category' => 'other',
            'concept' => 'Intento Empresa Cancelada',
            'total_amount' => 100,
        ])->assertStatus(422)->assertJsonValidationErrors(['company_id']);

        // Zero or negative total_amount -> 422
        $this->postJson('/platform/billing/invoices', [
            'company_id' => $this->company->id,
            'extraordinary_category' => 'other',
            'concept' => 'Monto Cero',
            'total_amount' => 0,
        ])->assertStatus(422)->assertJsonValidationErrors(['total_amount']);

        // due_at before issued_at -> 422
        $this->postJson('/platform/billing/invoices', [
            'company_id' => $this->company->id,
            'extraordinary_category' => 'other',
            'concept' => 'Fechas Invertidas',
            'total_amount' => 100,
            'issued_at' => '2026-05-10',
            'due_at' => '2026-05-05',
        ])->assertStatus(422)->assertJsonValidationErrors(['due_at']);

        // Create sanitized invoice with lowercase custom number
        $this->postJson('/platform/billing/invoices', [
            'company_id' => $this->company->id,
            'extraordinary_category' => 'implementation',
            'invoice_number' => ' f001-custom-01 ',
            'concept' => '<b>Suscripción</b>   Corporativa ',
            'currency_code' => 'usd',
            'total_amount' => 250,
            'issued_at' => now()->toDateString(),
            'due_at' => now()->addDays(10)->toDateString(),
            'notes' => '<script>x</script>Nota contable',
        ])->assertCreated();

        $created = PlatformInvoice::where('invoice_number', 'F001-CUSTOM-01')->firstOrFail();
        expect($created->concept)->toBe('Suscripción Corporativa')
            ->and($created->currency_code)->toBe('USD')
            ->and($created->notes)->toBe('xNota contable');

        // Case-insensitive duplicate invoice_number -> 422 (not SQL 500)
        $this->postJson('/platform/billing/invoices', [
            'company_id' => $otherCompany->id,
            'extraordinary_category' => 'other',
            'invoice_number' => 'f001-custom-01',
            'concept' => 'Factura Duplicada',
            'total_amount' => 150,
        ])->assertStatus(422)->assertJsonValidationErrors(['invoice_number']);

        // Manual reconciliation without evidence or payment_reference -> 422
        $this->postJson("/platform/billing/invoices/{$created->id}/pay", [
            'payment_method' => 'transfer',
        ])->assertStatus(422)->assertJsonValidationErrors(['payment_reference', 'evidence']);

        // Payment date before issued_at -> 422
        Storage::fake('local');
        $this->post(
            "/platform/billing/invoices/{$created->id}/pay",
            [
                'payment_method' => 'transfer',
                'payment_reference' => 'OP-DATE-001',
                'evidence' => UploadedFile::fake()->create('voucher-date.pdf', 50, 'application/pdf'),
                'paid_at' => now()->subDays(5)->toDateString(),
            ],
            ['Accept' => 'application/json'],
        )->assertStatus(422)->assertJsonValidationErrors(['paid_at']);

        // Voiding without mandatory reason -> 422
        $this->postJson("/platform/billing/invoices/{$created->id}/void", [
            'reason' => 'abc',
        ])->assertStatus(422)->assertJsonValidationErrors(['reason']);
    });

    test('normalizes subscription plan code/fields, supports one_time cycle, filters accurately, and exports sanitized CSV', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        // Create one_time plan with uppercase/html input
        $this->postJson('/platform/billing/plans', [
            'name' => '<b>Plan</b>  Perpetuo',
            'code' => '  PLAN_PERPETUO_01 ',
            'description' => '<p>Licencia única perpetua</p>',
            'billing_cycle' => 'one_time',
            'currency_code' => 'usd',
            'price' => 4500,
            'default_max_users' => 20,
            'default_max_branches' => 5,
            'default_grace_days' => 0,
            'is_active' => true,
        ])->assertCreated();

        $oneTimePlan = SubscriptionPlan::where('code', 'plan_perpetuo_01')->firstOrFail();
        expect($oneTimePlan->name)->toBe('Plan Perpetuo')
            ->and($oneTimePlan->description)->toBe('Licencia única perpetua')
            ->and($oneTimePlan->billing_cycle)->toBe(BillingCycle::OneTime)
            ->and($oneTimePlan->currency_code)->toBe('USD')
            ->and($oneTimePlan->mrrEquivalent())->toBe(0.0);

        // Case-insensitive duplicate code -> 422
        $this->postJson('/platform/billing/plans', [
            'name' => 'Otro Plan',
            'code' => 'PLAN_PERPETUO_01',
            'billing_cycle' => 'monthly',
            'currency_code' => 'PEN',
            'price' => 100,
            'default_max_users' => 5,
            'default_max_branches' => 1,
            'default_grace_days' => 5,
        ])->assertStatus(422)->assertJsonValidationErrors(['code']);

        // Create 1 pending in-term PEN invoice + 1 overdue USD invoice (20 days past due) + 1 gateway-paid PEN invoice
        $this->postJson('/platform/billing/invoices', [
            'company_id' => $this->company->id,
            'extraordinary_category' => 'other',
            'invoice_number' => 'F001-PEND-01',
            'concept' => '=CMD|calc Mensualidad en Plazo',
            'currency_code' => 'PEN',
            'total_amount' => 200,
            'issued_at' => now()->toDateString(),
            'due_at' => now()->addDays(5)->toDateString(),
        ])->assertCreated();

        PlatformInvoice::create([
            'company_id' => $this->company->id,
            'invoice_number' => 'F001-MORA-20',
            'concept' => 'Factura Mora 20 Dias',
            'currency_code' => 'USD',
            'subtotal' => 254.24,
            'tax_amount' => 45.76,
            'total_amount' => 300.00,
            'status' => InvoiceStatus::Pending, // still pending in DB column, but due_at < today!
            'issued_at' => now()->subDays(30)->toDateString(),
            'due_at' => now()->subDays(20)->toDateString(),
        ]);

        $this->postJson('/platform/billing/invoices', [
            'company_id' => $this->company->id,
            'extraordinary_category' => 'onsite_support',
            'invoice_number' => 'F001-PAID-01',
            'concept' => 'Pago Recibido',
            'currency_code' => 'PEN',
            'total_amount' => 500,
            'issued_at' => now()->toDateString(),
            'due_at' => now()->toDateString(),
        ])->assertCreated();

        $paidCandidate = PlatformInvoice::where('invoice_number', 'F001-PAID-01')->firstOrFail();
        // SoD: manual creation cannot self-mark as paid
        expect($paidCandidate->status)->toBe(InvoiceStatus::Pending);

        app(PlatformBillingService::class)->confirmGatewayPayment(
            invoice: $paidCandidate,
            gateway: 'culqi',
            transactionId: 'TX-CULQI-500-01',
            paymentMethod: 'card',
        );

        // Status=pending filter must NOT include the overdue invoice
        $pendingOnly = $this->getJson('/platform/billing?status=pending');
        $pendingOnly->assertOk();
        expect($pendingOnly->json('invoices'))->toHaveCount(1)
            ->and($pendingOnly->json('invoices.0.invoice_number'))->toBe('F001-PEND-01');

        // Status=overdue filter includes overdue pending invoice
        $overdueOnly = $this->getJson('/platform/billing?status=overdue&currency=USD');
        $overdueOnly->assertOk();
        expect($overdueOnly->json('invoices'))->toHaveCount(1)
            ->and($overdueOnly->json('invoices.0.invoice_number'))->toBe('F001-MORA-20')
            ->and($overdueOnly->json('summary.aging.days_16_30.count'))->toBe(1)
            ->and((float) $overdueOnly->json('summary.collection_rate'))->toBe(50.0)
            ->and($overdueOnly->json('summary.totals_by_currency'))->toHaveCount(2);

        // CSV Export succeeds with BOM and neutralizes CSV formula injection
        $exportRes = $this->get('/platform/billing/invoices/export');
        $exportRes->assertOk();
        $csvContent = $exportRes->streamedContent();
        expect(str_starts_with($csvContent, "\xEF\xBB\xBF"))->toBeTrue()
            ->and($csvContent)->toContain('F001-PEND-01')
            ->and($csvContent)->toContain("'=CMD|calc Mensualidad en Plazo");
    });

    test('automated billing cycle generates one idempotent subscription invoice per period, marks overdue, and blocks duplicate periods', function () {
        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        $license = License::create([
            'company_id' => $this->company->id,
            'license_key' => 'REC-AUTO-CYCLE-01',
            'plan_name' => 'Plan Growth Mensual',
            'billing_cycle' => BillingCycle::Monthly,
            'currency_code' => 'PEN',
            'price' => 349.00,
            'discount_amount' => 0,
            'starts_at' => now()->toDateString(),
            'expires_at' => now()->addMonths(6)->toDateString(),
            'grace_period_days' => 5,
            'max_users' => 10,
            'max_branches' => 2,
        ]);

        $overdueInvoice = PlatformInvoice::create([
            'company_id' => $this->company->id,
            'invoice_number' => 'F001-AUTO-MORA-01',
            'invoice_type' => InvoiceType::Extraordinary,
            'extraordinary_category' => 'other',
            'concept' => 'Cargo pendiente vencido',
            'currency_code' => 'PEN',
            'subtotal' => 84.75,
            'tax_amount' => 15.25,
            'total_amount' => 100.00,
            'status' => InvoiceStatus::Pending,
            'issued_at' => now()->subDays(15)->toDateString(),
            'due_at' => now()->subDays(1)->toDateString(),
            'payment_token' => 'pay_test_mora_001',
        ]);

        // Viewer cannot run cycle manually
        $this->actingAs($this->viewer)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/billing/cycle/run')
            ->assertForbidden();

        // First automated cycle execution generates 1 invoice and marks 1 overdue
        $firstRun = $this->actingAs($this->manager)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/billing/cycle/run');

        $firstRun->assertOk();
        expect($firstRun->json('result.invoices_generated'))->toBe(1)
            ->and($firstRun->json('result.skipped_existing'))->toBe(0)
            ->and($firstRun->json('result.invoices_marked_overdue'))->toBe(1);

        $overdueInvoice->refresh();
        expect($overdueInvoice->status)->toBe(InvoiceStatus::Overdue);

        $subscriptionInvoice = PlatformInvoice::where('license_id', $license->id)->firstOrFail();
        expect($subscriptionInvoice->invoice_type)->toBe(InvoiceType::Subscription)
            ->and($subscriptionInvoice->payment_token)->not->toBeEmpty()
            ->and($subscriptionInvoice->billing_period_start)->not->toBeNull()
            ->and($subscriptionInvoice->billing_period_end)->not->toBeNull();

        // Second execution via Artisan command is strictly idempotent (0 duplicates)
        $exitCode = Artisan::call('billing:run-cycle');
        expect($exitCode)->toBe(0)
            ->and(PlatformInvoice::where('license_id', $license->id)->count())->toBe(1);

        // Service guard prevents creating a duplicate subscription invoice for the exact same period
        expect(fn () => app(PlatformBillingService::class)->issueInvoice($this->company, [
            'license_id' => $license->id,
            'invoice_type' => InvoiceType::Subscription->value,
            'concept' => 'Duplicado manual ilegal',
            'currency_code' => 'PEN',
            'total_amount' => 349.00,
            'billing_period_start' => $subscriptionInvoice->billing_period_start->toDateString(),
            'billing_period_end' => $subscriptionInvoice->billing_period_end->toDateString(),
        ]))->toThrow(ValidationException::class);
    });

    test('gateway webhook confirms payment idempotently and manual reconciliation rejects duplicate operation references and unauthorized evidence access', function () {
        Storage::fake('local');
        $service = app(PlatformBillingService::class);

        $firstInvoice = $service->issueInvoice($this->company, [
            'invoice_type' => InvoiceType::Extraordinary->value,
            'extraordinary_category' => 'implementation',
            'concept' => 'Cargo Pasarela Digital',
            'currency_code' => 'PEN',
            'total_amount' => 450.00,
        ]);

        // Gateway webhook settles invoice automatically and is idempotent on replay
        $settled = $service->confirmGatewayPayment(
            invoice: $firstInvoice,
            gateway: 'mercadopago',
            transactionId: 'MP-TX-10001',
            paymentMethod: 'yape',
        );
        expect($settled->status)->toBe(InvoiceStatus::Paid)
            ->and($settled->payment_source)->toBe(PaymentSource::GatewayWebhook)
            ->and($settled->payment_gateway)->toBe('mercadopago')
            ->and($settled->gateway_transaction_id)->toBe('MP-TX-10001');

        $replayed = $service->confirmGatewayPayment(
            invoice: $firstInvoice,
            gateway: 'mercadopago',
            transactionId: 'MP-TX-10001',
            paymentMethod: 'yape',
        );
        expect($replayed->id)->toBe($settled->id);

        // Two pending invoices for manual reconciliation duplicate-reference check
        $invA = $service->issueInvoice($this->company, [
            'invoice_type' => InvoiceType::Extraordinary->value,
            'extraordinary_category' => 'data_migration',
            'concept' => 'Migración A',
            'currency_code' => 'PEN',
            'total_amount' => 300.00,
        ]);
        $invB = $service->issueInvoice($this->company, [
            'invoice_type' => InvoiceType::Extraordinary->value,
            'extraordinary_category' => 'onsite_support',
            'concept' => 'Soporte B',
            'currency_code' => 'PEN',
            'total_amount' => 200.00,
        ]);

        $this->actingAs($this->manager)->withSession(['auth.2fa_passed' => true]);

        $this->post(
            "/platform/billing/invoices/{$invA->id}/pay",
            [
                'payment_method' => 'transfer',
                'payment_reference' => 'OP-UNICA-777',
                'evidence' => UploadedFile::fake()->create('voucher-a.pdf', 90, 'application/pdf'),
            ],
            ['Accept' => 'application/json'],
        )->assertOk();

        // Duplicate reference (even lowercase) on invB is rejected with 422
        $this->post(
            "/platform/billing/invoices/{$invB->id}/pay",
            [
                'payment_method' => 'transfer',
                'payment_reference' => 'op-unica-777',
                'evidence' => UploadedFile::fake()->create('voucher-b.pdf', 90, 'application/pdf'),
            ],
            ['Accept' => 'application/json'],
        )->assertStatus(422)->assertJsonValidationErrors(['payment_reference']);

        // User without platform.billing.view cannot download voucher evidence
        $unprivileged = User::factory()->create([
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
            'two_factor_secret' => encrypt('secret'),
            'two_factor_confirmed_at' => now(),
        ]);

        $this->actingAs($unprivileged)
            ->withSession(['auth.2fa_passed' => true])
            ->get("/platform/billing/invoices/{$invA->id}/evidence")
            ->assertForbidden();
    });
});
