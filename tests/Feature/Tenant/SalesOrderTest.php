<?php

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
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
use App\Modules\Inventory\Models\ProductStock;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\InventoryStockService;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Services\TenantProvisioningService;
use App\Modules\Sales\Enums\DocumentType;
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\Sales\Enums\SalesNoteStatus;
use App\Modules\Sales\Enums\SalesOrderStatus;
use App\Modules\Sales\Enums\SalesQuoteStatus;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesNote;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Sales\Models\SalesQuote;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Str;

describe('Commercial Customers and Counter Sales Orders POS (Phase 18)', function () {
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

    function setupSalesModuleAndPermissions(): array
    {
        $salesModule = Module::firstOrCreate(
            ['slug' => 'sales'],
            ['name' => 'Ventas y Clientes', 'is_core' => false, 'status' => 'active']
        );

        $inventoryModule = Module::firstOrCreate(
            ['slug' => 'inventory'],
            ['name' => 'Inventario', 'is_core' => false, 'status' => 'active']
        );

        $salesOrdersView = Permission::firstOrCreate(
            ['slug' => 'sales.orders.view'],
            ['scope' => PermissionScope::Company, 'module_id' => $salesModule->id, 'name' => 'Ver Ventas']
        );

        $salesOrdersCreate = Permission::firstOrCreate(
            ['slug' => 'sales.orders.create'],
            ['scope' => PermissionScope::Company, 'module_id' => $salesModule->id, 'name' => 'Crear Ventas']
        );

        $customersView = Permission::firstOrCreate(
            ['slug' => 'sales.customers.view'],
            ['scope' => PermissionScope::Company, 'module_id' => $salesModule->id, 'name' => 'Ver Clientes']
        );

        $customersManage = Permission::firstOrCreate(
            ['slug' => 'sales.customers.manage'],
            ['scope' => PermissionScope::Company, 'module_id' => $salesModule->id, 'name' => 'Gestionar Clientes']
        );

        $stockView = Permission::firstOrCreate(
            ['slug' => 'inventory.stock.view'],
            ['scope' => PermissionScope::Company, 'module_id' => $inventoryModule->id, 'name' => 'Ver Stock']
        );

        return [
            'sales_module' => $salesModule,
            'inventory_module' => $inventoryModule,
            'orders_view' => $salesOrdersView,
            'orders_create' => $salesOrdersCreate,
            'customers_view' => $customersView,
            'customers_manage' => $customersManage,
            'stock_view' => $stockView,
        ];
    }

    function createSalesTestCompany(string $suffix, array &$cleanupList, array $rolePermissions = []): array
    {
        $perms = setupSalesModuleAndPermissions();

        $unique = Str::lower(Str::random(6));
        $company = Company::create([
            'legal_name' => "Sales Co {$suffix} {$unique} S.A.C.",
            'trade_name' => "Sales {$suffix}",
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20'.rand(100000000, 999999999),
            'slug' => "sales-{$suffix}-{$unique}",
            'contact_email' => "sales.{$suffix}.{$unique}@example.com",
            'administrative_status' => CompanyStatus::Active,
            'technical_provisioning_status' => ProvisioningStatus::Pending,
        ]);

        $cleanupList[] = $company;

        $license = License::create([
            'company_id' => $company->id,
            'license_key' => 'LIC-SALES-'.Str::upper(Str::random(10)),
            'plan_name' => 'Plan Empresarial Pro',
            'max_users' => 15,
            'starts_at' => now()->subDay(),
            'expires_at' => now()->addYear(),
            'grace_period_days' => 15,
            'administrative_status' => LicenseAdministrativeStatus::Active,
        ]);

        $license->modules()->sync([$perms['sales_module']->id, $perms['inventory_module']->id]);

        $role = CompanyRole::create([
            'company_id' => $company->id,
            'name' => 'Custom Sales Role',
            'slug' => 'custom_sales_role',
            'is_system' => false,
        ]);

        $permissionIds = [];
        foreach ($rolePermissions as $permKey) {
            if (isset($perms[$permKey])) {
                $permissionIds[] = $perms[$permKey]->id;
            }
        }
        $role->permissions()->sync($permissionIds);

        $provisioner = app(TenantProvisioningService::class);
        $provisioner->provision($company);
        $company->refresh();

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);

        return [
            'company' => $company,
            'role' => $role,
            'manager' => $manager,
            'permissions' => $perms,
        ];
    }

    function createSalesUser(Company $company, CompanyRole $role): User
    {
        $user = User::factory()->create([
            'email' => 'sales.'.Str::random(8).'@example.com',
            'status' => UserStatus::Active,
        ]);

        $membership = Membership::create([
            'user_id' => $user->id,
            'company_id' => $company->id,
            'status' => MembershipStatus::Active,
            'is_owner' => false,
        ]);

        $membership->assignRole($role);

        return $user;
    }

    it('can manage commercial customers lifecycle (store, update, status toggle and delete protection)', function () use (&$cleanupCompanies) {
        $env = createSalesTestCompany('cust', $cleanupCompanies, [
            'customers_view',
            'customers_manage',
        ]);
        $company = $env['company'];
        $user = createSalesUser($company, $env['role']);

        // 1. Create Customer
        $storeResponse = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/customers", [
                'document_type' => 'ruc',
                'document_number' => '20556677881',
                'name' => 'Distribuidora del Norte S.A.C.',
                'trade_name' => 'Disnorte',
                'phone' => '987112233',
                'email' => 'ventas@disnorte.pe',
                'address' => 'Av. Los Héroes 456, Trujillo',
                'is_active' => true,
            ]);

        $storeResponse->assertCreated();
        $storeResponse->assertJsonPath('status', 'ok');

        $env['manager']->connect($company);
        $customer = Customer::where('document_number', '20556677881')->firstOrFail();
        expect($customer->name)->toBe('Distribuidora del Norte S.A.C.')
            ->and($customer->document_type)->toBe(DocumentType::Ruc)
            ->and($customer->is_active)->toBeTrue();

        // 2. Update Customer
        $updateResponse = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->putJson("/app/{$company->slug}/customers/{$customer->id}", [
                'document_type' => 'ruc',
                'document_number' => '20556677881',
                'name' => 'Distribuidora del Norte & Cía S.A.C.',
                'trade_name' => 'Disnorte Premium',
                'phone' => '987999888',
                'email' => 'contacto@disnorte.pe',
                'address' => 'Av. Larco 789, Trujillo',
                'is_active' => true,
            ]);

        $updateResponse->assertOk();
        $env['manager']->connect($company);
        expect($customer->fresh()->name)->toBe('Distribuidora del Norte & Cía S.A.C.');

        // 3. Status Toggle
        $statusResponse = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->patchJson("/app/{$company->slug}/customers/{$customer->id}/status", [
                'is_active' => false,
            ]);

        $statusResponse->assertOk();
        $env['manager']->connect($company);
        expect($customer->fresh()->is_active)->toBeFalse();

        // 4. Delete Customer
        $deleteResponse = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->deleteJson("/app/{$company->slug}/customers/{$customer->id}");

        $deleteResponse->assertOk();
        $env['manager']->connect($company);
        expect(Customer::find($customer->id))->toBeNull();
    });

    it('processes a sales order in POS and deducts physical stock atomically with Kardex logging', function () use (&$cleanupCompanies) {
        $env = createSalesTestCompany('sale', $cleanupCompanies, [
            'orders_view',
            'orders_create',
            'customers_view',
            'customers_manage',
            'stock_view',
        ]);
        $company = $env['company'];
        $user = createSalesUser($company, $env['role']);

        $env['manager']->connect($company);
        $uom = UnitOfMeasure::create(['code' => 'UND', 'name' => 'Unidad', 'is_active' => true]);
        $warehouse = Warehouse::create(['name' => 'Sede Central', 'code' => 'ALM-CENTRAL', 'is_default' => true, 'is_active' => true]);

        $product = Product::create([
            'sku' => 'LAPTOP-PRO-15',
            'name' => 'Laptop Gamer Pro 15',
            'item_type' => ItemType::Standard,
            'tax_classification' => TaxClassification::Taxable18,
            'price_includes_tax' => true,
            'cost_price' => 2500.00,
            'unit_of_measure_id' => $uom->id,
            'is_active' => true,
        ]);

        // Setup initial stock of 20 units
        $inventoryService = app(InventoryStockService::class);
        $inventoryService->recordMovement(
            product: $product,
            warehouse: $warehouse,
            type: StockMovementType::Initial,
            quantity: 20.0,
            actor: $user,
            unitCost: 2500.00,
            notes: 'Inventario inicial para pruebas de ventas'
        );

        $customer = Customer::create([
            'document_type' => DocumentType::Dni,
            'document_number' => '44556677',
            'name' => 'Juan Carlos Pérez',
            'is_active' => true,
        ]);

        // Process a sale of 3 units at S/ 3540 each (incl. 18% IGV)
        $saleResponse = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales", [
                'warehouse_id' => $warehouse->id,
                'customer_id' => $customer->id,
                'payment_method' => PaymentMethod::Card->value,
                'notes' => 'Venta en mostrador caja 1',
                'items' => [
                    [
                        'product_id' => $product->id,
                        'quantity' => 3.0,
                        'unit_price' => 3540.00,
                    ],
                ],
            ]);

        $saleResponse->assertCreated();
        $saleResponse->assertJsonPath('status', 'ok');

        $env['manager']->connect($company);
        $order = SalesOrder::with(['items', 'customer', 'warehouse'])->firstOrFail();
        expect($order->order_number)->toBe('V-000001')
            ->and($order->status)->toBe(SalesOrderStatus::Completed)
            ->and($order->customer_id)->toBe($customer->id)
            ->and($order->warehouse_id)->toBe($warehouse->id)
            ->and((float) $order->total_amount)->toBe(10620.00) // 3 * 3540
            ->and((float) $order->subtotal)->toBe(9000.00) // 10620 / 1.18
            ->and((float) $order->tax_amount)->toBe(1620.00) // 10620 - 9000
            ->and($order->payment_method)->toBe(PaymentMethod::Card);

        // Verify physical stock was deducted from 20 to 17
        $stock = ProductStock::where('product_id', $product->id)->where('warehouse_id', $warehouse->id)->firstOrFail();
        expect((float) $stock->current_quantity)->toBe(17.0000);

        // Verify Kardex logged movement
        $saleMovement = StockMovement::where('product_id', $product->id)
            ->where('type', StockMovementType::Sale)
            ->firstOrFail();

        expect((float) $saleMovement->quantity)->toBe(3.0000)
            ->and((float) $saleMovement->previous_quantity)->toBe(20.0000)
            ->and((float) $saleMovement->new_quantity)->toBe(17.0000)
            ->and($saleMovement->reference_type)->toBe('sales_order')
            ->and($saleMovement->reference_id)->toBe($order->id);

        // Test receipt show endpoint
        $receiptResponse = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/sales/{$order->id}");

        $receiptResponse->assertOk();
        $receiptResponse->assertJsonPath('status', 'ok');
        $receiptResponse->assertJsonPath('order.order_number', 'V-000001');
        $receiptResponse->assertJsonPath('order.customer.name', 'Juan Carlos Pérez');
        $receiptResponse->assertJsonPath('order.items.0.product_name', 'Laptop Gamer Pro 15');
    });

    it('prevents selling more physical stock than available in warehouse and rolls back transaction', function () use (&$cleanupCompanies) {
        $env = createSalesTestCompany('insuf', $cleanupCompanies, [
            'orders_view',
            'orders_create',
            'stock_view',
        ]);
        $company = $env['company'];
        $user = createSalesUser($company, $env['role']);

        $env['manager']->connect($company);
        $uom = UnitOfMeasure::create(['code' => 'UND', 'name' => 'Unidad', 'is_active' => true]);
        $warehouse = Warehouse::create(['name' => 'Sede Piura', 'code' => 'ALM-PIURA', 'is_default' => true, 'is_active' => true]);

        $product = Product::create([
            'sku' => 'MONITOR-4K',
            'name' => 'Monitor 4K 27 Pulgadas',
            'item_type' => ItemType::Standard,
            'tax_classification' => TaxClassification::Taxable18,
            'price_includes_tax' => true,
            'cost_price' => 800.00,
            'unit_of_measure_id' => $uom->id,
            'is_active' => true,
        ]);

        // Stock available: only 2 units
        $inventoryService = app(InventoryStockService::class);
        $inventoryService->recordMovement(
            product: $product,
            warehouse: $warehouse,
            type: StockMovementType::Initial,
            quantity: 2.0,
            actor: $user,
            unitCost: 800.00
        );

        // Attempt to sell 5 units
        $response = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales", [
                'warehouse_id' => $warehouse->id,
                'payment_method' => PaymentMethod::Cash->value,
                'items' => [
                    [
                        'product_id' => $product->id,
                        'quantity' => 5.0,
                        'unit_price' => 1200.00,
                    ],
                ],
            ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['quantity']);

        // Verify zero orders were created and stock remains exactly 2
        $env['manager']->connect($company);
        expect(SalesOrder::count())->toBe(0);
        $stock = ProductStock::where('product_id', $product->id)->firstOrFail();
        expect((float) $stock->current_quantity)->toBe(2.0000);
    });

    it('allows selling service items with zero physical stock without restriction', function () use (&$cleanupCompanies) {
        $env = createSalesTestCompany('srv', $cleanupCompanies, [
            'orders_view',
            'orders_create',
            'stock_view',
        ]);
        $company = $env['company'];
        $user = createSalesUser($company, $env['role']);

        $env['manager']->connect($company);
        $uom = UnitOfMeasure::create(['code' => 'SRV', 'name' => 'Servicio', 'is_active' => true]);
        $warehouse = Warehouse::create(['name' => 'Oficina Central', 'code' => 'OFI-CENTRAL', 'is_default' => true, 'is_active' => true]);

        $serviceProduct = Product::create([
            'sku' => 'INSTALACION-RED',
            'name' => 'Servicio de Cableado e Instalación de Red',
            'item_type' => ItemType::Service,
            'tax_classification' => TaxClassification::Taxable18,
            'price_includes_tax' => true,
            'unit_of_measure_id' => $uom->id,
            'is_active' => true,
        ]);

        $response = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales", [
                'warehouse_id' => $warehouse->id,
                'payment_method' => PaymentMethod::Transfer->value,
                'items' => [
                    [
                        'product_id' => $serviceProduct->id,
                        'quantity' => 1.0,
                        'unit_price' => 450.00,
                    ],
                ],
            ]);

        $response->assertCreated();
        $env['manager']->connect($company);
        expect(SalesOrder::count())->toBe(1);
    });

    it('strictly enforces authorization permissions on sales endpoints', function () use (&$cleanupCompanies) {
        $env = createSalesTestCompany('auth', $cleanupCompanies, [
            'orders_view', // Can only view orders, cannot create sales, cannot manage customers
        ]);
        $company = $env['company'];
        $user = createSalesUser($company, $env['role']);

        $env['manager']->connect($company);
        $warehouse = Warehouse::create(['name' => 'Almacén 1', 'code' => 'A1', 'is_default' => true, 'is_active' => true]);
        $uom = UnitOfMeasure::create(['code' => 'UND', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'TECLADO',
            'name' => 'Teclado Mecánico',
            'item_type' => ItemType::Service,
            'unit_of_measure_id' => $uom->id,
            'is_active' => true,
        ]);

        // Attempt creating a sale without sales.orders.create
        $unauthSale = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales", [
                'warehouse_id' => $warehouse->id,
                'payment_method' => PaymentMethod::Cash->value,
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 1.0, 'unit_price' => 100.0],
                ],
            ]);

        $unauthSale->assertForbidden();

        // Attempt creating a customer without sales.customers.manage
        $unauthCust = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/customers", [
                'document_type' => 'dni',
                'document_number' => '11223344',
                'name' => 'Intento No Autorizado',
            ]);

        $unauthCust->assertForbidden();
    });

    it('rejects duplicate customer documents cleanly and normalizes blank document numbers to null', function () use (&$cleanupCompanies) {
        $env = createSalesTestCompany('cust-dup', $cleanupCompanies, [
            'customers_view',
            'customers_manage',
        ]);
        $company = $env['company'];
        $user = createSalesUser($company, $env['role']);

        // 1. Create two customers with blank/whitespace document_number -> normalized to null without DB unique error
        $c1 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/customers", [
                'document_type' => 'dni',
                'document_number' => '   ',
                'name' => 'Cliente Mostrador Uno',
            ])->assertCreated();

        $c2 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/customers", [
                'document_type' => 'dni',
                'document_number' => '',
                'name' => 'Cliente Mostrador Dos',
            ])->assertCreated();

        expect($c1->json('customer.document_number'))->toBeNull()
            ->and($c2->json('customer.document_number'))->toBeNull();

        // 2. Register customer with RUC 20123456789
        $c3 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/customers", [
                'document_type' => 'ruc',
                'document_number' => '20123456789',
                'name' => 'Empresa Alpha SAC',
            ])->assertCreated();

        // 3. Duplicate (ruc, 20123456789) on store MUST return 422 (never HTTP 500)
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/customers", [
                'document_type' => 'ruc',
                'document_number' => '20123456789',
                'name' => 'Empresa Duplicada SAC',
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['document_number']);

        // 4. Duplicate on update to another customer MUST return 422
        $c1Id = $c1->json('customer.id');
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->putJson("/app/{$company->slug}/customers/{$c1Id}", [
                'document_type' => 'ruc',
                'document_number' => '20123456789',
                'name' => 'Intento Colisión Update',
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['document_number']);

        // 5. Updating same customer keeping its own RUC succeeds
        $c3Id = $c3->json('customer.id');
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->putJson("/app/{$company->slug}/customers/{$c3Id}", [
                'document_type' => 'ruc',
                'document_number' => '20123456789',
                'name' => 'Empresa Alpha Renovada SAC',
            ])->assertOk();
    });

    it('blocks deleting customers with quotes or sales notes and serves 360 customer profile', function () use (&$cleanupCompanies) {
        $env = createSalesTestCompany('cust-360', $cleanupCompanies, [
            'customers_view',
            'customers_manage',
        ]);
        $company = $env['company'];
        $user = createSalesUser($company, $env['role']);

        $env['manager']->connect($company);
        $warehouse = Warehouse::create(['name' => 'Central', 'code' => 'ALM-01', 'is_default' => true, 'is_active' => true]);
        $custQuote = Customer::create(['document_type' => DocumentType::Dni, 'document_number' => '40112233', 'name' => 'Cliente Con Cotización', 'is_active' => true]);
        $custNote = Customer::create(['document_type' => DocumentType::Dni, 'document_number' => '40223344', 'name' => 'Cliente Con Nota', 'is_active' => true]);
        $custClean = Customer::create(['document_type' => DocumentType::Dni, 'document_number' => '40334455', 'name' => 'Cliente Limpio', 'is_active' => true]);

        SalesQuote::create([
            'quote_number' => 'COT-000001',
            'customer_id' => $custQuote->id,
            'warehouse_id' => $warehouse->id,
            'currency_code' => 'PEN',
            'subtotal' => 100.00,
            'tax_amount' => 18.00,
            'total_amount' => 118.00,
            'status' => SalesQuoteStatus::Sent,
        ]);

        SalesNote::create([
            'note_number' => 'NV01-000001',
            'customer_id' => $custNote->id,
            'warehouse_id' => $warehouse->id,
            'currency_code' => 'PEN',
            'subtotal' => 200.00,
            'tax_amount' => 36.00,
            'total_amount' => 236.00,
            'payment_method' => PaymentMethod::Cash,
            'status' => SalesNoteStatus::Issued,
        ]);
        $env['manager']->disconnect();

        // 1. Delete rejected for customer with quote or sales note (422)
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->deleteJson("/app/{$company->slug}/customers/{$custQuote->id}")
            ->assertStatus(422)
            ->assertJsonValidationErrors(['customer']);

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->deleteJson("/app/{$company->slug}/customers/{$custNote->id}")
            ->assertStatus(422)
            ->assertJsonValidationErrors(['customer']);

        // 2. Index exposes currency, total_spent, counts and can_delete
        $indexResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/customers")
            ->assertOk()
            ->assertJsonPath('company.currency.code', 'PEN')
            ->assertJsonPath('stats.with_orders_count', 1);

        $byId = collect($indexResp->json('customers'))->keyBy('id');
        expect($byId[$custQuote->id]['can_delete'])->toBeFalse()
            ->and($byId[$custQuote->id]['sales_quotes_count'])->toBe(1)
            ->and($byId[$custNote->id]['can_delete'])->toBeFalse()
            ->and((float) $byId[$custNote->id]['total_spent'])->toBe(236.0)
            ->and($byId[$custClean->id]['can_delete'])->toBeTrue();

        // 3. Show 360 profile returns recent documents
        $showResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/customers/{$custNote->id}")
            ->assertOk()
            ->assertJsonPath('customer.id', $custNote->id)
            ->assertJsonPath('customer.sales_notes_count', 1)
            ->assertJsonCount(1, 'recent_notes');

        expect((float) $showResp->json('customer.total_spent'))->toBe(236.0)
            ->and($showResp->json('recent_notes.0.number'))->toBe('NV01-000001');
    });
});
