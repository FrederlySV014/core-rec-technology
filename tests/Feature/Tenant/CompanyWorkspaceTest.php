<?php

use App\Models\User;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\Permission;
use App\Modules\Catalog\Enums\ItemType;
use App\Modules\Catalog\Enums\TaxClassification;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\UnitOfMeasure;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Models\CompanyLocation;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Enums\UserStatus;
use App\Modules\Identity\Models\Membership;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\InventoryStockService;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Models\CompanyDatabaseConnection;
use App\Modules\Provisioning\Services\TenantProvisioningService;
use App\Modules\Sales\Enums\DocumentType;
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\Sales\Enums\SalesOrderStatus;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Sales\Services\SalesOrderService;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Str;

describe('Commercial Mission Control Workspace (Phase 19)', function () {
    $cleanupCompanies = [];

    beforeEach(function () {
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

    function setupWorkspaceTestEnvironment(string $suffix, array &$cleanupList, bool $provision = true): array
    {
        $unique = Str::lower(Str::random(6));
        $company = Company::create([
            'legal_name' => "Workspace Co {$suffix} {$unique} S.A.C.",
            'trade_name' => "Workspace {$suffix}",
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20'.rand(100000000, 999999999),
            'slug' => "ws-{$suffix}-{$unique}",
            'contact_email' => "ws.{$suffix}.{$unique}@example.com",
            'administrative_status' => CompanyStatus::Active,
            'technical_provisioning_status' => ProvisioningStatus::Pending,
        ]);

        $cleanupList[] = $company;

        $license = License::create([
            'company_id' => $company->id,
            'license_key' => 'LIC-WS-'.Str::upper(Str::random(10)),
            'plan_name' => 'Plan Empresarial Pro',
            'max_users' => 10,
            'starts_at' => now()->subDay(),
            'expires_at' => now()->addYear(),
            'grace_period_days' => 15,
            'administrative_status' => LicenseAdministrativeStatus::Active,
        ]);

        $inventoryModule = Module::firstOrCreate(['slug' => 'inventory'], ['name' => 'Inventario', 'is_core' => false]);
        $salesModule = Module::firstOrCreate(['slug' => 'sales'], ['name' => 'Ventas', 'is_core' => false]);
        $storefrontModule = Module::firstOrCreate(['slug' => 'storefront_api'], ['name' => 'API Tienda Web', 'is_core' => false]);
        $reportsModule = Module::firstOrCreate(['slug' => 'reports'], ['name' => 'Reportes', 'is_core' => false]);
        $license->modules()->sync([$inventoryModule->id, $salesModule->id, $storefrontModule->id, $reportsModule->id]);

        $role = CompanyRole::create([
            'company_id' => $company->id,
            'name' => 'Workspace Admin',
            'slug' => 'workspace_admin',
            'is_system' => false,
        ]);

        $perms = Permission::whereIn('slug', [
            'commercial.company.view',
            'inventory.products.view',
            'inventory.products.manage',
            'inventory.stock.view',
            'inventory.stock.adjust',
            'sales.orders.view',
            'sales.orders.create',
            'sales.customers.view',
            'sales.customers.manage',
            'storefront.api.manage',
            'reports.sales.view',
            'commercial.members.manage',
        ])->pluck('id');
        $role->permissions()->sync($perms);

        $user = User::factory()->create([
            'email' => 'admin.'.Str::random(8).'@example.com',
            'status' => UserStatus::Active,
            'two_factor_secret' => encrypt('secret_key_testing'),
            'two_factor_recovery_codes' => encrypt(json_encode(['code1', 'code2'])),
            'two_factor_confirmed_at' => now(),
        ]);

        $membership = Membership::create([
            'user_id' => $user->id,
            'company_id' => $company->id,
            'status' => MembershipStatus::Active,
            'is_owner' => true,
        ]);
        $membership->assignRole($role);

        $manager = app(TenantConnectionManager::class);

        if ($provision) {
            $provisioner = app(TenantProvisioningService::class);
            $provisioner->provision($company);
            $company->refresh();
            $manager->connect($company);
        }

        return [
            'company' => $company,
            'user' => $user,
            'role' => $role,
            'manager' => $manager,
        ];
    }

    it('renders the mission control workspace with live operational metrics when database is provisioned', function () use (&$cleanupCompanies) {
        $env = setupWorkspaceTestEnvironment('ready', $cleanupCompanies, true);
        $company = $env['company'];
        $user = $env['user'];

        // Populate business fixtures in tenant database
        $env['manager']->connect($company);
        $uom = UnitOfMeasure::create(['code' => 'UND', 'name' => 'Unidad', 'is_active' => true]);
        $warehouse = Warehouse::create(['name' => 'Almacén Principal', 'code' => 'ALM-1', 'is_default' => true, 'is_active' => true]);

        $prod1 = Product::create([
            'sku' => 'IMPRESORA-EPSON',
            'name' => 'Impresora Multifuncional Epson L3250',
            'item_type' => ItemType::Standard,
            'tax_classification' => TaxClassification::Taxable18,
            'price_includes_tax' => true,
            'cost_price' => 700.00,
            'unit_of_measure_id' => $uom->id,
            'is_active' => true,
        ]);

        $prod2 = Product::create([
            'sku' => 'PAPEL-BOND-A4',
            'name' => 'Papel Bond 75g Millar',
            'item_type' => ItemType::Standard,
            'tax_classification' => TaxClassification::Taxable18,
            'price_includes_tax' => true,
            'cost_price' => 25.00,
            'unit_of_measure_id' => $uom->id,
            'is_active' => true,
        ]);

        $inventoryService = app(InventoryStockService::class);
        // Prod 1: 10 units at cost 700 = S/ 7000 valuation
        $inventoryService->recordMovement($prod1, $warehouse, StockMovementType::Initial, 10.0, $user, 700.00);

        // Prod 2: Set minimum stock to 5 and add 2 units (trigger low stock alert!)
        $inventoryService->setThresholds($prod2, $warehouse, 5.0, 50.0);
        $inventoryService->recordMovement($prod2, $warehouse, StockMovementType::Initial, 2.0, $user, 25.00);

        // Customer
        $customer = Customer::create([
            'document_type' => DocumentType::Ruc,
            'document_number' => '20609988771',
            'name' => 'Servicios Gráficos Perú S.A.C.',
            'is_active' => true,
        ]);

        // Service product (intangible): should NEVER appear in out_of_stock_count or critical_stock_alerts
        Product::create([
            'sku' => 'SRV-SOPORTE',
            'name' => 'Servicio de Soporte Técnico',
            'item_type' => ItemType::Service,
            'tax_classification' => TaxClassification::Taxable18,
            'price_includes_tax' => true,
            'cost_price' => 0.00,
            'unit_of_measure_id' => $uom->id,
            'is_active' => true,
        ]);

        // Sales order: 1 printer at S/ 944.00
        $salesService = app(SalesOrderService::class);
        $salesService->createOrder(
            warehouse: $warehouse,
            itemsData: [['product_id' => $prod1->id, 'quantity' => 1.0, 'unit_price' => 944.00]],
            customer: $customer,
            paymentMethod: PaymentMethod::Transfer,
            actor: $user,
            notes: 'Venta inicial corporativa'
        );

        // Online confirmed order (storefront_api) SHOULD count in today_sales_total & recent_sales
        SalesOrder::create([
            'order_number' => 'WEB-000001',
            'customer_id' => $customer->id,
            'warehouse_id' => $warehouse->id,
            'currency_code' => 'PEN',
            'subtotal' => 84.75,
            'tax_amount' => 15.25,
            'total_amount' => 100.00,
            'payment_method' => PaymentMethod::Card,
            'status' => SalesOrderStatus::Confirmed,
            'source_channel' => 'storefront_api',
            'stock_deducted' => true,
            'user_id' => $user->id,
        ]);

        // Cancelled order should NEVER enter today_sales_total, total_orders_count, or recent_sales
        SalesOrder::create([
            'order_number' => 'V-CANCELLED',
            'customer_id' => $customer->id,
            'warehouse_id' => $warehouse->id,
            'currency_code' => 'PEN',
            'subtotal' => 423.73,
            'tax_amount' => 76.27,
            'total_amount' => 500.00,
            'payment_method' => PaymentMethod::Cash,
            'status' => SalesOrderStatus::Cancelled,
            'source_channel' => 'pos',
            'stock_deducted' => false,
            'user_id' => $user->id,
        ]);

        // Visit Workspace as authenticated user
        $response = $this->actingAs($user)
            ->withSession([
                'auth.2fa_passed' => true,
            ])
            ->get("/app/{$company->slug}");

        $response->assertOk();
        $response->assertInertia(fn ($page) => $page
            ->component('company/workspace')
            ->has('company')
            ->where('company.slug', $company->slug)
            ->where('company.currency.code', 'PEN')
            ->where('is_database_provisioned', true)
            ->where('database_connection_error', false)
            ->where('metrics.today_sales_total', fn ($val) => (float) $val === 1044.0)
            ->where('metrics.today_sales_count', 2)
            ->where('metrics.total_orders_count', 2)
            ->where('metrics.total_stock_units', fn ($val) => (float) $val === 11.0)
            ->where('metrics.inventory_valuation', fn ($val) => (float) $val === 6350.0)
            ->where('metrics.low_stock_count', 1)
            ->where('metrics.out_of_stock_count', 0)
            ->where('metrics.warehouses_count', 1)
            ->where('metrics.products_count', 3)
            ->where('metrics.customers_count', 1)
            ->where('capacity.active_users_count', 1)
            ->where('capacity.max_users', 10)
            ->where('capacity.active_locations_count', 0)
            ->where('capacity.max_branches', 1)
            ->where('primary_location', null)
            ->has('critical_stock_alerts', 1)
            ->where('critical_stock_alerts.0.sku', 'PAPEL-BOND-A4')
            ->has('recent_sales', 2)
            ->where('recent_sales.0.order_number', 'WEB-000001')
            ->where('recent_sales.0.source_channel', 'storefront_api')
            ->where('permissions.can_view_company', true)
            ->where('permissions.can_create_sale', true)
            ->where('permissions.can_adjust_stock', true)
            ->where('permissions.can_manage_storefront', true)
            ->where('permissions.can_view_reports', true)
        );
    });

    it('gracefully renders workspace when database is not yet provisioned without breaking', function () use (&$cleanupCompanies) {
        $env = setupWorkspaceTestEnvironment('unprov', $cleanupCompanies, false);
        $company = $env['company'];
        $user = $env['user'];

        $response = $this->actingAs($user)
            ->withSession([
                'auth.2fa_passed' => true,
                'company_2fa_verified_at' => now()->timestamp,
            ])
            ->get("/app/{$company->slug}");

        $response->assertOk();
        $response->assertInertia(fn ($page) => $page
            ->component('company/workspace')
            ->where('is_database_provisioned', false)
            ->where('database_connection_error', false)
            ->where('database_status', 'pending')
            ->where('metrics.today_sales_total', fn ($val) => (float) $val === 0.0)
            ->where('metrics.products_count', 0)
        );
    });

    it('surfaces explicit database connection error alert when provisioned tenant db is unreachable', function () use (&$cleanupCompanies) {
        $env = setupWorkspaceTestEnvironment('broken', $cleanupCompanies, false);
        $company = $env['company'];
        $user = $env['user'];

        CompanyLocation::create([
            'company_id' => $company->id,
            'name' => 'Sede Matriz Lima',
            'code' => 'MAT-01',
            'sunat_establishment_code' => '0000',
            'is_primary' => true,
            'is_active' => true,
            'address' => 'Av. Arequipa 1234',
        ]);

        $company->update(['technical_provisioning_status' => ProvisioningStatus::Ready]);
        CompanyDatabaseConnection::create([
            'company_id' => $company->id,
            'driver' => 'pgsql',
            'host' => '127.0.0.1',
            'port' => 5434,
            'database' => 'non_existent_tenant_db_xyz',
            'schema' => 'public',
            'app_username' => 'missing_user_xyz',
            'app_password' => 'missing_password_xyz',
            'migration_username' => 'missing_mig_xyz',
            'migration_password' => 'missing_mig_pw_xyz',
            'ssl_mode' => 'prefer',
            'is_external_host' => false,
        ]);

        $response = $this->actingAs($user)
            ->withSession([
                'auth.2fa_passed' => true,
                'company_2fa_verified_at' => now()->timestamp,
            ])
            ->get("/app/{$company->slug}");

        $response->assertOk();
        $response->assertInertia(fn ($page) => $page
            ->component('company/workspace')
            ->where('is_database_provisioned', true)
            ->where('database_connection_error', true)
            ->where('capacity.active_locations_count', 1)
            ->where('primary_location.name', 'Sede Matriz Lima')
        );
    });
});
