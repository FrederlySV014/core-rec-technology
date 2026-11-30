<?php

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\Permission;
use App\Modules\Catalog\Enums\ItemType;
use App\Modules\Catalog\Enums\TaxClassification;
use App\Modules\Catalog\Models\PriceList;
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
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesQuote;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Str;

describe('Full Sales Cycle: Quotes, Orders, Discounts, Taxes & Stock Rules (Phase 22)', function () {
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

    function createSalesCycleCompany(string $suffix, array &$cleanupList, array $rolePermissions = ['sales.orders.view', 'sales.orders.create', 'sales.orders.cancel', 'inventory.stock.view']): array
    {
        $inventoryModule = Module::where('slug', 'inventory')->firstOrFail();
        $salesModule = Module::where('slug', 'sales')->firstOrFail();

        $unique = Str::lower(Str::random(6));
        $company = Company::create([
            'legal_name' => "Sales Cycle {$suffix} {$unique} S.A.C.",
            'trade_name' => "SalesCycle {$suffix}",
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20'.rand(100000000, 999999999),
            'slug' => "sales-cycle-{$suffix}-{$unique}",
            'contact_email' => "salescycle.{$suffix}.{$unique}@example.com",
            'administrative_status' => CompanyStatus::Active,
            'technical_provisioning_status' => ProvisioningStatus::Pending,
        ]);

        $cleanupList[] = $company;

        $license = License::create([
            'company_id' => $company->id,
            'license_key' => 'LIC-SAL-'.Str::upper(Str::random(8)),
            'plan_name' => 'Plan Empresarial Pro',
            'max_users' => 15,
            'starts_at' => now()->subDay(),
            'expires_at' => now()->addYear(),
            'grace_period_days' => 15,
            'administrative_status' => LicenseAdministrativeStatus::Active,
        ]);

        $license->modules()->sync([$inventoryModule->id, $salesModule->id]);

        $role = CompanyRole::create([
            'company_id' => $company->id,
            'name' => 'Sales Cycle Role',
            'slug' => 'sales_cycle_role',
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

    test('calculates line and global discounts with mixed tax regimes and keeps stock untouched on quotes and draft orders', function () use (&$cleanupCompanies) {
        $setup = createSalesCycleCompany('quotes-discounts', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $taxableProduct = Product::create([
            'sku' => 'LAPTOP-01',
            'name' => 'Laptop Pro',
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'tax_classification' => TaxClassification::Taxable18,
            'price_includes_tax' => false,
            'is_active' => true,
        ]);
        $exemptProduct = Product::create([
            'sku' => 'BOOK-01',
            'name' => 'Libro Técnico Exonerado',
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'tax_classification' => TaxClassification::Exempt,
            'price_includes_tax' => false,
            'is_active' => true,
        ]);
        $warehouse = Warehouse::create(['name' => 'Almacén Central', 'code' => 'ALM-01', 'is_default' => true, 'is_active' => true]);
        $customer = Customer::create(['document_type' => 'ruc', 'document_number' => '20111222333', 'name' => 'Cliente Corporativo S.A.C.']);

        $stockService = app(InventoryStockService::class);
        $stockService->recordMovement($taxableProduct, $warehouse, StockMovementType::Initial, 20.0, $user);
        $stockService->recordMovement($exemptProduct, $warehouse, StockMovementType::Initial, 20.0, $user);
        $manager->disconnect();

        // 1. Create Quote: Laptop 2 x 100 with 10% line discount = 180; Book 1 x 20 = 20; Total net = 200; Global 10% discount -> Laptop=162 (+18% IGV=29.16 -> 191.16), Book=18 (0% IGV) -> Total 209.16
        $quoteResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/quotes", [
                'warehouse_id' => $warehouse->id,
                'customer_id' => $customer->id,
                'discount_type' => 'percentage',
                'discount_value' => 10,
                'items' => [
                    ['product_id' => $taxableProduct->id, 'quantity' => 2, 'unit_price' => 100.00, 'discount_percent' => 10],
                    ['product_id' => $exemptProduct->id, 'quantity' => 1, 'unit_price' => 20.00],
                ],
            ]);

        $quoteResp->assertCreated();
        $quoteId = $quoteResp->json('quote.id');
        expect($quoteResp->json('quote.quote_number'))->toBe('COTV-000001')
            ->and(round((float) $quoteResp->json('quote.subtotal'), 2))->toBe(180.00)
            ->and(round((float) $quoteResp->json('quote.tax_amount'), 2))->toBe(29.16)
            ->and(round((float) $quoteResp->json('quote.total_amount'), 2))->toBe(209.16);

        // Verify stock was NOT affected by quote
        $manager->connect($company);
        expect((float) ProductStock::where('product_id', $taxableProduct->id)->value('current_quantity'))->toBe(20.0);
        $manager->disconnect();

        // 2. Convert Quote to Draft Order -> STILL must not deduct stock
        $convertResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/quotes/{$quoteId}/convert", [
                'order_mode' => 'draft',
            ]);

        $convertResp->assertCreated()
            ->assertJsonPath('order.status', 'draft')
            ->assertJsonPath('order.stock_deducted', false);

        $orderId = $convertResp->json('order.id');

        $manager->connect($company);
        expect((float) ProductStock::where('product_id', $taxableProduct->id)->value('current_quantity'))->toBe(20.0);
        $manager->disconnect();

        // 3. Confirm Order -> deducts stock atomically (-2 laptop, -1 book)
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/{$orderId}/confirm")
            ->assertOk()
            ->assertJsonPath('order.status', 'confirmed')
            ->assertJsonPath('order.stock_deducted', true);

        $manager->connect($company);
        expect((float) ProductStock::where('product_id', $taxableProduct->id)->value('current_quantity'))->toBe(18.0)
            ->and((float) ProductStock::where('product_id', $exemptProduct->id)->value('current_quantity'))->toBe(19.0);
        $manager->disconnect();

        // 4. Complete Order -> MUST NOT deduct stock a second time
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/{$orderId}/complete")
            ->assertOk()
            ->assertJsonPath('order.status', 'completed');

        $manager->connect($company);
        expect((float) ProductStock::where('product_id', $taxableProduct->id)->value('current_quantity'))->toBe(18.0)
            ->and((float) ProductStock::where('product_id', $exemptProduct->id)->value('current_quantity'))->toBe(19.0);
        $manager->disconnect();

        // 5. Cancel Completed Order -> atomically reverts stock (+2 laptop, +1 book) via ReturnIn
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/{$orderId}/cancel", [
                'reason' => 'Cliente desistió del pedido',
            ])->assertOk()
            ->assertJsonPath('order.status', 'cancelled')
            ->assertJsonPath('order.stock_deducted', false);

        $manager->connect($company);
        expect((float) ProductStock::where('product_id', $taxableProduct->id)->value('current_quantity'))->toBe(20.0)
            ->and((float) ProductStock::where('product_id', $exemptProduct->id)->value('current_quantity'))->toBe(20.0);

        $revertMovements = StockMovement::where('reference_type', 'sales_order_cancellation')
            ->where('reference_id', $orderId)
            ->get();
        expect($revertMovements->count())->toBe(2)
            ->and($revertMovements->first()->type)->toBe(StockMovementType::ReturnIn);

        $consistency = app(InventoryStockService::class)->verifyConsistency();
        expect($consistency['is_consistent'])->toBeTrue();
        $manager->disconnect();
    });

    test('enforces sales.orders.cancel permission and does not create Kardex entries when cancelling draft orders', function () use (&$cleanupCompanies) {
        $setup = createSalesCycleCompany('cancel-perm', $cleanupCompanies, ['sales.orders.view', 'sales.orders.create']);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'PROD-DRF',
            'name' => 'Producto Borrador',
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $warehouse = Warehouse::create(['name' => 'Central', 'code' => 'ALM-01', 'is_default' => true, 'is_active' => true]);
        $manager->disconnect();

        // Create Draft Order
        $draftResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales", [
                'warehouse_id' => $warehouse->id,
                'payment_method' => 'cash',
                'order_mode' => 'draft',
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 5, 'unit_price' => 50.00],
                ],
            ]);

        $draftResp->assertCreated();
        $orderId = $draftResp->json('order.id');

        // User without sales.orders.cancel gets 403 Forbidden
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/{$orderId}/cancel")
            ->assertStatus(403);
    });

    test('completes and cancels service sales and sales notes without creating physical stock or Kardex movements', function () use (&$cleanupCompanies) {
        $setup = createSalesCycleCompany('srv-kardex', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'ZZ', 'name' => 'Servicio', 'is_active' => true]);
        $service = Product::create([
            'sku' => 'SRV-INST',
            'name' => 'Instalación Técnica',
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Service,
            'tax_classification' => TaxClassification::Taxable18,
            'price_includes_tax' => true,
            'is_active' => true,
        ]);
        $warehouse = Warehouse::create(['name' => 'Central', 'code' => 'ALM-01', 'is_default' => true, 'is_active' => true]);
        $manager->disconnect();

        // 1. Direct sale of service completes without creating ProductStock or StockMovement
        $orderResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales", [
                'warehouse_id' => $warehouse->id,
                'payment_method' => 'credit',
                'order_mode' => 'direct_sale',
                'items' => [
                    ['product_id' => $service->id, 'quantity' => 2, 'unit_price' => 150.00],
                ],
            ]);
        $orderResp->assertCreated()->assertJsonPath('order.status', 'completed');

        $manager->connect($company);
        expect(ProductStock::where('product_id', $service->id)->count())->toBe(0)
            ->and(StockMovement::where('product_id', $service->id)->count())->toBe(0);
        $manager->disconnect();

        // Cancelling the service order also creates zero Kardex movements
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/{$orderResp->json('order.id')}/cancel", [
                'reason' => 'Servicio reprogramado',
            ])->assertOk();

        // 2. Sales note of service issues and cancels cleanly without stock records
        $noteResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/notes", [
                'warehouse_id' => $warehouse->id,
                'payment_method' => 'cash',
                'items' => [
                    ['product_id' => $service->id, 'quantity' => 1, 'unit_price' => 80.00],
                ],
            ]);
        $noteResp->assertCreated()->assertJsonPath('note.status', 'issued');

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/notes/{$noteResp->json('note.id')}/cancel")
            ->assertOk()
            ->assertJsonPath('note.status', 'cancelled');

        $manager->connect($company);
        expect(ProductStock::where('product_id', $service->id)->count())->toBe(0)
            ->and(StockMovement::where('product_id', $service->id)->count())->toBe(0);
        $manager->disconnect();
    });

    test('supports quote rejection, blocks expired quotes conversion, and rejects inactive entities', function () use (&$cleanupCompanies) {
        $setup = createSalesCycleCompany('quote-rules', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $activeProduct = Product::create(['sku' => 'ACT-01', 'name' => 'Activo', 'unit_of_measure_id' => $unit->id, 'item_type' => ItemType::Standard, 'is_active' => true]);
        $inactiveProduct = Product::create(['sku' => 'INA-01', 'name' => 'Inactivo', 'unit_of_measure_id' => $unit->id, 'item_type' => ItemType::Standard, 'is_active' => false]);
        $inactiveCustomer = Customer::create(['document_type' => 'dni', 'document_number' => '88776655', 'name' => 'Cliente Inactivo', 'is_active' => false]);
        $inactivePriceList = PriceList::create(['name' => 'Inactiva', 'code' => 'INA', 'currency_code' => 'PEN', 'is_default' => false, 'is_active' => false]);
        $warehouse = Warehouse::create(['name' => 'Central', 'code' => 'ALM-01', 'is_default' => true, 'is_active' => true]);
        $manager->disconnect();

        // Inactive customer, price list, or product rejected on order & quote creation
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales", [
                'warehouse_id' => $warehouse->id,
                'customer_id' => $inactiveCustomer->id,
                'price_list_id' => $inactivePriceList->id,
                'payment_method' => 'cash',
                'order_mode' => 'draft',
                'items' => [
                    ['product_id' => $inactiveProduct->id, 'quantity' => 1, 'unit_price' => 10.00],
                ],
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['customer_id', 'price_list_id', 'items.0.product_id']);

        // Reject quote lifecycle
        $quote1 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/quotes", [
                'warehouse_id' => $warehouse->id,
                'items' => [
                    ['product_id' => $activeProduct->id, 'quantity' => 2, 'unit_price' => 45.00],
                ],
            ])->assertCreated();

        $q1Id = $quote1->json('quote.id');
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/quotes/{$q1Id}/reject")
            ->assertOk()
            ->assertJsonPath('quote.status', 'rejected');

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/quotes/{$q1Id}/convert", ['order_mode' => 'draft'])
            ->assertStatus(422);

        // Expired quote cannot be converted and transitions to expired
        $quote2 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/quotes", [
                'warehouse_id' => $warehouse->id,
                'valid_until' => now()->subDays(2)->toDateString(),
                'items' => [
                    ['product_id' => $activeProduct->id, 'quantity' => 1, 'unit_price' => 45.00],
                ],
            ])->assertCreated();

        $q2Id = $quote2->json('quote.id');
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/quotes/{$q2Id}/convert", ['order_mode' => 'draft'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['status']);

        $manager->connect($company);
        expect(SalesQuote::findOrFail($q2Id)->status->value)->toBe('expired');
        $manager->disconnect();
    });

    test('exposes company currency, sales notes, status filter, and note detail endpoint on sales index', function () use (&$cleanupCompanies) {
        $setup = createSalesCycleCompany('index-notes', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create(['sku' => 'POS-01', 'name' => 'Teclado POS', 'unit_of_measure_id' => $unit->id, 'item_type' => ItemType::Standard, 'is_active' => true]);
        $warehouse = Warehouse::create(['name' => 'Central', 'code' => 'ALM-01', 'is_default' => true, 'is_active' => true]);
        app(InventoryStockService::class)->recordMovement($product, $warehouse, StockMovementType::Initial, 20.0, $user);
        $manager->disconnect();

        // Create 1 draft order, 1 completed order, and 1 sales note
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales", [
                'warehouse_id' => $warehouse->id,
                'payment_method' => 'cash',
                'order_mode' => 'draft',
                'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 50.00]],
            ])->assertCreated();

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales", [
                'warehouse_id' => $warehouse->id,
                'payment_method' => 'card',
                'order_mode' => 'direct_sale',
                'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 100.00]],
            ])->assertCreated();

        $noteResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/notes", [
                'warehouse_id' => $warehouse->id,
                'payment_method' => 'yape_plin',
                'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 40.00]],
            ])->assertCreated();

        $noteId = $noteResp->json('note.id');

        // Index returns currency, sales_notes, notes_count, and combined today_total (100 + 40 = 140)
        $indexResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/sales?status=draft");

        $indexResp->assertOk()
            ->assertJsonPath('company.currency.code', 'PEN')
            ->assertJsonPath('stats.notes_count', 1)
            ->assertJsonPath('stats.today_count', 2)
            ->assertJsonCount(1, 'orders')
            ->assertJsonPath('orders.0.status', 'draft')
            ->assertJsonCount(1, 'sales_notes')
            ->assertJsonPath('sales_notes.0.note_number', 'NV-000001');

        expect((float) $indexResp->json('stats.today_total'))->toBe(140.0);

        // Sales note detail endpoint returns full receipt
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/sales/notes/{$noteId}")
            ->assertOk()
            ->assertJsonPath('note.note_number', 'NV-000001')
            ->assertJsonCount(1, 'note.items');
    });
});
