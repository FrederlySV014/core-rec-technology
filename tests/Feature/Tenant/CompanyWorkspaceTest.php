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
use App\Modules\Provisioning\Services\TenantProvisioningService;
use App\Modules\Sales\Enums\DocumentType;
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\Sales\Models\Customer;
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
        $license->modules()->sync([$inventoryModule->id, $salesModule->id]);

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

        // Visit Workspace as authenticated user
        $response = $this->actingAs($user)
            ->withSession([
                'auth.2fa_passed' => true,
                'company_2fa_verified_at' => now()->timestamp,
            ])
            ->get("/app/{$company->slug}");

        $response->assertOk();
        $response->assertInertia(fn ($page) => $page
            ->component('company/workspace')
            ->has('company')
            ->where('company.slug', $company->slug)
            ->where('is_database_provisioned', true)
            ->where('metrics.today_sales_total', fn ($val) => (float) $val === 944.0)
            ->where('metrics.today_sales_count', 1)
            ->where('metrics.warehouses_count', 1)
            ->where('metrics.products_count', 2)
            ->where('metrics.customers_count', 1)
            ->has('critical_stock_alerts')
            ->has('recent_sales', 1)
            ->where('recent_sales.0.order_number', 'V-000001')
            ->where('permissions.can_create_sale', true)
            ->where('permissions.can_adjust_stock', true)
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
            ->where('database_status', 'pending')
            ->where('metrics.today_sales_total', fn ($val) => (float) $val === 0.0)
            ->where('metrics.products_count', 0)
        );
    });
});
