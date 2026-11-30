<?php

use App\Models\User;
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
use App\Modules\Licensing\Notifications\InvoiceDunningNotification;
use App\Modules\Licensing\Services\PlatformBillingService;
use Database\Seeders\CentralDatabaseSeeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;

beforeEach(function () {
    $this->seed(CentralDatabaseSeeder::class);
    config([
        'services.billing_webhooks.gateways.culqi' => 'test_culqi_hmac_secret',
        'services.billing_webhooks.tolerance_seconds' => 300,
    ]);
});

function createOpsSuperAdmin(): User
{
    $user = User::factory()->create([
        'status' => UserStatus::Active,
        'email_verified_at' => now(),
        'two_factor_secret' => encrypt('secret'),
        'two_factor_confirmed_at' => now(),
    ]);
    $role = PlatformRole::where('slug', 'super_admin')->firstOrFail();
    $user->platformRoles()->attach($role->id, ['assigned_at' => now()]);

    return $user;
}

describe('Cobro Digital B2B, Dunning y Operaciones de Flota (/pay, webhook, /platform/operations)', function () {
    test('public checkout portal renders valid payment_token invoices safely and returns 404 for unknown tokens', function () {
        $company = Company::create([
            'legal_name' => 'Cliente Portal Pago SAC',
            'trade_name' => 'PortalPay',
            'slug' => 'portal-pay',
            'tax_id' => '20608887776',
            'tax_id_type' => 'RUC',
            'contact_email' => 'pagos@portalpay.pe',
            'country_code' => 'PE',
            'administrative_status' => CompanyStatus::Active,
        ]);

        $invoice = app(PlatformBillingService::class)->issueInvoice($company, [
            'invoice_type' => InvoiceType::Extraordinary->value,
            'extraordinary_category' => 'implementation',
            'concept' => 'Puesta en marcha ERP',
            'currency_code' => 'PEN',
            'total_amount' => 590.00,
            'notes' => 'Nota interna privada del operador',
        ]);

        $res = $this->get("/pay/{$invoice->payment_token}");
        $res->assertOk();
        expect($res->getContent())->toContain($invoice->invoice_number)
            ->and($res->getContent())->not->toContain('Nota interna privada del operador');

        $this->get('/pay/token_inexistente_99999')->assertNotFound();
    });

    test('HMAC webhook verifies cryptographic signatures, anti-replay timestamp, amount integrity, and settles idempotently', function () {
        $company = Company::create([
            'legal_name' => 'Webhook Comercial SAC',
            'slug' => 'webhook-co',
            'tax_id' => '20607776665',
            'tax_id_type' => 'RUC',
            'contact_email' => 'finanzas@webhook.pe',
            'country_code' => 'PE',
            'administrative_status' => CompanyStatus::Active,
        ]);

        $invoice = app(PlatformBillingService::class)->issueInvoice($company, [
            'invoice_type' => InvoiceType::Extraordinary->value,
            'extraordinary_category' => 'other',
            'concept' => 'Cobro Digital Pasarela',
            'currency_code' => 'PEN',
            'total_amount' => 349.00,
        ]);

        $payload = json_encode([
            'payment_token' => $invoice->payment_token,
            'transaction_id' => 'CULQI-TX-90001',
            'status' => 'paid',
            'payment_method' => 'yape',
            'amount' => 349.00,
            'currency_code' => 'PEN',
        ], JSON_THROW_ON_ERROR);

        $nowTs = (string) time();

        // 1. Invalid HMAC signature -> 401 and audit log
        $this->call(
            'POST',
            '/api/v1/webhooks/billing/culqi',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_ACCEPT' => 'application/json',
                'HTTP_X_WEBHOOK_TIMESTAMP' => $nowTs,
                'HTTP_X_WEBHOOK_SIGNATURE' => 'deadbeef0000',
            ],
            $payload,
        )->assertUnauthorized();

        expect(CentralAuditLog::where('action', 'platform.billing.webhook_rejected')->exists())->toBeTrue();

        // 2. Expired timestamp -> 401
        $oldTs = (string) (time() - 900);
        $oldSig = hash_hmac('sha256', "{$oldTs}.{$payload}", 'test_culqi_hmac_secret');
        $this->call(
            'POST',
            '/api/v1/webhooks/billing/culqi',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_ACCEPT' => 'application/json',
                'HTTP_X_WEBHOOK_TIMESTAMP' => $oldTs,
                'HTTP_X_WEBHOOK_SIGNATURE' => $oldSig,
            ],
            $payload,
        )->assertUnauthorized();

        // 3. Mismatched amount -> 422 even with valid signature
        $tamperedAmountBody = json_encode([
            'payment_token' => $invoice->payment_token,
            'transaction_id' => 'CULQI-TX-90001',
            'status' => 'paid',
            'amount' => 10.00,
            'currency_code' => 'PEN',
        ], JSON_THROW_ON_ERROR);
        $tamperedSig = hash_hmac('sha256', "{$nowTs}.{$tamperedAmountBody}", 'test_culqi_hmac_secret');

        $this->call(
            'POST',
            '/api/v1/webhooks/billing/culqi',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_ACCEPT' => 'application/json',
                'HTTP_X_WEBHOOK_TIMESTAMP' => $nowTs,
                'HTTP_X_WEBHOOK_SIGNATURE' => $tamperedSig,
            ],
            $tamperedAmountBody,
        )->assertUnprocessable()->assertJsonValidationErrors(['amount']);

        // 4. Valid signature settles invoice & replays idempotently
        $validSig = hash_hmac('sha256', "{$nowTs}.{$payload}", 'test_culqi_hmac_secret');
        $server = [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_WEBHOOK_TIMESTAMP' => $nowTs,
            'HTTP_X_WEBHOOK_SIGNATURE' => 'sha256='.$validSig,
        ];

        $this->call('POST', '/api/v1/webhooks/billing/culqi', [], [], [], $server, $payload)
            ->assertOk()
            ->assertJsonPath('invoice_status', 'paid');

        $invoice->refresh();
        expect($invoice->status)->toBe(InvoiceStatus::Paid)
            ->and($invoice->payment_source)->toBe(PaymentSource::GatewayWebhook)
            ->and($invoice->payment_gateway)->toBe('culqi')
            ->and($invoice->gateway_transaction_id)->toBe('CULQI-TX-90001');

        // Replay returns 200 idempotently
        $this->call('POST', '/api/v1/webhooks/billing/culqi', [], [], [], $server, $payload)->assertOk();
    });

    test('automated dunning sends staged notices, suspends past-grace companies, and webhook settlement auto-reactivates them cleanly', function () {
        Notification::fake();
        $billingService = app(PlatformBillingService::class);

        $companyA = Company::create([
            'legal_name' => 'Empresa Aviso Previo SAC',
            'slug' => 'aviso-a',
            'tax_id' => '20601110001',
            'tax_id_type' => 'RUC',
            'contact_email' => 'a@empresa.pe',
            'country_code' => 'PE',
            'administrative_status' => CompanyStatus::Active,
        ]);
        $companyB = Company::create([
            'legal_name' => 'Empresa En Gracia SAC',
            'slug' => 'gracia-b',
            'tax_id' => '20601110002',
            'tax_id_type' => 'RUC',
            'contact_email' => 'b@empresa.pe',
            'country_code' => 'PE',
            'administrative_status' => CompanyStatus::Active,
        ]);
        $companyC = Company::create([
            'legal_name' => 'Empresa Mora Grave SAC',
            'slug' => 'mora-c',
            'tax_id' => '20601110003',
            'tax_id_type' => 'RUC',
            'contact_email' => 'c@empresa.pe',
            'country_code' => 'PE',
            'administrative_status' => CompanyStatus::Active,
        ]);

        $licenseC = License::create([
            'company_id' => $companyC->id,
            'license_key' => 'REC-DUN-C',
            'plan_name' => 'Plan Base',
            'billing_cycle' => BillingCycle::Monthly,
            'starts_at' => now()->subDays(40),
            'grace_period_days' => 5,
            'max_users' => 5,
            'max_branches' => 1,
        ]);

        // Stage 1: due in 3 days
        $invA = $billingService->issueInvoice($companyA, [
            'invoice_type' => InvoiceType::Extraordinary->value,
            'extraordinary_category' => 'other',
            'concept' => 'Proximo a vencer',
            'currency_code' => 'PEN',
            'total_amount' => 100.00,
            'issued_at' => now()->subDays(5)->toDateString(),
            'due_at' => now()->addDays(3)->toDateString(),
        ]);

        // Stage 2: overdue 2 days (within 5-day default grace)
        $invB = $billingService->issueInvoice($companyB, [
            'invoice_type' => InvoiceType::Extraordinary->value,
            'extraordinary_category' => 'other',
            'concept' => 'En periodo de gracia',
            'currency_code' => 'PEN',
            'total_amount' => 200.00,
            'issued_at' => now()->subDays(10)->toDateString(),
            'due_at' => now()->subDays(2)->toDateString(),
        ]);

        // Stage 3: overdue 10 days (exceeded 5-day license grace)
        $invC = $billingService->issueInvoice($companyC, [
            'license_id' => $licenseC->id,
            'invoice_type' => InvoiceType::Subscription->value,
            'concept' => 'Suscripcion vencida fuera de gracia',
            'currency_code' => 'PEN',
            'total_amount' => 300.00,
            'issued_at' => now()->subDays(20)->toDateString(),
            'due_at' => now()->subDays(10)->toDateString(),
        ]);

        expect(Artisan::call('billing:run-dunning'))->toBe(0);

        expect($invA->fresh()->dunning_level)->toBe(1)
            ->and($invB->fresh()->dunning_level)->toBe(2)
            ->and($invC->fresh()->dunning_level)->toBe(3)
            ->and($companyA->fresh()->administrative_status)->toBe(CompanyStatus::Active)
            ->and($companyB->fresh()->administrative_status)->toBe(CompanyStatus::Active)
            ->and($companyC->fresh()->administrative_status)->toBe(CompanyStatus::Suspended)
            ->and(str_starts_with((string) $companyC->fresh()->status_reason, 'DUNNING:'))->toBeTrue();

        Notification::assertSentOnDemandTimes(InvoiceDunningNotification::class, 3);

        // Running dunning again without stage progression sends 0 duplicate notifications
        Artisan::call('billing:run-dunning');
        Notification::assertSentOnDemandTimes(InvoiceDunningNotification::class, 3);

        // Settling Company C invoice via gateway webhook automatically reactivates Company C
        $payload = json_encode([
            'payment_token' => $invC->payment_token,
            'transaction_id' => 'CULQI-REACT-01',
            'status' => 'paid',
            'payment_method' => 'card',
            'amount' => 300.00,
            'currency_code' => 'PEN',
        ], JSON_THROW_ON_ERROR);
        $ts = (string) time();
        $sig = hash_hmac('sha256', "{$ts}.{$payload}", 'test_culqi_hmac_secret');

        $this->call('POST', '/api/v1/webhooks/billing/culqi', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_WEBHOOK_TIMESTAMP' => $ts,
            'HTTP_X_WEBHOOK_SIGNATURE' => $sig,
        ], $payload)->assertOk();

        expect($companyC->fresh()->administrative_status)->toBe(CompanyStatus::Active)
            ->and($companyC->fresh()->status_reason)->toBeNull()
            ->and(CentralAuditLog::where('action', 'platform.billing.dunning_auto_reactivated')->where('company_id', $companyC->id)->exists())->toBeTrue();
    });

    test('fleet operations console enforces permissions, monitors central health/failed_jobs, forgets jobs, and runs fleet migrations', function () {
        $admin = createOpsSuperAdmin();

        $unprivileged = User::factory()->create(['status' => UserStatus::Active]);
        $this->actingAs($unprivileged)->withSession(['auth.2fa_passed' => true])
            ->get('/platform/operations')
            ->assertForbidden();

        // support_agent has platform.provisioning.view but NOT platform.provisioning.manage
        $supportAgent = User::factory()->create([
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
            'two_factor_secret' => encrypt('secret'),
            'two_factor_confirmed_at' => now(),
        ]);
        $supportAgent->platformRoles()->attach(PlatformRole::where('slug', 'support_agent')->firstOrFail()->id, ['assigned_at' => now()]);

        $this->actingAs($supportAgent)->withSession(['auth.2fa_passed' => true])
            ->getJson('/platform/operations')
            ->assertOk()
            ->assertJsonPath('central_health.healthy', true);

        $this->actingAs($supportAgent)->withSession(['auth.2fa_passed' => true])
            ->postJson('/platform/operations/migrate-fleet')
            ->assertForbidden();

        // Insert a simulated failed job
        $uuid = (string) Str::uuid();
        DB::connection('central')->table('failed_jobs')->insert([
            'uuid' => $uuid,
            'connection' => 'database',
            'queue' => 'default',
            'payload' => json_encode(['displayName' => 'TestJob']),
            'exception' => "RuntimeException: Simulated test failure\nStack trace line 2",
            'failed_at' => now(),
        ]);

        $this->actingAs($admin)->withSession(['auth.2fa_passed' => true]);

        $opsRes = $this->getJson('/platform/operations');
        $opsRes->assertOk();
        expect($opsRes->json('central_health.failed_jobs_count'))->toBe(1)
            ->and($opsRes->json('failed_jobs.0.uuid'))->toBe($uuid);

        // Forget failed job cleanly
        $this->deleteJson("/platform/operations/failed-jobs/{$uuid}")->assertOk();
        expect(DB::connection('central')->table('failed_jobs')->where('uuid', $uuid)->exists())->toBeFalse()
            ->and(CentralAuditLog::where('action', 'platform.fleet.job_forgotten')->where('auditable_id', $uuid)->exists())->toBeTrue();

        // Run fleet migrations endpoint
        $this->postJson('/platform/operations/migrate-fleet')
            ->assertOk()
            ->assertJsonPath('result.failed', 0);

        expect(CentralAuditLog::where('action', 'platform.fleet.migrations_executed')->exists())->toBeTrue();
    });
});
