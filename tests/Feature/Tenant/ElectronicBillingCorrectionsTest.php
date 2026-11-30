<?php

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\Permission;
use App\Modules\Catalog\Enums\ItemType;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\UnitOfMeasure;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Enums\UserStatus;
use App\Modules\Identity\Models\Membership;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\ProductStock;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\InventoryStockService;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Services\TenantProvisioningService;
use App\Modules\Sales\Models\Customer;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

describe('Electronic Billing Corrections, CDR, Retries & Void (Phase 24)', function () {
    $cleanupCompanies = [];

    beforeEach(function () {
        Artisan::call('db:seed', ['--class' => 'CentralModuleSeeder']);
        Artisan::call('db:seed', ['--class' => 'CentralPermissionSeeder']);
        Artisan::call('db:seed', ['--class' => 'CentralRoleTemplateSeeder']);
    });

    afterEach(function () use (&$cleanupCompanies) {
        $provisioner = app(TenantProvisioningService::class);
        $manager = app(TenantConnectionManager::class);
        $manager->disconnect();

        foreach ($cleanupCompanies as $company) {
            try {
                $provisioner->dropTenantDatabase($company);
                $company->forceDelete();
            } catch (Throwable) {
                // Ignore teardown errors
            }
        }
        $cleanupCompanies = [];
    });

    function createCorrectionsBillingCompany(string $suffix, array &$cleanupList, array $rolePermissions = [
        'sales.orders.view',
        'sales.orders.create',
        'billing.invoices.view',
        'billing.invoices.issue',
        'billing.invoices.cancel',
    ]): array
    {
        $inventoryModule = Module::where('slug', 'inventory')->firstOrFail();
        $salesModule = Module::where('slug', 'sales')->firstOrFail();
        $billingModule = Module::where('slug', 'sunat_billing')->firstOrFail();

        $unique = Str::lower(Str::random(6));
        $company = Company::create([
            'legal_name' => "Corr Billing {$suffix} {$unique} S.A.C.",
            'trade_name' => "CorrBil {$suffix}",
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20'.rand(100000000, 999999999),
            'slug' => "corr-bil-{$suffix}-{$unique}",
            'contact_email' => "corrbil.{$suffix}.{$unique}@example.com",
            'administrative_status' => CompanyStatus::Active,
            'technical_provisioning_status' => ProvisioningStatus::Pending,
        ]);

        $cleanupList[] = $company;

        $license = License::create([
            'company_id' => $company->id,
            'license_key' => 'LIC-CBIL-'.Str::upper(Str::random(8)),
            'plan_name' => 'Plan Empresarial Pro',
            'max_users' => 15,
            'starts_at' => now()->subDay(),
            'expires_at' => now()->addYear(),
            'grace_period_days' => 15,
            'administrative_status' => LicenseAdministrativeStatus::Active,
        ]);

        $license->modules()->sync([$inventoryModule->id, $salesModule->id, $billingModule->id]);

        $role = CompanyRole::create([
            'company_id' => $company->id,
            'name' => 'Billing Corrections Role',
            'slug' => 'billing_corr_role',
            'is_system' => false,
        ]);

        $permissionIds = Permission::where('scope', PermissionScope::Company)
            ->whereIn('slug', $rolePermissions)
            ->pluck('id')
            ->all();
        $role->permissions()->sync($permissionIds);

        $provisioner = app(TenantProvisioningService::class);
        try {
            $provisioner->dropTenantDatabase($company);
        } catch (Throwable) {
        }
        $provisioner->provision($company);
        $company->refresh();

        $user = User::factory()->create([
            'status' => UserStatus::Active,
            'two_factor_secret' => encrypt('JBSWY3DPEHPK3PXP'),
            'two_factor_confirmed_at' => now(),
        ]);

        $membership = Membership::create([
            'company_id' => $company->id,
            'user_id' => $user->id,
            'status' => MembershipStatus::Active,
            'is_owner' => false,
        ]);
        $membership->assignRole($role);

        return ['company' => $company, 'user' => $user];
    }

    test('handles emission error, retry recovery, CDR download, Credit Note with restock, Debit Note and Void', function () use (&$cleanupCompanies) {
        Storage::fake('local');

        Http::fake([
            'https://pse.retry.test/emit' => Http::sequence()
                ->push(['code' => '503', 'message' => 'Servicio temporalmente no disponible'], 503)
                ->push([
                    'accepted' => true,
                    'code' => '0',
                    'description' => 'Aceptado en reintento',
                    'cdr_base64' => base64_encode('<cdr>OK</cdr>'),
                ], 200),
            'https://pse.retry.test/emit/status*' => Http::response([
                'status' => 'accepted',
                'code' => '0',
                'description' => 'Confirmado por consulta',
            ], 200),
        ]);

        $setup = createCorrectionsBillingCompany('retry-corr', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        // Configure PSE/OSE REST to test failure + retry
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->putJson("/app/{$company->slug}/billing/settings", [
                'provider' => 'pse_ose_rest',
                'environment' => 'beta',
                'issuer_ruc' => $company->tax_id,
                'issuer_legal_name' => $company->legal_name,
                'pse_endpoint_url' => 'https://pse.retry.test/emit',
                'pse_api_token' => 'token-123',
            ])->assertOk();

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'ROUT-WIFI',
            'name' => 'Router WiFi 6',
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $warehouse = Warehouse::create(['name' => 'Central', 'code' => 'ALM-01', 'is_default' => true, 'is_active' => true]);
        $rucCustomer = Customer::create(['document_type' => 'ruc', 'document_number' => '20609998881', 'name' => 'Corp Compradora S.A.C.']);
        app(InventoryStockService::class)->recordMovement($product, $warehouse, StockMovementType::Initial, 10.0, $user);
        $manager->disconnect();

        // Create sale for 3 units (stock: 10 -> 7)
        $sale = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales", [
                'warehouse_id' => $warehouse->id,
                'customer_id' => $rucCustomer->id,
                'payment_method' => 'transfer',
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 3, 'unit_price' => 200.00],
                ],
            ])->assertCreated();

        // 1. First emission attempt fails (HTTP 503 -> rejected)
        $invResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/orders/{$sale->json('order.id')}/issue", [
                'document_type' => '01',
            ])->assertCreated();

        $docId = $invResp->json('document.id');
        expect($invResp->json('document.status'))->toBe('rejected');

        // 2. Retry succeeds -> attempts_count = 2, status = accepted, CDR stored
        $retryResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/documents/{$docId}/retry")
            ->assertOk()
            ->assertJsonPath('document.status', 'accepted')
            ->assertJsonPath('document.attempts_count', 2);

        expect($retryResp->json('document.cdr_path'))->not->toBeNull();

        // 3. Download preserved XML and CDR
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->get("/app/{$company->slug}/billing/documents/{$docId}/xml")
            ->assertOk();

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->get("/app/{$company->slug}/billing/documents/{$docId}/cdr")
            ->assertOk();

        // 4. Query status endpoint
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/documents/{$docId}/query-status")
            ->assertOk()
            ->assertJsonPath('document.status', 'accepted');

        // Switch back to sunat_direct beta for Credit Note & Debit Note emission
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->putJson("/app/{$company->slug}/billing/settings", [
                'provider' => 'sunat_direct',
                'environment' => 'beta',
                'issuer_ruc' => $company->tax_id,
                'issuer_legal_name' => $company->legal_name,
            ])->assertOk();

        // 5. Issue Credit Note (07, FC01-00000001) with restock = true -> stock returns 7 -> 10
        $ncResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/documents/{$docId}/credit-note", [
                'reason_code' => '06',
                'reason_description' => 'Devolución total de mercadería',
                'restock' => true,
            ])->assertCreated()
            ->assertJsonPath('document.full_number', 'FC01-00000001')
            ->assertJsonPath('document.status', 'accepted');

        expect(Storage::disk('local')->get($ncResp->json('document.xml_path')))
            ->toContain('<CreditNote')
            ->toContain('<cac:BillingReference>');

        $manager->connect($company);
        expect((float) ProductStock::where('product_id', $product->id)->value('current_quantity'))->toBe(10.0)
            ->and(app(InventoryStockService::class)->verifyConsistency($product)['is_consistent'])->toBeTrue();
        $manager->disconnect();

        // 6. Issue Debit Note (08, FD01-00000001)
        $ndResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/documents/{$docId}/debit-note", [
                'reason_code' => '01',
                'reason_description' => 'Intereses por mora',
                'amount' => 50.00,
            ])->assertCreated()
            ->assertJsonPath('document.full_number', 'FD01-00000001');

        expect(Storage::disk('local')->get($ndResp->json('document.xml_path')))
            ->toContain('<DebitNote');

        // 7. Void Communication (Comunicación de Baja)
        $voidResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/documents/{$docId}/void", [
                'reason' => 'Error en datos del comprobante',
            ])->assertOk()
            ->assertJsonPath('document.status', 'voided');

        expect($voidResp->json('document.sunat_ticket'))->toStartWith('RA-');
    });

    test('enforces billing.invoices.cancel permission on Credit Notes and Void', function () use (&$cleanupCompanies) {
        $setup = createCorrectionsBillingCompany('perm-cancel', $cleanupCompanies, ['billing.invoices.view', 'billing.invoices.issue']);
        $company = $setup['company'];
        $user = $setup['user'];

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/documents/1/credit-note", [])
            ->assertStatus(403);

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/documents/1/void", [])
            ->assertStatus(403);
    });

    test('generates RC SummaryDocuments void for Boletas, enforces 7-day void deadline, blocks over-crediting NC, skips Service restock, and allows re-issuing voided sales order', function () use (&$cleanupCompanies) {
        Storage::fake('local');

        $setup = createCorrectionsBillingCompany('rc-rules', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'ZZ', 'name' => 'Servicio', 'is_active' => true]);
        $service = Product::create([
            'sku' => 'SRV-MANT',
            'name' => 'Mantenimiento Preventivo',
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Service,
            'is_active' => true,
        ]);
        $warehouse = Warehouse::create(['name' => 'Central', 'code' => 'ALM-01', 'is_default' => true, 'is_active' => true]);
        $rucCustomer = Customer::create(['document_type' => 'ruc', 'document_number' => '20601112223', 'name' => 'Servicios RUC S.A.C.']);
        $manager->disconnect();

        // 1. Sale of service -> issue Boleta (03) -> void via RC SummaryDocuments
        $sale = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales", [
                'warehouse_id' => $warehouse->id,
                'customer_id' => $rucCustomer->id,
                'payment_method' => 'cash',
                'items' => [
                    ['product_id' => $service->id, 'quantity' => 1, 'unit_price' => 100.00],
                ],
            ])->assertCreated();

        $boletaResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/orders/{$sale->json('order.id')}/issue", [
                'document_type' => '03',
            ])->assertCreated();

        $boletaId = $boletaResp->json('document.id');

        $voidResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/documents/{$boletaId}/void", [
                'reason' => 'Boleta no otorgada al cliente',
            ])->assertOk()
            ->assertJsonPath('document.status', 'voided');

        expect($voidResp->json('document.sunat_ticket'))->toStartWith('RC-');

        $summaryResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->get("/app/{$company->slug}/billing/documents/{$boletaId}/summary-xml")
            ->assertOk();
        expect($summaryResp->getContent())
            ->toContain('<SummaryDocuments')
            ->toContain('<cbc:ConditionCode>3</cbc:ConditionCode>');

        // 2. Can re-issue the same SalesOrder now as a Factura (01)
        $reissuedResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/orders/{$sale->json('order.id')}/issue", [
                'document_type' => '01',
            ])->assertCreated();

        $invoiceId = $reissuedResp->json('document.id');

        // 3. Partial Credit Note limit enforcement + Service restock exclusion
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/documents/{$invoiceId}/credit-note", [
                'reason_code' => '04',
                'reason_description' => 'Descuento parcial',
                'amount' => 50.00,
                'restock' => true,
            ])->assertCreated();

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/documents/{$invoiceId}/credit-note", [
                'reason_code' => '04',
                'reason_description' => 'Exceso no permitido',
                'amount' => 60.00,
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['amount']);

        $manager->connect($company);
        expect(ProductStock::where('product_id', $service->id)->count())->toBe(0);

        // 4. Backdate issued_at past 7 calendar days -> void blocked (422)
        ElectronicDocument::where('id', $invoiceId)->update(['issued_at' => now()->subDays(9)]);
        $manager->disconnect();

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/documents/{$invoiceId}/void", [
                'reason' => 'Fuera de plazo',
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['status']);
    });
});
