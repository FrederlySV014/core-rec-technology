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
use App\Modules\Inventory\Enums\InventoryCountStatus;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\InventoryCount;
use App\Modules\Inventory\Models\ProductStock;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\InventoryStockService;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Services\TenantProvisioningService;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Str;

describe('Advanced Inventory: Returns, Physical Counts, Alerts & Consistency (Phase 20)', function () {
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

    function createAdvancedInventoryCompany(string $suffix, array &$cleanupList, array $rolePermissions = ['stock_view', 'stock_adjust', 'warehouses_manage']): array
    {
        $inventoryModule = Module::firstOrCreate(
            ['slug' => 'inventory'],
            ['name' => 'Inventario y Almacenes', 'is_core' => false, 'status' => 'active']
        );

        $perms = [
            'module' => $inventoryModule,
            'stock_view' => Permission::firstOrCreate(
                ['slug' => 'inventory.stock.view'],
                ['scope' => PermissionScope::Company, 'module_id' => $inventoryModule->id, 'name' => 'Ver Stock y Kardex']
            ),
            'stock_adjust' => Permission::firstOrCreate(
                ['slug' => 'inventory.stock.adjust'],
                ['scope' => PermissionScope::Company, 'module_id' => $inventoryModule->id, 'name' => 'Ajustar Inventario']
            ),
            'warehouses_manage' => Permission::firstOrCreate(
                ['slug' => 'inventory.warehouses.manage'],
                ['scope' => PermissionScope::Company, 'module_id' => $inventoryModule->id, 'name' => 'Gestionar Almacenes']
            ),
        ];

        $unique = Str::lower(Str::random(6));
        $company = Company::create([
            'legal_name' => "Adv Inv {$suffix} {$unique} S.A.C.",
            'trade_name' => "AdvInv {$suffix}",
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20'.rand(100000000, 999999999),
            'slug' => "adv-inv-{$suffix}-{$unique}",
            'contact_email' => "advinv.{$suffix}.{$unique}@example.com",
            'administrative_status' => CompanyStatus::Active,
            'technical_provisioning_status' => ProvisioningStatus::Pending,
        ]);

        $cleanupList[] = $company;

        $license = License::create([
            'company_id' => $company->id,
            'license_key' => 'LIC-ADVINV-'.Str::upper(Str::random(8)),
            'plan_name' => 'Plan Empresarial Pro',
            'max_users' => 15,
            'starts_at' => now()->subDay(),
            'expires_at' => now()->addYear(),
            'grace_period_days' => 15,
            'administrative_status' => LicenseAdministrativeStatus::Active,
        ]);

        $license->modules()->sync([$inventoryModule->id]);

        $role = CompanyRole::create([
            'company_id' => $company->id,
            'name' => 'Advanced Inventory Role',
            'slug' => 'adv_inventory_role',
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

        return [
            'company' => $company,
            'user' => $user,
            'role' => $role,
        ];
    }

    test('can record customer and supplier returns and enforces stock availability', function () use (&$cleanupCompanies) {
        $setup = createAdvancedInventoryCompany('returns', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'MON-24',
            'name' => 'Monitor 24 Pulgadas',
            'cost_price' => 350.00,
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $warehouse = Warehouse::create([
            'name' => 'Almacén Principal',
            'code' => 'ALM-01',
            'is_default' => true,
            'is_active' => true,
        ]);
        $manager->disconnect();

        // 1. Seed 10 units
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/adjust", [
                'product_id' => $product->id,
                'warehouse_id' => $warehouse->id,
                'type' => 'initial',
                'quantity' => 10,
                'notes' => 'Stock inicial',
            ])->assertCreated();

        // 2. Customer return (+3 units -> 13)
        $returnInResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/adjust", [
                'product_id' => $product->id,
                'warehouse_id' => $warehouse->id,
                'type' => 'return_in',
                'quantity' => 3,
                'notes' => 'Devolución de cliente por cambio de modelo',
            ]);

        $returnInResp->assertCreated();
        expect((float) $returnInResp->json('movement.new_quantity'))->toBe(13.0)
            ->and($returnInResp->json('movement.reference_type'))->toBe('customer_return');

        // 3. Supplier return (-5 units -> 8)
        $returnOutResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/adjust", [
                'product_id' => $product->id,
                'warehouse_id' => $warehouse->id,
                'type' => 'return_out',
                'quantity' => 5,
                'notes' => 'Devolución a proveedor por lote defectuoso',
            ]);

        $returnOutResp->assertCreated();
        expect((float) $returnOutResp->json('movement.new_quantity'))->toBe(8.0)
            ->and($returnOutResp->json('movement.reference_type'))->toBe('supplier_return');

        // 4. Excessive supplier return rejected
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/adjust", [
                'product_id' => $product->id,
                'warehouse_id' => $warehouse->id,
                'type' => 'return_out',
                'quantity' => 20,
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['quantity']);
    });

    test('can transfer stock via HTTP endpoint and configure alert thresholds', function () use (&$cleanupCompanies) {
        $setup = createAdvancedInventoryCompany('transfer-alerts', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'CAB-HDMI',
            'name' => 'Cable HDMI 2m',
            'cost_price' => 15.00,
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $wh1 = Warehouse::create(['name' => 'Central', 'code' => 'ALM-C', 'is_default' => true, 'is_active' => true]);
        $wh2 = Warehouse::create(['name' => 'Tienda', 'code' => 'TND-1', 'is_default' => false, 'is_active' => true]);
        app(InventoryStockService::class)->recordMovement($product, $wh1, StockMovementType::Initial, 50.0, $user);
        $manager->disconnect();

        // 1. Transfer 45 units from Central -> Tienda (Central=5, Tienda=45)
        $transferResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/transfer", [
                'product_id' => $product->id,
                'source_warehouse_id' => $wh1->id,
                'destination_warehouse_id' => $wh2->id,
                'quantity' => 45,
                'notes' => 'Reposición de tienda',
            ]);

        $transferResp->assertCreated();
        expect((float) $transferResp->json('movements.out.new_quantity'))->toBe(5.0)
            ->and((float) $transferResp->json('movements.in.new_quantity'))->toBe(45.0);

        // 2. Configure thresholds: Central min=10 (triggers low_stock), Tienda max=30 (triggers over_stock)
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/thresholds", [
                'product_id' => $product->id,
                'warehouse_id' => $wh1->id,
                'min_quantity' => 10,
                'max_quantity' => 100,
            ])->assertOk()
            ->assertJsonPath('stock.alert_level', 'low_stock');

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/thresholds", [
                'product_id' => $product->id,
                'warehouse_id' => $wh2->id,
                'min_quantity' => 5,
                'max_quantity' => 30,
            ])->assertOk()
            ->assertJsonPath('stock.alert_level', 'over_stock');

        // 3. Invalid threshold (max < min) rejected
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/thresholds", [
                'product_id' => $product->id,
                'warehouse_id' => $wh2->id,
                'min_quantity' => 50,
                'max_quantity' => 20,
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['max_quantity']);

        // 4. Verify alerts appear in index payload
        $indexResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/inventory");

        $indexResp->assertOk();
        $alerts = collect($indexResp->json('alerts'));
        expect($alerts->pluck('alert_level')->all())->toContain('low_stock', 'over_stock')
            ->and($indexResp->json('stats.low_stock_count'))->toBe(1)
            ->and($indexResp->json('stats.over_stock_count'))->toBe(1);
    });

    test('executes full physical inventory count lifecycle and reconciles Kardex differences', function () use (&$cleanupCompanies) {
        $setup = createAdvancedInventoryCompany('counts', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $prodSurplus = Product::create([
            'sku' => 'ITEM-SURPLUS',
            'name' => 'Producto Sobrante',
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $prodShortage = Product::create([
            'sku' => 'ITEM-SHORT',
            'name' => 'Producto Faltante',
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $prodExact = Product::create([
            'sku' => 'ITEM-EXACT',
            'name' => 'Producto Exacto',
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $warehouse = Warehouse::create(['name' => 'Almacén Conteo', 'code' => 'ALM-CF', 'is_default' => true, 'is_active' => true]);

        $stockService = app(InventoryStockService::class);
        $stockService->recordMovement($prodSurplus, $warehouse, StockMovementType::Initial, 20.0, $user);
        $stockService->recordMovement($prodShortage, $warehouse, StockMovementType::Initial, 30.0, $user);
        $stockService->recordMovement($prodExact, $warehouse, StockMovementType::Initial, 15.0, $user);
        $manager->disconnect();

        // 1. Start physical count
        $startResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/counts", [
                'warehouse_id' => $warehouse->id,
                'notes' => 'Inventario físico trimestral',
            ]);

        $startResp->assertCreated();
        $countId = $startResp->json('count.id');
        expect($startResp->json('count.count_number'))->toBe('CF-000001')
            ->and($startResp->json('count.status'))->toBe('in_progress')
            ->and(count($startResp->json('count.items')))->toBe(3);

        // 2. Cannot complete before counting all items
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/counts/{$countId}/complete")
            ->assertStatus(422)
            ->assertJsonValidationErrors(['items']);

        // 3. Record physical quantities (Surplus: 20->25 [+5], Shortage: 30->24 [-6], Exact: 15->15 [0])
        $updateResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->putJson("/app/{$company->slug}/inventory/counts/{$countId}/items", [
                'items' => [
                    ['product_id' => $prodSurplus->id, 'counted_quantity' => 25, 'notes' => '5 unidades halladas en anaquel B'],
                    ['product_id' => $prodShortage->id, 'counted_quantity' => 24, 'notes' => '6 unidades faltantes'],
                    ['product_id' => $prodExact->id, 'counted_quantity' => 15],
                ],
            ]);

        $updateResp->assertOk();

        // 4. Complete and reconcile physical count
        $completeResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/counts/{$countId}/complete");

        $completeResp->assertOk();
        expect($completeResp->json('count.status'))->toBe('completed');

        // 5. Verify resulting stocks and Kardex movements
        $manager->connect($company);
        expect((float) ProductStock::where('product_id', $prodSurplus->id)->value('current_quantity'))->toBe(25.0)
            ->and((float) ProductStock::where('product_id', $prodShortage->id)->value('current_quantity'))->toBe(24.0)
            ->and((float) ProductStock::where('product_id', $prodExact->id)->value('current_quantity'))->toBe(15.0);

        $countMovements = StockMovement::where('reference_type', 'inventory_count')
            ->where('reference_id', $countId)
            ->get()
            ->keyBy('product_id');

        expect($countMovements->count())->toBe(2)
            ->and($countMovements[$prodSurplus->id]->type)->toBe(StockMovementType::CountIn)
            ->and((float) $countMovements[$prodSurplus->id]->quantity)->toBe(5.0)
            ->and($countMovements[$prodShortage->id]->type)->toBe(StockMovementType::CountOut)
            ->and((float) $countMovements[$prodShortage->id]->quantity)->toBe(6.0);
        $manager->disconnect();

        // 6. Cannot re-complete or cancel a completed count
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/counts/{$countId}/complete")
            ->assertStatus(422);

        // 7. Start a second count and cancel it without affecting stock
        $start2 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/counts", [
                'warehouse_id' => $warehouse->id,
                'product_ids' => [$prodExact->id],
            ])->assertCreated();

        $count2Id = $start2->json('count.id');
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/counts/{$count2Id}/cancel")
            ->assertOk()
            ->assertJsonPath('count.status', InventoryCountStatus::Cancelled->value);

        $manager->connect($company);
        expect(InventoryCount::find($count2Id)?->status)->toBe(InventoryCountStatus::Cancelled);
        $manager->disconnect();
    });

    test('verifies movement consistency across Kardex and detects tampered stock discrepancies', function () use (&$cleanupCompanies) {
        $setup = createAdvancedInventoryCompany('consistency', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'AUDIT-01',
            'name' => 'Producto Auditado',
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $wh1 = Warehouse::create(['name' => 'Almacén A', 'code' => 'ALM-A', 'is_default' => true, 'is_active' => true]);
        $wh2 = Warehouse::create(['name' => 'Almacén B', 'code' => 'ALM-B', 'is_default' => false, 'is_active' => true]);

        $service = app(InventoryStockService::class);
        $service->recordMovement($product, $wh1, StockMovementType::Initial, 100.0, $user);
        $service->recordMovement($product, $wh1, StockMovementType::AdjustmentOut, 10.0, $user);
        $service->recordReturn($product, $wh1, StockMovementType::ReturnIn, 5.0, $user);
        $service->transfer($product, $wh1, $wh2, 25.0, $user);
        $manager->disconnect();

        // 1. Verify global consistency is intact
        $checkOk = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/inventory/consistency");

        $checkOk->assertOk();
        expect($checkOk->json('consistency.is_consistent'))->toBeTrue()
            ->and($checkOk->json('consistency.checked_pairs'))->toBe(2)
            ->and($checkOk->json('consistency.checked_movements'))->toBe(5)
            ->and($checkOk->json('consistency.discrepancies'))->toBeEmpty();

        // 2. Verify Kardex filtering by warehouse and type
        $kardexFiltered = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/inventory/kardex/{$product->id}?warehouse_id={$wh1->id}&type=return_in");

        $kardexFiltered->assertOk();
        expect(count($kardexFiltered->json('movements')))->toBe(1)
            ->and($kardexFiltered->json('movements.0.type'))->toBe('return_in')
            ->and($kardexFiltered->json('consistency.is_consistent'))->toBeTrue();

        // 3. Simulate an out-of-band stock balance corruption and verify detection
        $manager->connect($company);
        ProductStock::where('product_id', $product->id)
            ->where('warehouse_id', $wh1->id)
            ->update(['current_quantity' => 999.0000]);
        $manager->disconnect();

        $checkFail = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/inventory/consistency");

        $checkFail->assertOk();
        expect($checkFail->json('consistency.is_consistent'))->toBeFalse()
            ->and($checkFail->json('consistency.discrepancies.0.issue'))->toBe('stock_balance_mismatch')
            ->and((float) $checkFail->json('consistency.discrepancies.0.expected_quantity'))->toBe(70.0)
            ->and((float) $checkFail->json('consistency.discrepancies.0.recorded_quantity'))->toBe(999.0);
    });

    test('enforces authorization on advanced inventory endpoints', function () use (&$cleanupCompanies) {
        $setup = createAdvancedInventoryCompany('auth-adv', $cleanupCompanies, ['stock_view']);
        $company = $setup['company'];
        $user = $setup['user'];

        // Can read consistency report
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/inventory/consistency")
            ->assertOk();

        // Cannot transfer, set thresholds, or start counts -> 403
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/transfer", [])
            ->assertStatus(403);

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/thresholds", [])
            ->assertStatus(403);

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/counts", [])
            ->assertStatus(403);
    });

    test('rejects stock operations on intangible service products and excludes them from inventory index', function () use (&$cleanupCompanies) {
        $setup = createAdvancedInventoryCompany('service-block', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $serviceUnit = UnitOfMeasure::create(['code' => 'ZZ', 'name' => 'Servicio', 'is_active' => true]);

        $physical = Product::create([
            'sku' => 'LAP-01',
            'name' => 'Laptop Corporativa',
            'cost_price' => 2000.00,
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $serviceProduct = Product::create([
            'sku' => 'SRV-INST',
            'name' => 'Servicio de Instalación',
            'unit_of_measure_id' => $serviceUnit->id,
            'item_type' => ItemType::Service,
            'is_active' => true,
        ]);

        $wh1 = Warehouse::create(['name' => 'Central', 'code' => 'ALM-1', 'is_default' => true, 'is_active' => true]);
        $wh2 = Warehouse::create(['name' => 'Sucursal', 'code' => 'ALM-2', 'is_default' => false, 'is_active' => true]);
        $manager->disconnect();

        // 1. Adjust, transfer and thresholds reject Service items with 422
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/adjust", [
                'product_id' => $serviceProduct->id,
                'warehouse_id' => $wh1->id,
                'type' => 'initial',
                'quantity' => 5,
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['product_id']);

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/transfer", [
                'product_id' => $serviceProduct->id,
                'source_warehouse_id' => $wh1->id,
                'destination_warehouse_id' => $wh2->id,
                'quantity' => 2,
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['product_id']);

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/thresholds", [
                'product_id' => $serviceProduct->id,
                'warehouse_id' => $wh1->id,
                'min_quantity' => 1,
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['product_id']);

        // 2. Inventory index excludes Service items, exposes currency & keeps global stats accurate during search
        $index = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/inventory");

        $index->assertOk()
            ->assertJsonPath('company.currency.code', 'PEN')
            ->assertJsonPath('stats.out_of_stock_count', 1);

        expect(collect($index->json('stock_items'))->pluck('sku')->all())->toBe(['LAP-01']);

        $filteredIndex = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/inventory?search=INEXISTENTE");

        $filteredIndex->assertOk()
            ->assertJsonPath('stats.out_of_stock_count', 1)
            ->assertJsonCount(0, 'stock_items');
    });

    test('blocks deleting a warehouse referenced by a physical inventory count and reports can_delete properly', function () use (&$cleanupCompanies) {
        $setup = createAdvancedInventoryCompany('wh-count-ref', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        Product::create([
            'sku' => 'PROD-CNT',
            'name' => 'Producto Contado',
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $whMain = Warehouse::create(['name' => 'Principal', 'code' => 'ALM-P', 'is_default' => true, 'is_active' => true]);
        $whSecondary = Warehouse::create(['name' => 'Anexo', 'code' => 'ALM-X', 'is_default' => false, 'is_active' => true]);
        $whClean = Warehouse::create(['name' => 'Limpio', 'code' => 'ALM-L', 'is_default' => false, 'is_active' => true]);
        $manager->disconnect();

        // Start a count on whSecondary (creates FK reference in inventory_counts without stock_movements)
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/inventory/counts", [
                'warehouse_id' => $whSecondary->id,
            ])->assertCreated();

        // Attempt to delete whSecondary -> 422 (no HTTP 500)
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->deleteJson("/app/{$company->slug}/inventory/warehouses/{$whSecondary->id}")
            ->assertStatus(422)
            ->assertJsonValidationErrors(['warehouse']);

        // Verify can_delete flags in index response
        $index = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/inventory")
            ->assertOk();

        $warehousesById = collect($index->json('warehouses'))->keyBy('id');
        expect($warehousesById[$whMain->id]['can_delete'])->toBeFalse()
            ->and($warehousesById[$whSecondary->id]['can_delete'])->toBeFalse()
            ->and($warehousesById[$whClean->id]['can_delete'])->toBeTrue();
    });
});
