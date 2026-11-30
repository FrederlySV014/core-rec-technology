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
use App\Modules\Companies\Models\CompanyLocation;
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
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Str;

describe('Physical Warehouses, Stock by Location and Kardex (Phase 17)', function () {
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

    function setupInventoryModuleAndPermissions(): array
    {
        $inventoryModule = Module::firstOrCreate(
            ['slug' => 'inventory'],
            ['name' => 'Inventario y Almacenes', 'is_core' => false, 'status' => 'active']
        );

        $stockViewPerm = Permission::firstOrCreate(
            ['slug' => 'inventory.stock.view'],
            ['scope' => PermissionScope::Company, 'module_id' => $inventoryModule->id, 'name' => 'Ver Stock y Kardex']
        );

        $stockAdjustPerm = Permission::firstOrCreate(
            ['slug' => 'inventory.stock.adjust'],
            ['scope' => PermissionScope::Company, 'module_id' => $inventoryModule->id, 'name' => 'Ajustar Inventario']
        );

        $warehousesManagePerm = Permission::firstOrCreate(
            ['slug' => 'inventory.warehouses.manage'],
            ['scope' => PermissionScope::Company, 'module_id' => $inventoryModule->id, 'name' => 'Gestionar Almacenes']
        );

        return [
            'module' => $inventoryModule,
            'stock_view' => $stockViewPerm,
            'stock_adjust' => $stockAdjustPerm,
            'warehouses_manage' => $warehousesManagePerm,
        ];
    }

    function createInventoryTestCompany(string $suffix, array &$cleanupList, bool $provision = true, array $rolePermissions = []): array
    {
        $perms = setupInventoryModuleAndPermissions();

        $unique = Str::lower(Str::random(6));
        $company = Company::create([
            'legal_name' => "Inventory Co {$suffix} {$unique} S.A.C.",
            'trade_name' => "Inventory {$suffix}",
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20'.rand(100000000, 999999999),
            'slug' => "inventory-{$suffix}-{$unique}",
            'contact_email' => "inventory.{$suffix}.{$unique}@example.com",
            'administrative_status' => CompanyStatus::Active,
            'technical_provisioning_status' => ProvisioningStatus::Pending,
        ]);

        $cleanupList[] = $company;

        $license = License::create([
            'company_id' => $company->id,
            'license_key' => 'LIC-INV-'.Str::upper(Str::random(10)),
            'plan_name' => 'Plan Empresarial Pro',
            'max_users' => 15,
            'starts_at' => now()->subDay(),
            'expires_at' => now()->addYear(),
            'grace_period_days' => 15,
            'administrative_status' => LicenseAdministrativeStatus::Active,
        ]);

        $license->modules()->sync([$perms['module']->id]);

        $role = CompanyRole::create([
            'company_id' => $company->id,
            'name' => 'Custom Inventory Role',
            'slug' => 'custom_inventory_role',
            'is_system' => false,
        ]);

        $permissionIds = [];
        foreach ($rolePermissions as $permKey) {
            if (isset($perms[$permKey])) {
                $permissionIds[] = $perms[$permKey]->id;
            }
        }
        $role->permissions()->sync($permissionIds);

        if ($provision) {
            $provisioner = app(TenantProvisioningService::class);
            try {
                $provisioner->dropTenantDatabase($company);
            } catch (Throwable) {
            }
            $provisioner->provision($company);
            $company->refresh();
        }

        return [
            'company' => $company,
            'license' => $license,
            'role' => $role,
            'permissions' => $perms,
        ];
    }

    function createInventoryActiveUser(): User
    {
        return User::factory()->create([
            'status' => UserStatus::Active,
            'two_factor_secret' => encrypt('JBSWY3DPEHPK3PXP'),
            'two_factor_confirmed_at' => now(),
        ]);
    }

    function assignInventoryMembership(Company $company, User $user, CompanyRole $role): Membership
    {
        $membership = Membership::create([
            'company_id' => $company->id,
            'user_id' => $user->id,
            'status' => MembershipStatus::Active,
            'is_owner' => false,
        ]);
        $membership->assignRole($role);

        return $membership;
    }

    test('can create, update, set status, set default and delete warehouses', function () use (&$cleanupCompanies) {
        $setup = createInventoryTestCompany('wh-crud', $cleanupCompanies, true, ['stock_view', 'warehouses_manage']);
        $user = createInventoryActiveUser();
        assignInventoryMembership($setup['company'], $user, $setup['role']);

        // 1. First warehouse -> automatically marked as default
        $resp1 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$setup['company']->slug}/inventory/warehouses", [
                'name' => 'Almacén Central Lima',
                'code' => 'ALM-CENTRAL',
                'address' => 'Av. Argentina 1234, Callao',
            ]);

        $resp1->assertStatus(201);
        $wh1Id = $resp1->json('warehouse.id');
        expect($resp1->json('warehouse.is_default'))->toBeTrue();

        // 2. Second warehouse -> not default
        $resp2 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$setup['company']->slug}/inventory/warehouses", [
                'name' => 'Tienda Miraflores',
                'code' => 'TIENDA-MIRA',
                'address' => 'Av. Larco 555',
            ]);

        $resp2->assertStatus(201);
        $wh2Id = $resp2->json('warehouse.id');
        expect($resp2->json('warehouse.is_default'))->toBeFalse();

        // 3. Set second warehouse as default -> demotes first warehouse
        $resp3 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$setup['company']->slug}/inventory/warehouses/{$wh2Id}/default");

        $resp3->assertOk();
        expect($resp3->json('warehouse.is_default'))->toBeTrue();

        $manager = app(TenantConnectionManager::class);
        $manager->connect($setup['company']);
        $dbWh1 = Warehouse::find($wh1Id);
        $dbWh2 = Warehouse::find($wh2Id);
        expect($dbWh1->is_default)->toBeFalse()
            ->and($dbWh2->is_default)->toBeTrue();
        $manager->disconnect();

        // 4. Update warehouse details
        $resp4 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->putJson("/app/{$setup['company']->slug}/inventory/warehouses/{$wh1Id}", [
                'name' => 'Depósito Central Callao Actualizado',
                'code' => 'ALM-CENTRAL',
                'address' => 'Av. Faucett 888',
            ]);
        $resp4->assertOk();
        expect($resp4->json('warehouse.name'))->toBe('Depósito Central Callao Actualizado');

        // 5. Cannot deactivate default warehouse
        $resp5 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->patchJson("/app/{$setup['company']->slug}/inventory/warehouses/{$wh2Id}/status", [
                'is_active' => false,
            ]);
        $resp5->assertStatus(422)
            ->assertJsonValidationErrors(['is_active']);

        // 6. Delete non-default warehouse without stock
        $resp6 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->deleteJson("/app/{$setup['company']->slug}/inventory/warehouses/{$wh1Id}");
        $resp6->assertOk();

        $manager->connect($setup['company']);
        expect(Warehouse::find($wh1Id))->toBeNull();
        $manager->disconnect();
    });

    test('can record initial stock, adjustments and prevents negative stock', function () use (&$cleanupCompanies) {
        $setup = createInventoryTestCompany('stock-adj', $cleanupCompanies, true, ['stock_view', 'stock_adjust', 'warehouses_manage']);
        $user = createInventoryActiveUser();
        assignInventoryMembership($setup['company'], $user, $setup['role']);

        $manager = app(TenantConnectionManager::class);
        $manager->connect($setup['company']);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'TECLADO-RGB',
            'name' => 'Teclado Mecánico RGB',
            'cost_price' => 45.00,
            'unit_of_measure_id' => $unit->id,
            'is_active' => true,
        ]);
        $warehouse = Warehouse::create([
            'name' => 'Almacén Principal',
            'code' => 'ALM-01',
            'is_default' => true,
            'is_active' => true,
        ]);
        $manager->disconnect();

        // 1. Initial stock of 50 units
        $resp1 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$setup['company']->slug}/inventory/adjust", [
                'product_id' => $product->id,
                'warehouse_id' => $warehouse->id,
                'type' => 'initial',
                'quantity' => 50,
                'unit_cost' => 45.00,
                'notes' => 'Conteo inicial de inventario',
            ]);

        $resp1->assertStatus(201);
        expect((float) $resp1->json('movement.quantity'))->toBe(50.0)
            ->and((float) $resp1->json('movement.previous_quantity'))->toBe(0.0)
            ->and((float) $resp1->json('movement.new_quantity'))->toBe(50.0);

        // 2. Adjustment In of +20 units -> new quantity 70
        $resp2 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$setup['company']->slug}/inventory/adjust", [
                'product_id' => $product->id,
                'warehouse_id' => $warehouse->id,
                'type' => 'adjustment_in',
                'quantity' => 20,
                'notes' => 'Sobrante detectado en auditoría',
            ]);

        $resp2->assertStatus(201);
        expect((float) $resp2->json('movement.new_quantity'))->toBe(70.0);

        // 3. Adjustment Out of -15 units -> new quantity 55
        $resp3 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$setup['company']->slug}/inventory/adjust", [
                'product_id' => $product->id,
                'warehouse_id' => $warehouse->id,
                'type' => 'adjustment_out',
                'quantity' => 15,
                'notes' => 'Merma por embalaje dañado',
            ]);

        $resp3->assertStatus(201);
        expect((float) $resp3->json('movement.new_quantity'))->toBe(55.0);

        // 4. Negative stock rejection (request 100 when only 55 available)
        $resp4 = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$setup['company']->slug}/inventory/adjust", [
                'product_id' => $product->id,
                'warehouse_id' => $warehouse->id,
                'type' => 'adjustment_out',
                'quantity' => 100,
                'notes' => 'Ajuste excesivo',
            ]);

        $resp4->assertStatus(422)
            ->assertJsonValidationErrors(['quantity']);

        // 5. Verify Kardex query endpoint
        $kardexResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$setup['company']->slug}/inventory/kardex/{$product->id}");

        $kardexResp->assertOk();
        $movements = $kardexResp->json('movements');
        expect(count($movements))->toBe(3)
            ->and((float) $kardexResp->json('product.total_stock'))->toBe(55.0);
    });

    test('can transfer stock between two warehouses atomically', function () use (&$cleanupCompanies) {
        $setup = createInventoryTestCompany('transfer-test', $cleanupCompanies, true, ['stock_view', 'stock_adjust', 'warehouses_manage']);
        $user = createInventoryActiveUser();
        assignInventoryMembership($setup['company'], $user, $setup['role']);

        $manager = app(TenantConnectionManager::class);
        $manager->connect($setup['company']);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'MOUSE-WL',
            'name' => 'Mouse Inalámbrico 2.4G',
            'unit_of_measure_id' => $unit->id,
            'is_active' => true,
        ]);
        $whSource = Warehouse::create([
            'name' => 'Almacén Central',
            'code' => 'ALM-CENTRAL',
            'is_default' => true,
            'is_active' => true,
        ]);
        $whDest = Warehouse::create([
            'name' => 'Sucursal San Isidro',
            'code' => 'SUC-SI',
            'is_default' => false,
            'is_active' => true,
        ]);
        $manager->disconnect();

        // Seed 100 units in source warehouse
        $service = app(InventoryStockService::class);
        $manager->connect($setup['company']);
        $service->recordMovement($product, $whSource, StockMovementType::Initial, 100.0, $user);
        $manager->disconnect();

        // Execute transfer of 40 units from source to destination
        $manager->connect($setup['company']);
        $result = $service->transfer($product, $whSource, $whDest, 40.0, $user, 'Reabastecimiento de tienda');
        $manager->disconnect();

        expect($result['out']->type)->toBe(StockMovementType::TransferOut)
            ->and((float) $result['out']->new_quantity)->toBe(60.0)
            ->and($result['in']->type)->toBe(StockMovementType::TransferIn)
            ->and((float) $result['in']->new_quantity)->toBe(40.0);

        // Verify database stocks
        $manager->connect($setup['company']);
        $stockSource = ProductStock::where('product_id', $product->id)->where('warehouse_id', $whSource->id)->first();
        $stockDest = ProductStock::where('product_id', $product->id)->where('warehouse_id', $whDest->id)->first();
        expect((float) $stockSource->current_quantity)->toBe(60.0)
            ->and((float) $stockDest->current_quantity)->toBe(40.0)
            ->and($product->fresh()->total_stock)->toBe(100.0);
        $manager->disconnect();
    });

    test('multi-tenant database isolation for warehouses and stock between companies', function () use (&$cleanupCompanies) {
        $setupA = createInventoryTestCompany('iso-a', $cleanupCompanies, true, ['stock_view', 'stock_adjust', 'warehouses_manage']);
        $userA = createInventoryActiveUser();
        assignInventoryMembership($setupA['company'], $userA, $setupA['role']);

        $setupB = createInventoryTestCompany('iso-b', $cleanupCompanies, true, ['stock_view', 'stock_adjust', 'warehouses_manage']);
        $userB = createInventoryActiveUser();
        assignInventoryMembership($setupB['company'], $userB, $setupB['role']);

        // Create Warehouse in Company A with code ALM-ALPHA
        $this->actingAs($userA)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$setupA['company']->slug}/inventory/warehouses", [
                'name' => 'Depósito Alpha',
                'code' => 'ALM-ALPHA',
            ])->assertCreated();

        // Verify Company B cannot see Company A warehouse
        $indexB = $this->actingAs($userB)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$setupB['company']->slug}/inventory");
        $indexB->assertOk();
        $warehousesB = collect($indexB->json('warehouses'));
        expect($warehousesB->pluck('code')->all())->not->toContain('ALM-ALPHA');

        // Company B can independently create warehouse with code ALM-ALPHA without conflict
        $createB = $this->actingAs($userB)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$setupB['company']->slug}/inventory/warehouses", [
                'name' => 'Depósito Alpha en B',
                'code' => 'ALM-ALPHA',
            ]);
        $createB->assertCreated();
    });

    test('authorization and license enforcement on inventory stock operations', function () use (&$cleanupCompanies) {
        // User with only stock_view permission (cannot adjust or manage warehouses)
        $setup = createInventoryTestCompany('auth-test', $cleanupCompanies, true, ['stock_view']);
        $user = createInventoryActiveUser();
        assignInventoryMembership($setup['company'], $user, $setup['role']);

        $manager = app(TenantConnectionManager::class);
        $manager->connect($setup['company']);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'PROD-AUTH',
            'name' => 'Producto Auth',
            'unit_of_measure_id' => $unit->id,
            'is_active' => true,
        ]);
        $warehouse = Warehouse::create([
            'name' => 'Almacén Base',
            'code' => 'ALM-BASE',
            'is_default' => true,
            'is_active' => true,
        ]);
        $manager->disconnect();

        // 1. Can view inventory
        $viewResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$setup['company']->slug}/inventory");
        $viewResp->assertOk();

        // 2. Cannot adjust stock -> 403 Forbidden
        $adjResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$setup['company']->slug}/inventory/adjust", [
                'product_id' => $product->id,
                'warehouse_id' => $warehouse->id,
                'type' => 'initial',
                'quantity' => 10,
            ]);
        $adjResp->assertStatus(403);

        // 3. Cannot create warehouses -> 403 Forbidden
        $whResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$setup['company']->slug}/inventory/warehouses", [
                'name' => 'Almacén No Autorizado',
                'code' => 'ALM-NOAUTH',
            ]);
        $whResp->assertStatus(403);
    });

    test('prevents deleting a warehouse with Kardex history even at zero stock and enforces default invariants on update', function () use (&$cleanupCompanies) {
        $setup = createInventoryTestCompany('wh-protect', $cleanupCompanies, true, ['stock_view', 'stock_adjust', 'warehouses_manage']);
        $user = createInventoryActiveUser();
        assignInventoryMembership($setup['company'], $user, $setup['role']);

        $manager = app(TenantConnectionManager::class);
        $manager->connect($setup['company']);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'PROD-HIST',
            'name' => 'Producto con Historial',
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $whMain = Warehouse::create([
            'name' => 'Almacén Principal',
            'code' => 'ALM-PRI',
            'is_default' => true,
            'is_active' => true,
        ]);
        $whSec = Warehouse::create([
            'name' => 'Almacén Temporal',
            'code' => 'ALM-TMP',
            'is_default' => false,
            'is_active' => true,
        ]);
        $service = app(InventoryStockService::class);
        $service->recordMovement($product, $whSec, StockMovementType::Initial, 10.0, $user);
        $service->recordMovement($product, $whSec, StockMovementType::AdjustmentOut, 10.0, $user);
        $manager->disconnect();

        // 1. Default warehouse cannot be deactivated or unmarked via update
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->putJson("/app/{$setup['company']->slug}/inventory/warehouses/{$whMain->id}", [
                'name' => 'Almacén Principal',
                'code' => 'ALM-PRI',
                'is_active' => false,
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['is_active']);

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->putJson("/app/{$setup['company']->slug}/inventory/warehouses/{$whMain->id}", [
                'name' => 'Almacén Principal',
                'code' => 'ALM-PRI',
                'is_default' => false,
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['is_default']);

        // 2. Secondary warehouse has 0 stock now, but has 2 historical Kardex movements -> delete rejected & Kardex preserved
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->deleteJson("/app/{$setup['company']->slug}/inventory/warehouses/{$whSec->id}")
            ->assertStatus(422)
            ->assertJsonValidationErrors(['warehouse']);

        $manager->connect($setup['company']);
        expect(Warehouse::find($whSec->id))->not->toBeNull()
            ->and(StockMovement::where('warehouse_id', $whSec->id)->count())->toBe(2);
        $manager->disconnect();
    });

    test('bootstraps default warehouse idempotently from primary company location', function () use (&$cleanupCompanies) {
        $setup = createInventoryTestCompany('bootstrap-wh', $cleanupCompanies, true, ['stock_view', 'warehouses_manage']);
        $user = createInventoryActiveUser();
        assignInventoryMembership($setup['company'], $user, $setup['role']);

        CompanyLocation::create([
            'company_id' => $setup['company']->id,
            'name' => 'Sede Surco',
            'code' => 'SURCO-01',
            'address' => 'Av. Benavides 4500',
            'is_primary' => true,
            'is_active' => true,
        ]);

        // First call creates default warehouse from primary location
        $first = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$setup['company']->slug}/inventory/bootstrap-default-warehouse");

        $first->assertCreated()
            ->assertJsonPath('created', true)
            ->assertJsonPath('warehouse.code', 'ALM-SURCO-01')
            ->assertJsonPath('warehouse.is_default', true);

        // Second call is idempotent
        $second = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$setup['company']->slug}/inventory/bootstrap-default-warehouse");

        $second->assertOk()
            ->assertJsonPath('created', false);

        $manager = app(TenantConnectionManager::class);
        $manager->connect($setup['company']);
        expect(Warehouse::count())->toBe(1);
        $manager->disconnect();
    });
});
