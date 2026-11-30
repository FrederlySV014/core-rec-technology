<?php

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\Permission;
use App\Modules\Catalog\Enums\ItemType;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\UnitOfMeasure;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Enums\UserStatus;
use App\Modules\Identity\Models\Membership;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\ProductStock;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Services\TenantProvisioningService;
use App\Modules\Purchases\Enums\PurchaseOrderStatus;
use App\Modules\Purchases\Models\PurchaseOrder;
use App\Modules\Purchases\Models\Supplier;
use App\Modules\Sales\Enums\DocumentType;
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\Sales\Enums\SalesNoteStatus;
use App\Modules\Sales\Enums\SalesOrderStatus;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesNote;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Sales\Models\SalesOrderItem;
use App\Modules\SunatBilling\Enums\BillingEnvironment;
use App\Modules\SunatBilling\Enums\BillingProvider;
use App\Modules\SunatBilling\Enums\ElectronicDocumentStatus;
use App\Modules\SunatBilling\Enums\ElectronicDocumentType;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;

describe('Reports & Analytics Module (Phase 26)', function () {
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

    function createReportsTestCompany(
        string $suffix,
        array &$cleanupList,
        array $moduleSlugs = ['inventory', 'purchases', 'sales', 'sunat_billing', 'storefront_api', 'reports']
    ): array {
        $modules = Module::whereIn('slug', $moduleSlugs)->pluck('id')->all();
        $unique = Str::lower(Str::random(6));

        $company = Company::create([
            'legal_name' => "Reports Co {$suffix} {$unique} S.A.C.",
            'trade_name' => "Reports {$suffix}",
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20'.rand(100000000, 999999999),
            'slug' => "rep-{$suffix}-{$unique}",
            'contact_email' => "rep.{$suffix}.{$unique}@example.com",
            'administrative_status' => CompanyStatus::Active,
            'technical_provisioning_status' => ProvisioningStatus::Pending,
        ]);

        $cleanupList[] = $company;

        $license = License::create([
            'company_id' => $company->id,
            'license_key' => 'LIC-REP-'.Str::upper(Str::random(8)),
            'plan_name' => 'Plan Analítico',
            'max_users' => 25,
            'starts_at' => now()->subDays(5),
            'expires_at' => now()->addYear(),
            'grace_period_days' => 15,
            'administrative_status' => LicenseAdministrativeStatus::Active,
        ]);

        $license->modules()->sync($modules);

        $role = CompanyRole::create([
            'company_id' => $company->id,
            'name' => 'Propietario',
            'slug' => 'company_owner',
            'is_system' => true,
        ]);

        $allPerms = Permission::where('scope', PermissionScope::Company)->pluck('id')->all();
        $role->permissions()->sync($allPerms);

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
            'is_owner' => true,
        ]);
        $membership->assignRole($role);

        return ['company' => $company, 'user' => $user, 'license' => $license, 'role' => $role];
    }

    test('computes accurate multi-domain analytics, filters by channel/warehouse, and streams BOM UTF-8 CSV exports safely', function () use (&$cleanupCompanies) {
        $setup = createReportsTestCompany('full', $cleanupCompanies);
        /** @var Company $company */
        $company = $setup['company'];
        /** @var User $user */
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);

        $warehouseMain = Warehouse::create(['name' => 'Almacén Central', 'code' => 'ALM-01', 'is_default' => true, 'is_active' => true]);
        $warehouseBranch = Warehouse::create(['name' => 'Sucursal Norte', 'code' => 'ALM-02', 'is_default' => false, 'is_active' => true]);

        $category = Category::create(['name' => 'Electrónica', 'slug' => 'electronica', 'is_active' => true]);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);

        $fastProduct = Product::create([
            'sku' => 'LAP-001',
            'name' => 'Laptop Pro',
            'cost_price' => 50.00,
            'category_id' => $category->id,
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);

        $slowProduct = Product::create([
            'sku' => 'CAM-999',
            'name' => 'Cámara Lenta',
            'cost_price' => 25.00,
            'category_id' => $category->id,
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);

        // Stock: 10 * 50 + 4 * 25 = 600 valuation
        ProductStock::create([
            'product_id' => $fastProduct->id,
            'warehouse_id' => $warehouseMain->id,
            'current_quantity' => 10,
            'min_quantity' => 5,
        ]);
        ProductStock::create([
            'product_id' => $slowProduct->id,
            'warehouse_id' => $warehouseBranch->id,
            'current_quantity' => 4,
            'min_quantity' => 5, // triggers low stock
        ]);

        StockMovement::create([
            'product_id' => $fastProduct->id,
            'warehouse_id' => $warehouseMain->id,
            'type' => StockMovementType::Purchase,
            'quantity' => 13,
            'previous_quantity' => 0,
            'new_quantity' => 13,
            'unit_cost' => 50.00,
        ]);
        StockMovement::create([
            'product_id' => $fastProduct->id,
            'warehouse_id' => $warehouseMain->id,
            'type' => StockMovementType::Sale,
            'quantity' => 3,
            'previous_quantity' => 13,
            'new_quantity' => 10,
            'unit_cost' => 50.00,
        ]);

        // Formula injection edge case on customer name for CSV test
        $customer = Customer::create([
            'document_type' => DocumentType::Ruc,
            'document_number' => '20601234567',
            'name' => '=SUM(1+1) Cliente Peligroso S.A.C.',
            'is_active' => true,
        ]);

        // Order 1: POS Main Warehouse -> 2 units * 100 net = 200 subtotal, 36 tax, 236 total (Cost: 2 * 50 = 100)
        $orderPos = SalesOrder::create([
            'order_number' => 'VTA-2026-0001',
            'customer_id' => $customer->id,
            'warehouse_id' => $warehouseMain->id,
            'currency_code' => 'PEN',
            'subtotal' => 200.00,
            'tax_amount' => 36.00,
            'total_amount' => 236.00,
            'payment_method' => PaymentMethod::Cash,
            'status' => SalesOrderStatus::Completed,
            'source_channel' => 'pos',
        ]);
        SalesOrderItem::create([
            'sales_order_id' => $orderPos->id,
            'product_id' => $fastProduct->id,
            'unit_of_measure_id' => $unit->id,
            'product_sku' => $fastProduct->sku,
            'product_name' => $fastProduct->name,
            'quantity' => 2,
            'unit_price' => 118.00,
            'subtotal' => 200.00,
            'tax_amount' => 36.00,
            'total_amount' => 236.00,
        ]);

        // Order 2: Storefront API Branch Warehouse -> 1 unit * 100 net = 100 subtotal, 18 tax, 118 total (Cost: 1 * 50 = 50)
        $orderWeb = SalesOrder::create([
            'order_number' => 'VTA-2026-0002',
            'customer_id' => $customer->id,
            'warehouse_id' => $warehouseBranch->id,
            'currency_code' => 'PEN',
            'subtotal' => 100.00,
            'tax_amount' => 18.00,
            'total_amount' => 118.00,
            'payment_method' => PaymentMethod::Card,
            'status' => SalesOrderStatus::Completed,
            'source_channel' => 'storefront_api',
        ]);
        SalesOrderItem::create([
            'sales_order_id' => $orderWeb->id,
            'product_id' => $fastProduct->id,
            'unit_of_measure_id' => $unit->id,
            'product_sku' => $fastProduct->sku,
            'product_name' => $fastProduct->name,
            'quantity' => 1,
            'unit_price' => 118.00,
            'subtotal' => 100.00,
            'tax_amount' => 18.00,
            'total_amount' => 118.00,
        ]);

        // Cancelled order should NOT enter gross_sales, only cancelled_count/total
        SalesOrder::create([
            'order_number' => 'VTA-2026-0003',
            'warehouse_id' => $warehouseMain->id,
            'currency_code' => 'PEN',
            'subtotal' => 500.00,
            'tax_amount' => 90.00,
            'total_amount' => 590.00,
            'payment_method' => PaymentMethod::Transfer,
            'status' => SalesOrderStatus::Cancelled,
            'source_channel' => 'pos',
        ]);

        // Pending sales note
        SalesNote::create([
            'note_number' => 'NV01-00001',
            'warehouse_id' => $warehouseMain->id,
            'currency_code' => 'PEN',
            'subtotal' => 50.00,
            'tax_amount' => 0.00,
            'total_amount' => 50.00,
            'payment_method' => PaymentMethod::Cash,
            'status' => SalesNoteStatus::Issued,
        ]);

        // Purchases: 1 received order (100 + 18 = 118) + 1 cancelled order
        $supplier = Supplier::create([
            'document_type' => DocumentType::Ruc,
            'document_number' => '20555555551',
            'name' => 'Mayorista Tech S.A.C.',
            'is_active' => true,
        ]);
        PurchaseOrder::create([
            'order_number' => 'OC-2026-0001',
            'supplier_id' => $supplier->id,
            'warehouse_id' => $warehouseMain->id,
            'currency_code' => 'PEN',
            'subtotal' => 100.00,
            'tax_amount' => 18.00,
            'total_amount' => 118.00,
            'status' => PurchaseOrderStatus::Received,
        ]);
        PurchaseOrder::create([
            'order_number' => 'OC-2026-0002',
            'supplier_id' => $supplier->id,
            'warehouse_id' => $warehouseMain->id,
            'currency_code' => 'PEN',
            'subtotal' => 200.00,
            'tax_amount' => 36.00,
            'total_amount' => 236.00,
            'status' => PurchaseOrderStatus::Cancelled,
        ]);

        // SUNAT Electronic Documents: Factura 01 (236) - NC 07 (118) = Net 118 (base 100, IGV 18); Voided 03 excluded
        $invoice = ElectronicDocument::create([
            'document_type' => ElectronicDocumentType::Invoice,
            'series' => 'F001',
            'correlative' => 1,
            'full_number' => 'F001-00000001',
            'sales_order_id' => $orderPos->id,
            'customer_document_type' => 'ruc',
            'customer_document_number' => '20601234567',
            'customer_name' => 'Cliente Formal S.A.C.',
            'currency_code' => 'PEN',
            'subtotal' => 200.00,
            'tax_amount' => 36.00,
            'total_amount' => 236.00,
            'provider' => BillingProvider::SunatDirect,
            'environment' => BillingEnvironment::Beta,
            'status' => ElectronicDocumentStatus::Accepted,
            'issued_at' => now(),
        ]);
        ElectronicDocument::create([
            'document_type' => ElectronicDocumentType::CreditNote,
            'series' => 'FC01',
            'correlative' => 1,
            'full_number' => 'FC01-00000001',
            'related_document_id' => $invoice->id,
            'customer_document_type' => 'ruc',
            'customer_document_number' => '20601234567',
            'customer_name' => 'Cliente Formal S.A.C.',
            'currency_code' => 'PEN',
            'subtotal' => 100.00,
            'tax_amount' => 18.00,
            'total_amount' => 118.00,
            'provider' => BillingProvider::SunatDirect,
            'environment' => BillingEnvironment::Beta,
            'status' => ElectronicDocumentStatus::Accepted,
            'issued_at' => now(),
        ]);
        ElectronicDocument::create([
            'document_type' => ElectronicDocumentType::Receipt,
            'series' => 'B001',
            'correlative' => 1,
            'full_number' => 'B001-00000001',
            'customer_document_type' => 'dni',
            'customer_document_number' => '70000001',
            'customer_name' => 'Boleta De Baja',
            'currency_code' => 'PEN',
            'subtotal' => 50.00,
            'tax_amount' => 9.00,
            'total_amount' => 59.00,
            'provider' => BillingProvider::SunatDirect,
            'environment' => BillingEnvironment::Beta,
            'status' => ElectronicDocumentStatus::Voided,
            'issued_at' => now(),
        ]);

        $manager->disconnect();

        $dateFrom = now()->subDays(5)->toDateString();
        $dateTo = now()->toDateString();

        // 1. Assert full aggregated Inertia payload
        $this->actingAs($user)
            ->withSession(['auth.2fa_passed' => true])
            ->get("/app/{$company->slug}/reports?date_from={$dateFrom}&date_to={$dateTo}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('company/reports/index')
                ->where('sales_report.summary.orders_count', 2)
                ->where('sales_report.summary.gross_sales', 354)
                ->where('sales_report.summary.net_subtotal', 300)
                ->where('sales_report.summary.tax_collected', 54)
                ->where('sales_report.summary.cancelled_count', 1)
                ->where('sales_report.summary.sales_notes_count', 1)
                ->where('profitability_report.summary.net_revenue', 300)
                ->where('profitability_report.summary.estimated_cost', 150)
                ->where('profitability_report.summary.gross_profit', 150)
                ->where('profitability_report.summary.margin_percent', 50)
                ->where('inventory_report.summary.total_skus', 2)
                ->where('inventory_report.summary.total_units', 14)
                ->where('inventory_report.summary.total_valuation', 600)
                ->where('inventory_report.summary.low_stock_skus', 1)
                ->where('inventory_report.summary.movements_in_period', 2)
                ->where('purchases_report.summary.orders_count', 1)
                ->where('purchases_report.summary.total_spent', 118)
                ->where('purchases_report.summary.net_cashflow_vs_sales', 236)
                ->where('sunat_report.summary.documents_count', 3)
                ->where('sunat_report.summary.net_taxable_base', 100)
                ->where('sunat_report.summary.net_igv_payable', 18)
                ->where('sunat_report.summary.net_total_billed', 118)
                ->where('sunat_report.summary.voided_count', 1)
            );

        // 2. Assert filtering by channel=storefront_api & branch warehouse
        $this->actingAs($user)
            ->withSession(['auth.2fa_passed' => true])
            ->get("/app/{$company->slug}/reports?date_from={$dateFrom}&date_to={$dateTo}&channel=storefront_api&warehouse_id={$warehouseBranch->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('sales_report.summary.orders_count', 1)
                ->where('sales_report.summary.gross_sales', 118)
                ->where('sales_report.summary.sales_notes_count', 0)
                ->where('inventory_report.summary.total_valuation', 100)
            );

        // 3. Assert all 6 CSV exports succeed with UTF-8 BOM and formula-injection protection
        $datasets = [
            'sales' => 'VTA-2026-0001',
            'profitability' => 'LAP-001',
            'inventory_valuation' => 'CAM-999',
            'stock_movements' => 'Entrada por Compra',
            'purchases' => 'OC-2026-0001',
            'sunat_ledger' => 'FC01-00000001',
        ];

        foreach ($datasets as $dataset => $expectedSnippet) {
            $resp = $this->actingAs($user)
                ->withSession(['auth.2fa_passed' => true])
                ->get("/app/{$company->slug}/reports/export/{$dataset}?date_from={$dateFrom}&date_to={$dateTo}");

            $resp->assertOk();
            expect((string) $resp->headers->get('Content-Type'))->toContain('text/csv');

            $csvBody = $resp->streamedContent();
            expect(str_starts_with($csvBody, "\xEF\xBB\xBF"))->toBeTrue();
            expect($csvBody)->toContain($expectedSnippet);

            if ($dataset === 'sales') {
                expect($csvBody)->toContain("'=SUM(1+1) Cliente Peligroso S.A.C.");
            }
        }
    });

    test('enforces granular report permissions, module licensing, 404 on invalid dataset, and read-only access in GracePeriod', function () use (&$cleanupCompanies) {
        $setup = createReportsTestCompany('perms', $cleanupCompanies);
        /** @var Company $company */
        $company = $setup['company'];
        /** @var License $license */
        $license = $setup['license'];

        // Create non-owner inventory analyst with ONLY reports.inventory.view
        $invRole = CompanyRole::create([
            'company_id' => $company->id,
            'name' => 'Analista Inventario',
            'slug' => 'inventory_analyst',
            'is_system' => false,
        ]);
        $invPerm = Permission::where('slug', 'reports.inventory.view')->firstOrFail();
        $invRole->permissions()->sync([$invPerm->id]);

        $invUser = User::factory()->create(['status' => UserStatus::Active]);
        $invMembership = Membership::create([
            'company_id' => $company->id,
            'user_id' => $invUser->id,
            'status' => MembershipStatus::Active,
            'is_owner' => false,
        ]);
        $invMembership->assignRole($invRole);

        // Inventory analyst can view /reports -> receives inventory_report only, sales_report is null
        $this->actingAs($invUser)
            ->get("/app/{$company->slug}/reports")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.tab', 'inventory')
                ->where('sales_report', null)
                ->where('sunat_report', null)
                ->where('inventory_report.summary.total_skus', 0)
            );

        // Inventory analyst can export inventory_valuation, blocked from sales & sunat_ledger
        $this->actingAs($invUser)
            ->get("/app/{$company->slug}/reports/export/inventory_valuation")
            ->assertOk();
        $this->actingAs($invUser)
            ->get("/app/{$company->slug}/reports/export/sales")
            ->assertForbidden();
        $this->actingAs($invUser)
            ->get("/app/{$company->slug}/reports/export/sunat_ledger")
            ->assertForbidden();

        // Create sales analyst with ONLY reports.sales.view
        $salesRole = CompanyRole::create([
            'company_id' => $company->id,
            'name' => 'Analista Ventas',
            'slug' => 'sales_analyst',
            'is_system' => false,
        ]);
        $salesPerm = Permission::where('slug', 'reports.sales.view')->firstOrFail();
        $salesRole->permissions()->sync([$salesPerm->id]);

        $salesUser = User::factory()->create(['status' => UserStatus::Active]);
        $salesMembership = Membership::create([
            'company_id' => $company->id,
            'user_id' => $salesUser->id,
            'status' => MembershipStatus::Active,
            'is_owner' => false,
        ]);
        $salesMembership->assignRole($salesRole);

        $this->actingAs($salesUser)
            ->get("/app/{$company->slug}/reports/export/inventory_valuation")
            ->assertForbidden();
        $this->actingAs($salesUser)
            ->get("/app/{$company->slug}/reports/export/stock_movements")
            ->assertForbidden();
        $this->actingAs($salesUser)
            ->get("/app/{$company->slug}/reports/export/invalid_dataset")
            ->assertNotFound();

        // Read-only GracePeriod allows reading & exporting reports
        $license->update([
            'starts_at' => now()->subDays(10),
            'expires_at' => now()->subDays(2),
            'grace_period_days' => 15,
        ]);

        $this->actingAs($salesUser)
            ->get("/app/{$company->slug}/reports")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('is_read_only', true));

        $this->actingAs($salesUser)
            ->get("/app/{$company->slug}/reports/export/sales")
            ->assertOk();

        // Removing the reports module from the license blocks access (403)
        $nonReportModules = Module::whereIn('slug', ['inventory', 'sales'])->pluck('id')->all();
        $license->modules()->sync($nonReportModules);

        $this->actingAs($salesUser)
            ->get("/app/{$company->slug}/reports")
            ->assertForbidden();
    });
});
