<?php

use App\Models\User;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\RoleTemplate;
use App\Modules\Catalog\Enums\ItemType;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\UnitOfMeasure;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Enums\UserStatus;
use App\Modules\Identity\Models\Membership;
use App\Modules\Inventory\Models\ProductStock;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\InventoryStockService;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Exceptions\ProvisioningException;
use App\Modules\Provisioning\Services\DatabaseBackupService;
use App\Modules\Provisioning\Services\TenantProvisioningService;
use App\Modules\Sales\Models\Customer;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

describe('End-to-End Multi-Role Validation, Isolation, Integration Errors & Backup Integrity (Phase 26)', function () {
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

    function materializeCompanyWithAllRoles(string $suffix, array &$cleanupList): array
    {
        $unique = Str::lower(Str::random(6));
        $company = Company::create([
            'legal_name' => "QA MultiRole {$suffix} {$unique} S.A.C.",
            'trade_name' => "QA {$suffix}",
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20'.rand(100000000, 999999999),
            'slug' => "qa-{$suffix}-{$unique}",
            'contact_email' => "qa.{$suffix}.{$unique}@example.com",
            'administrative_status' => CompanyStatus::Active,
            'technical_provisioning_status' => ProvisioningStatus::Pending,
        ]);

        $cleanupList[] = $company;

        $license = License::create([
            'company_id' => $company->id,
            'license_key' => 'LIC-QA-'.Str::upper(Str::random(8)),
            'plan_name' => 'Plan Enterprise Full',
            'max_users' => 50,
            'starts_at' => now()->subDay(),
            'expires_at' => now()->addYear(),
            'grace_period_days' => 15,
            'administrative_status' => LicenseAdministrativeStatus::Active,
        ]);

        $license->modules()->sync(Module::pluck('id')->all());

        $roles = [];
        foreach (RoleTemplate::with('permissions')->get() as $tmpl) {
            $role = CompanyRole::create([
                'company_id' => $company->id,
                'name' => $tmpl->name,
                'slug' => $tmpl->slug,
                'is_system' => true,
            ]);
            $role->permissions()->sync($tmpl->permissions->pluck('id')->all());
            $roles[$tmpl->slug] = $role;
        }

        $provisioner = app(TenantProvisioningService::class);
        try {
            $provisioner->dropTenantDatabase($company);
        } catch (Throwable) {
        }
        $provisioner->provision($company);
        $company->refresh();

        $users = [];
        foreach (['company_owner', 'company_admin', 'warehouse_keeper', 'sales_cashier'] as $roleSlug) {
            $user = User::factory()->create([
                'status' => UserStatus::Active,
                'two_factor_secret' => encrypt('JBSWY3DPEHPK3PXP'),
                'two_factor_confirmed_at' => now(),
            ]);
            $membership = Membership::create([
                'company_id' => $company->id,
                'user_id' => $user->id,
                'status' => MembershipStatus::Active,
                'is_owner' => $roleSlug === 'company_owner',
            ]);
            $membership->assignRole($roles[$roleSlug]);
            $users[$roleSlug] = $user;
        }

        return ['company' => $company, 'users' => $users];
    }

    test('validates multi-role permission matrix, cross-company isolation, end-to-end commercial flow and integration error recovery', function () use (&$cleanupCompanies) {
        Storage::fake('local');
        Http::fake([
            'https://pse.qa.test/emit' => Http::sequence()
                ->push(['code' => '503', 'message' => 'Timeout PSE'], 503)
                ->push(['accepted' => true, 'code' => '0', 'description' => 'Aceptado tras reintento'], 200),
        ]);

        $setupA = materializeCompanyWithAllRoles('alpha', $cleanupCompanies);
        $setupB = materializeCompanyWithAllRoles('beta', $cleanupCompanies);

        $companyA = $setupA['company'];
        $companyB = $setupB['company'];
        $ownerA = $setupA['users']['company_owner'];
        $adminA = $setupA['users']['company_admin'];
        $keeperA = $setupA['users']['warehouse_keeper'];
        $cashierA = $setupA['users']['sales_cashier'];

        // 1. Cross-company isolation: Owner of Company A gets 404 on Company B
        $this->actingAs($ownerA)
            ->withSession(['auth.2fa_passed' => true])
            ->getJson("/app/{$companyB->slug}/inventory")
            ->assertStatus(404);

        // 2. Role matrix enforcement on Company A
        // Warehouse keeper can manage warehouses but gets 403 on sales & storefront API keys
        $whResp = $this->actingAs($keeperA)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$companyA->slug}/inventory/warehouses", [
                'name' => 'Almacén QA Alpha',
                'code' => 'ALM-QA',
            ])->assertCreated();
        $warehouseId = $whResp->json('warehouse.id');

        $this->actingAs($keeperA)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$companyA->slug}/sales", [])
            ->assertStatus(403);

        $this->actingAs($keeperA)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$companyA->slug}/integrations/storefront/keys", ['name' => 'No permitido'])
            ->assertStatus(403);

        // Sales cashier gets 403 on purchases, inventory adjustments, and billing void
        $this->actingAs($cashierA)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$companyA->slug}/purchases/orders", [])
            ->assertStatus(403);

        $this->actingAs($cashierA)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$companyA->slug}/inventory/adjust", [])
            ->assertStatus(403);

        $this->actingAs($cashierA)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$companyA->slug}/billing/documents/1/void", ['reason' => 'No autorizado'])
            ->assertStatus(403);

        // 3. Seed catalog product in Company A
        $manager = app(TenantConnectionManager::class);
        $manager->connect($companyA);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'QA-SRV-01',
            'name' => 'Servidor Rack QA',
            'cost_price' => 1000.00,
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $rucCustomer = Customer::create(['document_type' => 'ruc', 'document_number' => '20601112223', 'name' => 'Cliente QA S.A.C.']);
        $manager->disconnect();

        // 4. Admin creates supplier, PO (10 units), approves, and receives 6 units -> stock = 6
        $sup = $this->actingAs($adminA)->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$companyA->slug}/purchases/suppliers", ['document_type' => 'ruc', 'name' => 'Mayorista QA S.A.C.'])
            ->assertCreated();

        $po = $this->actingAs($adminA)->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$companyA->slug}/purchases/orders", [
                'supplier_id' => $sup->json('supplier.id'),
                'warehouse_id' => $warehouseId,
                'items' => [['product_id' => $product->id, 'quantity' => 10, 'unit_cost' => 1000.00]],
            ])->assertCreated();

        $poId = $po->json('order.id');
        $poItemId = $po->json('order.items.0.id');

        $this->actingAs($adminA)->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$companyA->slug}/purchases/orders/{$poId}/approve")
            ->assertOk();

        $this->actingAs($adminA)->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$companyA->slug}/purchases/orders/{$poId}/receipts", [
                'items' => [['purchase_order_item_id' => $poItemId, 'received_quantity' => 6]],
            ])->assertCreated()
            ->assertJsonPath('order_status', 'partially_received');

        // 5. Cashier sells 2 units -> stock = 4
        $sale = $this->actingAs($cashierA)->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$companyA->slug}/sales", [
                'warehouse_id' => $warehouseId,
                'customer_id' => $rucCustomer->id,
                'payment_method' => 'transfer',
                'items' => [['product_id' => $product->id, 'quantity' => 2, 'unit_price' => 1500.00]],
            ])->assertCreated();

        // 6. Owner configures PSE/OSE; first Factura emission fails (503 -> rejected), retry succeeds
        $this->actingAs($ownerA)->withSession(['auth.2fa_passed' => true])
            ->putJson("/app/{$companyA->slug}/billing/settings", [
                'provider' => 'pse_ose_rest',
                'environment' => 'beta',
                'issuer_ruc' => $companyA->tax_id,
                'issuer_legal_name' => $companyA->legal_name,
                'pse_endpoint_url' => 'https://pse.qa.test/emit',
                'pse_api_token' => 'qa-token',
            ])->assertOk();

        $docResp = $this->actingAs($cashierA)->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$companyA->slug}/billing/orders/{$sale->json('order.id')}/issue", [
                'document_type' => '01',
            ])->assertCreated()
            ->assertJsonPath('document.status', 'rejected');

        $this->actingAs($adminA)->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$companyA->slug}/billing/documents/{$docResp->json('document.id')}/retry")
            ->assertOk()
            ->assertJsonPath('document.status', 'accepted')
            ->assertJsonPath('document.attempts_count', 2);

        // 7. Workspace & Reports integration check + non-analyst role rejection on Reports
        $this->actingAs($ownerA)
            ->withSession(['auth.2fa_passed' => true])
            ->get("/app/{$companyA->slug}")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('company/workspace')
                ->where('metrics.today_sales_count', 1)
                ->where('metrics.total_stock_units', fn ($val) => (float) $val === 4.0)
                ->where('permissions.can_view_reports', true)
            );

        $this->actingAs($ownerA)
            ->withSession(['auth.2fa_passed' => true])
            ->get("/app/{$companyA->slug}/reports")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('company/reports/index')
                ->where('sales_report.summary.orders_count', 1)
                ->where('inventory_report.summary.total_units', fn ($val) => (float) $val === 4.0)
                ->where('sunat_report.summary.accepted_count', 1)
            );

        $this->actingAs($cashierA)
            ->withSession(['auth.2fa_passed' => true])
            ->get("/app/{$companyA->slug}/reports")
            ->assertForbidden();

        $this->actingAs($keeperA)
            ->withSession(['auth.2fa_passed' => true])
            ->get("/app/{$companyA->slug}/reports")
            ->assertForbidden();

        // 8. Final Kardex consistency check
        $manager->connect($companyA);
        expect((float) ProductStock::where('product_id', $product->id)->value('current_quantity'))->toBe(4.0)
            ->and(app(InventoryStockService::class)->verifyConsistency()['is_consistent'])->toBeTrue();
        $manager->disconnect();
    });

    test('validates backup SHA-256 integrity detection and blocks cross-tenant backup restoration', function () use (&$cleanupCompanies) {
        $setupA = materializeCompanyWithAllRoles('bkp-a', $cleanupCompanies);
        $setupB = materializeCompanyWithAllRoles('bkp-b', $cleanupCompanies);

        $companyA = $setupA['company'];
        $companyB = $setupB['company'];

        $backupService = app(DatabaseBackupService::class);
        $tmpDir = storage_path('app/backups/test_tmp_'.Str::random(6));
        File::ensureDirectoryExists($tmpDir);

        $fakeDumpPath = $tmpDir.DIRECTORY_SEPARATOR.'tenant_a.sql';
        File::put($fakeDumpPath, '-- simulated tenant SQL backup');

        $manifestInfo = $backupService->writeManifest($fakeDumpPath, [
            'scope' => 'tenant',
            'company_id' => $companyA->id,
            'database' => $companyA->databaseConnection->database,
            'created_at' => now()->toIso8601String(),
        ]);

        // 1. Valid backup passes SHA-256 verification
        $verifyOk = $backupService->verifyBackupIntegrity($fakeDumpPath);
        expect($verifyOk['valid'])->toBeTrue()
            ->and($verifyOk['sha256'])->toBe($manifestInfo['sha256']);

        // 2. Attempting to restore Company A's backup into Company B is strictly blocked
        expect(fn () => $backupService->restoreTenant($companyB, $fakeDumpPath))
            ->toThrow(ProvisioningException::class, 'Violación de aislamiento');

        // 3. Tampering with backup file breaks SHA-256 integrity check
        File::append($fakeDumpPath, "\n-- tampered");
        expect($backupService->verifyBackupIntegrity($fakeDumpPath)['valid'])->toBeFalse();

        File::deleteDirectory($tmpDir);
    });
});
