<?php

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Services\RoleTemplateSyncService;
use App\Modules\Catalog\Enums\ItemType;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductImage;
use App\Modules\Catalog\Models\ProductPresentation;
use App\Modules\Catalog\Models\ProductPrice;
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
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

describe('Storefront REST API & Cross-Module Integration (Phase 25)', function () {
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

    function createStorefrontTestCompany(string $suffix, array &$cleanupList, array $moduleSlugs = ['inventory', 'purchases', 'sales', 'sunat_billing', 'storefront_api']): array
    {
        $modules = Module::whereIn('slug', $moduleSlugs)->pluck('id')->all();

        $unique = Str::lower(Str::random(6));
        $company = Company::create([
            'legal_name' => "Storefront Co {$suffix} {$unique} S.A.C.",
            'trade_name' => "Storefront {$suffix}",
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20'.rand(100000000, 999999999),
            'slug' => "sf-{$suffix}-{$unique}",
            'contact_email' => "sf.{$suffix}.{$unique}@example.com",
            'administrative_status' => CompanyStatus::Active,
            'technical_provisioning_status' => ProvisioningStatus::Pending,
        ]);

        $cleanupList[] = $company;

        $license = License::create([
            'company_id' => $company->id,
            'license_key' => 'LIC-SF-'.Str::upper(Str::random(8)),
            'plan_name' => 'Plan Omnicanal',
            'max_users' => 20,
            'starts_at' => now()->subDay(),
            'expires_at' => now()->addYear(),
            'grace_period_days' => 15,
            'administrative_status' => LicenseAdministrativeStatus::Active,
        ]);

        $license->modules()->sync($modules);

        $role = CompanyRole::create([
            'company_id' => $company->id,
            'name' => 'Admin Comercial',
            'slug' => 'company_admin',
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

    test('executes end-to-end cross-module flow: purchase receipt -> storefront catalog/stock API -> idempotent online order -> electronic Boleta -> Kardex consistency', function () use (&$cleanupCompanies) {
        Storage::fake('local');

        $setup = createStorefrontTestCompany('e2e', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $priceList = PriceList::create(['name' => 'Web PEN', 'code' => 'WEB-PEN', 'currency_code' => 'PEN', 'is_default' => true, 'is_active' => true]);
        $product = Product::create([
            'sku' => 'AUR-BT5',
            'name' => 'Auriculares Bluetooth 5.3',
            'cost_price' => 60.00,
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        ProductPrice::create([
            'product_id' => $product->id,
            'price_list_id' => $priceList->id,
            'min_quantity' => 1,
            'unit_price' => 118.00,
        ]);
        $warehouse = Warehouse::create(['name' => 'Almacén Web', 'code' => 'ALM-WEB', 'is_default' => true, 'is_active' => true]);
        $manager->disconnect();

        // 1. Receive stock via Purchases module (10 units)
        $sup = $this->actingAs($user)->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$company->slug}/purchases/suppliers", ['document_type' => 'ruc', 'name' => 'Importadora Audio S.A.C.'])
            ->assertCreated();

        $po = $this->actingAs($user)->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$company->slug}/purchases/orders", [
                'supplier_id' => $sup->json('supplier.id'),
                'warehouse_id' => $warehouse->id,
                'items' => [['product_id' => $product->id, 'quantity' => 10, 'unit_cost' => 60.00]],
            ])->assertCreated();

        $poId = $po->json('order.id');
        $poItemId = $po->json('order.items.0.id');

        $this->actingAs($user)->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$company->slug}/purchases/orders/{$poId}/approve")
            ->assertOk();

        $this->actingAs($user)->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$company->slug}/purchases/orders/{$poId}/receipts", [
                'items' => [['purchase_order_item_id' => $poItemId, 'received_quantity' => 10]],
            ])->assertCreated();

        // 2. Generate Storefront API Key
        $keyResp = $this->actingAs($user)->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$company->slug}/integrations/storefront/keys", [
                'name' => 'Tienda Externa Principal',
                'default_warehouse_id' => $warehouse->id,
                'default_price_list_id' => $priceList->id,
            ])->assertCreated();

        $token = $keyResp->json('plain_token');
        expect($token)->toStartWith('rec_sf_');

        // 3. External Storefront fetches products & stock
        $productsResp = $this->withToken($token)->getJson('/api/v1/storefront/products?in_stock=1');
        $productsResp->assertOk()
            ->assertJsonPath('count', 1)
            ->assertJsonPath('data.0.sku', 'AUR-BT5')
            ->assertJsonPath('data.0.effective_price', 118)
            ->assertJsonPath('data.0.available_stock', 10);

        $stockResp = $this->withToken($token)->getJson('/api/v1/storefront/stock?skus=AUR-BT5');
        $stockResp->assertOk()
            ->assertJsonPath('data.0.available_stock', 10);

        // 4. External Storefront submits online order (2 units)
        $orderPayload = [
            'external_reference' => 'WEB-ORD-2026-0001',
            'payment_method' => 'card',
            'customer' => [
                'document_type' => 'dni',
                'document_number' => '71234567',
                'name' => 'María Torres',
                'email' => 'maria@example.com',
            ],
            'items' => [
                ['sku' => 'AUR-BT5', 'quantity' => 2],
            ],
        ];

        $orderResp = $this->withToken($token)->postJson('/api/v1/storefront/orders', $orderPayload);
        $orderResp->assertCreated()
            ->assertJsonPath('idempotent_replay', false)
            ->assertJsonPath('data.source_channel', 'storefront_api')
            ->assertJsonPath('data.stock_deducted', true);

        $salesOrderId = $orderResp->json('data.order_id');

        // 5. Idempotent replay with same external_reference -> HTTP 200, same order, NO double stock deduction
        $replayResp = $this->withToken($token)->postJson('/api/v1/storefront/orders', $orderPayload);
        $replayResp->assertOk()
            ->assertJsonPath('idempotent_replay', true)
            ->assertJsonPath('data.order_id', $salesOrderId);

        // Verify stock is 8.0 (10 - 2)
        $this->withToken($token)->getJson('/api/v1/storefront/stock?skus=AUR-BT5')
            ->assertOk()
            ->assertJsonPath('data.0.available_stock', 8);

        // 6. Issue electronic Boleta (03) for the online order
        $this->actingAs($user)->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$company->slug}/billing/orders/{$salesOrderId}/issue", [
                'document_type' => '03',
            ])->assertCreated()
            ->assertJsonPath('document.status', 'accepted');

        // 7. Storefront queries order status and sees the electronic Boleta
        $this->withToken($token)->getJson('/api/v1/storefront/orders/WEB-ORD-2026-0001')
            ->assertOk()
            ->assertJsonPath('data.electronic_document.full_number', 'B001-00000001');

        // 8. Verify global Kardex mathematical consistency
        $manager->connect($company);
        expect((float) ProductStock::where('product_id', $product->id)->value('current_quantity'))->toBe(8.0)
            ->and(app(InventoryStockService::class)->verifyConsistency()['is_consistent'])->toBeTrue();
        $manager->disconnect();
    });

    test('blocks unauthorized, unlicensed, and grace-period storefront mutations and syncs IAM role templates', function () use (&$cleanupCompanies) {
        // Invalid token -> 401
        $this->withToken('rec_sf_invalid_token_12345')
            ->getJson('/api/v1/storefront/products')
            ->assertStatus(401);

        // Company with license in grace period (read-only)
        $setup = createStorefrontTestCompany('grace', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];
        $license = $setup['license'];

        $keyResp = $this->actingAs($user)->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$company->slug}/integrations/storefront/keys", ['name' => 'Key Grace'])
            ->assertCreated();
        $token = $keyResp->json('plain_token');

        // Put license in grace period
        $license->update([
            'starts_at' => now()->subDays(10),
            'expires_at' => now()->subDays(2),
            'grace_period_days' => 10,
        ]);

        // GET allowed during grace period, POST blocked (403)
        $this->withToken($token)->getJson('/api/v1/storefront/products')->assertOk();
        $this->withToken($token)->postJson('/api/v1/storefront/orders', [
            'external_reference' => 'ORD-GRACE-1',
            'customer' => ['name' => 'Test'],
            'items' => [['sku' => 'X', 'quantity' => 1]],
        ])->assertStatus(403);

        // Verify RoleTemplateSyncService propagates missing permissions idempotently
        $role = $setup['role'];
        $storefrontPerm = Permission::where('slug', 'storefront.api.manage')->firstOrFail();
        $role->permissions()->detach($storefrontPerm->id);

        $syncResult = app(RoleTemplateSyncService::class)->sync($company);
        expect($syncResult['roles_synced'])->toBeGreaterThanOrEqual(1)
            ->and($role->fresh()->permissions()->where('slug', 'storefront.api.manage')->exists())->toBeTrue();
    });

    test('exposes images, presentations, category tree, brands, pagination, service availability, and key rotation', function () use (&$cleanupCompanies) {
        Storage::fake('public');

        $setup = createStorefrontTestCompany('catalog-sync', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);

        $parentCat = Category::create(['name' => 'Tecnología', 'sort_order' => 1, 'is_active' => true]);
        $childCat = Category::create(['name' => 'Accesorios', 'parent_id' => $parentCat->id, 'sort_order' => 1, 'is_active' => true]);
        $brand = Brand::create(['name' => 'Sony', 'slug' => 'sony', 'is_active' => true]);

        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $packUnit = UnitOfMeasure::create(['code' => 'BX', 'name' => 'Caja', 'is_active' => true]);
        $priceList = PriceList::create(['name' => 'Web PEN', 'code' => 'WEB', 'currency_code' => 'PEN', 'is_default' => true, 'is_active' => true]);
        $inactiveWarehouse = Warehouse::create(['name' => 'Inactivo', 'code' => 'ALM-INA', 'is_default' => false, 'is_active' => false]);
        $warehouse = Warehouse::create(['name' => 'Web Central', 'code' => 'ALM-WEB', 'is_default' => true, 'is_active' => true]);

        $product = Product::create([
            'sku' => 'CAM-SONY',
            'name' => 'Cámara Mirrorless',
            'category_id' => $childCat->id,
            'brand_id' => $brand->id,
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        ProductPrice::create(['product_id' => $product->id, 'price_list_id' => $priceList->id, 'min_quantity' => 1, 'unit_price' => 2500.00]);
        ProductImage::create(['product_id' => $product->id, 'file_path' => 'products/cam.jpg', 'file_name' => 'cam.jpg', 'is_primary' => true, 'sort_order' => 1]);
        ProductPresentation::create(['product_id' => $product->id, 'unit_of_measure_id' => $packUnit->id, 'name' => 'Kit 2 Unidades', 'conversion_factor' => 2, 'unit_price' => 4800.00, 'is_active' => true]);
        app(InventoryStockService::class)->recordMovement($product, $warehouse, StockMovementType::Initial, 5.0, $user);

        // Digital/service item (0 physical stock, should still appear with in_stock=1)
        $service = Product::create([
            'sku' => 'SRV-SETUP',
            'name' => 'Configuración Remota',
            'category_id' => $childCat->id,
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Service,
            'is_active' => true,
        ]);
        ProductPrice::create(['product_id' => $service->id, 'price_list_id' => $priceList->id, 'min_quantity' => 1, 'unit_price' => 99.00]);
        $manager->disconnect();

        // Inactive warehouse rejected on key creation
        $this->actingAs($user)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$company->slug}/integrations/storefront/keys", [
                'name' => 'Bad Wh Key',
                'default_warehouse_id' => $inactiveWarehouse->id,
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['default_warehouse_id']);

        $keyResp = $this->actingAs($user)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$company->slug}/integrations/storefront/keys", [
                'name' => 'Tienda Omnicanal',
                'default_warehouse_id' => $warehouse->id,
                'default_price_list_id' => $priceList->id,
            ])->assertCreated();

        $keyId = $keyResp->json('api_key.id');
        $oldToken = $keyResp->json('plain_token');

        // Products listing with in_stock=1 returns both physical stocked item + service, with images & presentations
        $prodList = $this->withToken($oldToken)
            ->getJson("/api/v1/storefront/products?in_stock=1&brand_id={$brand->id}")
            ->assertOk()
            ->assertJsonPath('count', 1)
            ->assertJsonPath('data.0.sku', 'CAM-SONY')
            ->assertJsonPath('data.0.currency_code', 'PEN')
            ->assertJsonPath('data.0.brand.slug', 'sony')
            ->assertJsonCount(1, 'data.0.images')
            ->assertJsonCount(1, 'data.0.presentations');

        expect($prodList->json('data.0.primary_image_url'))->toContain('products/cam.jpg');

        // Pagination works and in_stock=1 includes ItemType::Service
        $this->withToken($oldToken)
            ->getJson('/api/v1/storefront/products?in_stock=1&per_page=1&page=1')
            ->assertOk()
            ->assertJsonPath('count', 1)
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.last_page', 2);

        // Categories tree & brands endpoints
        $this->withToken($oldToken)
            ->getJson('/api/v1/storefront/categories')
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Tecnología')
            ->assertJsonPath('data.0.children.0.name', 'Accesorios')
            ->assertJsonPath('data.0.children.0.products_count', 2);

        $this->withToken($oldToken)
            ->getJson('/api/v1/storefront/brands')
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Sony')
            ->assertJsonPath('data.0.products_count', 1);

        // Key rotation invalidates old token and activates new token
        $rotateResp = $this->actingAs($user)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$company->slug}/integrations/storefront/keys/{$keyId}/rotate")
            ->assertOk();

        $newToken = $rotateResp->json('plain_token');
        expect($newToken)->not->toBe($oldToken);

        $this->withToken($oldToken)->getJson('/api/v1/storefront/products')->assertStatus(401);
        $this->withToken($newToken)->getJson('/api/v1/storefront/products/CAM-SONY')
            ->assertOk()
            ->assertJsonPath('data.sku', 'CAM-SONY')
            ->assertJsonCount(1, 'data.images');

        // Store an order and verify admin index shows online_orders + enriched showOrder API
        $this->withToken($newToken)->postJson('/api/v1/storefront/orders', [
            'external_reference' => 'WEB-ROT-001',
            'customer' => ['name' => 'Carlos Ruiz', 'document_type' => 'dni', 'document_number' => '44556677'],
            'items' => [['sku' => 'CAM-SONY', 'quantity' => 1]],
        ])->assertCreated();

        $this->withToken($newToken)
            ->getJson('/api/v1/storefront/orders/WEB-ROT-001')
            ->assertOk()
            ->assertJsonPath('data.items.0.sku', 'CAM-SONY')
            ->assertJsonPath('data.customer.name', 'Carlos Ruiz');

        $this->actingAs($user)
            ->withSession(['auth.2fa_passed' => true])
            ->getJson("/app/{$company->slug}/integrations/storefront")
            ->assertOk()
            ->assertJsonPath('company.currency.code', 'PEN')
            ->assertJsonPath('stats.online_orders_count', 1)
            ->assertJsonPath('online_orders.0.external_reference', 'WEB-ROT-001');
    });
});
