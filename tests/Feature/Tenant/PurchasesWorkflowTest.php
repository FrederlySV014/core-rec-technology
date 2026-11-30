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
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\InventoryStockService;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Services\TenantProvisioningService;
use App\Modules\Purchases\Models\PurchaseReceiptItem;
use App\Modules\Purchases\Models\Supplier;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Str;

describe('Purchases & Suppliers Workflow (Phase 21)', function () {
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

    function createPurchasesTestCompany(string $suffix, array &$cleanupList, array $rolePermissions = ['purchases.orders.view', 'purchases.orders.manage', 'inventory.stock.view']): array
    {
        $inventoryModule = Module::where('slug', 'inventory')->firstOrFail();
        $purchasesModule = Module::where('slug', 'purchases')->firstOrFail();

        $unique = Str::lower(Str::random(6));
        $company = Company::create([
            'legal_name' => "Purchases Co {$suffix} {$unique} S.A.C.",
            'trade_name' => "Purchases {$suffix}",
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20'.rand(100000000, 999999999),
            'slug' => "purchases-{$suffix}-{$unique}",
            'contact_email' => "purchases.{$suffix}.{$unique}@example.com",
            'administrative_status' => CompanyStatus::Active,
            'technical_provisioning_status' => ProvisioningStatus::Pending,
        ]);

        $cleanupList[] = $company;

        $license = License::create([
            'company_id' => $company->id,
            'license_key' => 'LIC-PUR-'.Str::upper(Str::random(8)),
            'plan_name' => 'Plan Empresarial Pro',
            'max_users' => 15,
            'starts_at' => now()->subDay(),
            'expires_at' => now()->addYear(),
            'grace_period_days' => 15,
            'administrative_status' => LicenseAdministrativeStatus::Active,
        ]);

        $license->modules()->sync([$inventoryModule->id, $purchasesModule->id]);

        $role = CompanyRole::create([
            'company_id' => $company->id,
            'name' => 'Purchases Role',
            'slug' => 'purchases_role',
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

    test('only received quantities generate inventory inflows across quote, order, approval and partial/full receipts', function () use (&$cleanupCompanies) {
        $setup = createPurchasesTestCompany('flow', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'SSD-1TB',
            'name' => 'Disco SSD NVMe 1TB',
            'cost_price' => 180.00,
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $warehouse = Warehouse::create([
            'name' => 'Almacén Central',
            'code' => 'ALM-01',
            'is_default' => true,
            'is_active' => true,
        ]);
        $manager->disconnect();

        // 1. Register Supplier
        $supResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/suppliers", [
                'document_type' => 'ruc',
                'document_number' => '20555123456',
                'name' => 'Mayorista Tech Perú S.A.C.',
                'payment_terms_days' => 30,
            ]);

        $supResp->assertCreated();
        $supplierId = $supResp->json('supplier.id');

        // 2. Create Purchase Quote for 100 units -> MUST NOT affect stock
        $quoteResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/quotes", [
                'supplier_id' => $supplierId,
                'warehouse_id' => $warehouse->id,
                'currency_code' => 'PEN',
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 100, 'unit_cost' => 175.00],
                ],
            ]);

        $quoteResp->assertCreated();
        $quoteId = $quoteResp->json('quote.id');
        expect($quoteResp->json('quote.quote_number'))->toBe('COTC-000001');

        // 3. Convert Quote to Purchase Order -> MUST NOT affect stock
        $convertResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/quotes/{$quoteId}/convert");

        $convertResp->assertCreated();
        $orderId = $convertResp->json('order.id');
        $orderItemId = $convertResp->json('order.items.0.id');
        expect($convertResp->json('order.order_number'))->toBe('OC-000001')
            ->and($convertResp->json('order.status'))->toBe('draft');

        // Cannot receive on a draft order
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/orders/{$orderId}/receipts", [
                'items' => [
                    ['purchase_order_item_id' => $orderItemId, 'received_quantity' => 10],
                ],
            ])->assertStatus(422);

        // 4. Approve Purchase Order -> STILL MUST NOT affect stock
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/orders/{$orderId}/approve")
            ->assertOk()
            ->assertJsonPath('order.status', 'approved');

        $manager->connect($company);
        expect(ProductStock::where('product_id', $product->id)->count())->toBe(0)
            ->and(StockMovement::where('product_id', $product->id)->count())->toBe(0);
        $manager->disconnect();

        // 5. Partial Receipt: receive 40 out of 100 units -> ONLY 40 enter inventory
        $rec1 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/orders/{$orderId}/receipts", [
                'warehouse_id' => $warehouse->id,
                'supplier_document_number' => 'T001-000123',
                'items' => [
                    ['purchase_order_item_id' => $orderItemId, 'received_quantity' => 40, 'unit_cost' => 175.00],
                ],
            ]);

        $rec1->assertCreated()
            ->assertJsonPath('order_status', 'partially_received')
            ->assertJsonPath('receipt.receipt_number', 'REC-000001');

        $manager->connect($company);
        expect((float) ProductStock::where('product_id', $product->id)->value('current_quantity'))->toBe(40.0)
            ->and((float) Product::find($product->id)->cost_price)->toBe(175.0);
        $manager->disconnect();

        // 6. Reject over-receiving (> 60 pending)
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/orders/{$orderId}/receipts", [
                'items' => [
                    ['purchase_order_item_id' => $orderItemId, 'received_quantity' => 65],
                ],
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['items.0.received_quantity']);

        // Cannot cancel an order that already has received goods
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/orders/{$orderId}/cancel")
            ->assertStatus(422);

        // 7. Second Receipt for remaining 60 units -> stock becomes 100, order becomes 'received'
        $rec2 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/orders/{$orderId}/receipts", [
                'supplier_document_number' => 'T001-000199',
                'items' => [
                    ['purchase_order_item_id' => $orderItemId, 'received_quantity' => 60, 'unit_cost' => 172.00],
                ],
            ]);

        $rec2->assertCreated()
            ->assertJsonPath('order_status', 'received');

        $manager->connect($company);
        expect((float) ProductStock::where('product_id', $product->id)->value('current_quantity'))->toBe(100.0);

        $movements = StockMovement::where('product_id', $product->id)->orderBy('id')->get();
        expect($movements->count())->toBe(2)
            ->and($movements[0]->type)->toBe(StockMovementType::Purchase)
            ->and($movements[0]->reference_type)->toBe('purchase_receipt')
            ->and((float) $movements[0]->quantity)->toBe(40.0)
            ->and((float) $movements[1]->quantity)->toBe(60.0);

        $consistency = app(InventoryStockService::class)->verifyConsistency($product);
        expect($consistency['is_consistent'])->toBeTrue();
        $manager->disconnect();
    });

    test('enforces authorization and multi-tenant isolation on purchases endpoints', function () use (&$cleanupCompanies) {
        $setupA = createPurchasesTestCompany('iso-a', $cleanupCompanies, ['purchases.orders.view', 'purchases.orders.manage']);
        $setupB = createPurchasesTestCompany('iso-b', $cleanupCompanies, ['purchases.orders.view']);

        // Company A registers a supplier
        $this->actingAs($setupA['user'])
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$setupA['company']->slug}/purchases/suppliers", [
                'document_type' => 'ruc',
                'document_number' => '20999888777',
                'name' => 'Proveedor Exclusivo A',
            ])->assertCreated();

        // Company B can view purchases index and does NOT see Company A's supplier
        $indexB = $this->actingAs($setupB['user'])
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$setupB['company']->slug}/purchases");

        $indexB->assertOk();
        expect($indexB->json('suppliers'))->toBeEmpty();

        // Company B user (view-only) cannot create supplier or orders -> 403
        $this->actingAs($setupB['user'])
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$setupB['company']->slug}/purchases/suppliers", [
                'document_type' => 'ruc',
                'name' => 'No Autorizado',
            ])->assertStatus(403);
    });

    test('rejects duplicate receipt item lines and skips physical Kardex inflow for intangible service products', function () use (&$cleanupCompanies) {
        $setup = createPurchasesTestCompany('dup-service', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $serviceUnit = UnitOfMeasure::create(['code' => 'ZZ', 'name' => 'Servicio', 'is_active' => true]);

        $physicalProduct = Product::create([
            'sku' => 'MON-PUR-01',
            'name' => 'Monitor 27',
            'cost_price' => 400.00,
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $serviceProduct = Product::create([
            'sku' => 'SRV-CALIB',
            'name' => 'Calibración Técnica',
            'cost_price' => 80.00,
            'unit_of_measure_id' => $serviceUnit->id,
            'item_type' => ItemType::Service,
            'is_active' => true,
        ]);
        $warehouse = Warehouse::create([
            'name' => 'Central',
            'code' => 'ALM-01',
            'is_default' => true,
            'is_active' => true,
        ]);
        $supplier = Supplier::create([
            'document_type' => 'ruc',
            'document_number' => '20111222333',
            'name' => 'Proveedor Mixto S.A.C.',
            'is_active' => true,
        ]);
        $manager->disconnect();

        // Create and approve order with 1 physical line + 1 service line
        $orderResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/orders", [
                'supplier_id' => $supplier->id,
                'warehouse_id' => $warehouse->id,
                'items' => [
                    ['product_id' => $physicalProduct->id, 'quantity' => 10, 'unit_cost' => 400.00],
                    ['product_id' => $serviceProduct->id, 'quantity' => 2, 'unit_cost' => 80.00],
                ],
            ])->assertCreated();

        $orderId = $orderResp->json('order.id');
        $physicalLineId = $orderResp->json('order.items.0.id');
        $serviceLineId = $orderResp->json('order.items.1.id');

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/orders/{$orderId}/approve")
            ->assertOk();

        // 1. Duplicate purchase_order_item_id in same receipt MUST be rejected (422)
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/orders/{$orderId}/receipts", [
                'items' => [
                    ['purchase_order_item_id' => $physicalLineId, 'received_quantity' => 6],
                    ['purchase_order_item_id' => $physicalLineId, 'received_quantity' => 6],
                ],
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['items.1.purchase_order_item_id']);

        // 2. Receive full quantities -> ONLY physical product generates stock & Kardex movement
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/orders/{$orderId}/receipts", [
                'items' => [
                    ['purchase_order_item_id' => $physicalLineId, 'received_quantity' => 10],
                    ['purchase_order_item_id' => $serviceLineId, 'received_quantity' => 2],
                ],
            ])->assertCreated()
            ->assertJsonPath('order_status', 'received');

        $manager->connect($company);
        expect(PurchaseReceiptItem::count())->toBe(2)
            ->and((float) ProductStock::where('product_id', $physicalProduct->id)->value('current_quantity'))->toBe(10.0)
            ->and(ProductStock::where('product_id', $serviceProduct->id)->count())->toBe(0)
            ->and(StockMovement::where('product_id', $serviceProduct->id)->count())->toBe(0);
        $manager->disconnect();
    });

    test('enforces quote expiration, rejection workflow, supplier normalization and deletion protection', function () use (&$cleanupCompanies) {
        $setup = createPurchasesTestCompany('quotes-suppliers', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'CABLE-RED',
            'name' => 'Cable Red Cat6',
            'cost_price' => 50.00,
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $warehouse = Warehouse::create([
            'name' => 'Almacén Norte',
            'code' => 'ALM-N',
            'is_default' => true,
            'is_active' => true,
        ]);
        $manager->disconnect();

        // 1. Blank document_number normalized to null across two suppliers without unique violation
        $supA = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/suppliers", [
                'document_type' => 'other',
                'document_number' => '   ',
                'name' => 'Proveedor Sin Doc A',
            ])->assertCreated();

        $supB = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/suppliers", [
                'document_type' => 'other',
                'document_number' => '',
                'name' => 'Proveedor Sin Doc B',
            ])->assertCreated();

        expect($supA->json('supplier.document_number'))->toBeNull()
            ->and($supB->json('supplier.document_number'))->toBeNull();

        $supAId = $supA->json('supplier.id');
        $supBId = $supB->json('supplier.id');

        // 2. Expired quote cannot be converted to order
        $expiredQuote = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/quotes", [
                'supplier_id' => $supAId,
                'warehouse_id' => $warehouse->id,
                'valid_until' => now()->subDays(2)->toDateString(),
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 5, 'unit_cost' => 45.00],
                ],
            ])->assertCreated();

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/quotes/{$expiredQuote->json('quote.id')}/convert")
            ->assertStatus(422)
            ->assertJsonValidationErrors(['status']);

        // 3. Reject an active quote and prevent converting it afterwards
        $activeQuote = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/quotes", [
                'supplier_id' => $supAId,
                'warehouse_id' => $warehouse->id,
                'valid_until' => now()->addDays(10)->toDateString(),
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 10, 'unit_cost' => 44.00],
                ],
            ])->assertCreated();

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/quotes/{$activeQuote->json('quote.id')}/reject")
            ->assertOk()
            ->assertJsonPath('quote.status', 'rejected');

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/purchases/quotes/{$activeQuote->json('quote.id')}/convert")
            ->assertStatus(422);

        // 4. Cannot delete supplier with quotes, CAN delete clean supplier B, and index exposes currency + global stats + can_delete
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->deleteJson("/app/{$company->slug}/purchases/suppliers/{$supAId}")
            ->assertStatus(422);

        $indexResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/purchases")
            ->assertOk()
            ->assertJsonPath('company.currency.code', 'PEN')
            ->assertJsonPath('stats.quotes_count', 2)
            ->assertJsonPath('stats.suppliers_count', 2);

        $suppliersById = collect($indexResp->json('suppliers'))->keyBy('id');
        expect($suppliersById[$supAId]['can_delete'])->toBeFalse()
            ->and($suppliersById[$supBId]['can_delete'])->toBeTrue();

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->deleteJson("/app/{$company->slug}/purchases/suppliers/{$supBId}")
            ->assertOk();
    });
});
