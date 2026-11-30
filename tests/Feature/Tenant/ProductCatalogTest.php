<?php

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Models\RoleTemplate;
use App\Modules\Catalog\Enums\ItemType;
use App\Modules\Catalog\Enums\TaxClassification;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductImage;
use App\Modules\Catalog\Models\ProductPresentation;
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
use App\Modules\Tenancy\Exceptions\TenantContextException;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Illuminate\Database\QueryException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

describe('Commercial Product Catalog & Tenancy Adjustments (Phase 7)', function () {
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

    function setupCatalogModuleAndPermissions(): array
    {
        $inventoryModule = Module::firstOrCreate(
            ['slug' => 'inventory'],
            ['name' => 'Inventario y Almacenes', 'is_core' => false, 'status' => 'active']
        );

        $viewPerm = Permission::firstOrCreate(
            ['slug' => 'inventory.products.view'],
            ['scope' => PermissionScope::Company, 'module_id' => $inventoryModule->id, 'name' => 'Ver Catálogo']
        );

        $prodManagePerm = Permission::firstOrCreate(
            ['slug' => 'inventory.products.manage'],
            ['scope' => PermissionScope::Company, 'module_id' => $inventoryModule->id, 'name' => 'Administrar Productos']
        );

        $catManagePerm = Permission::firstOrCreate(
            ['slug' => 'inventory.categories.manage'],
            ['scope' => PermissionScope::Company, 'module_id' => $inventoryModule->id, 'name' => 'Administrar Categorías']
        );

        $unitManagePerm = Permission::firstOrCreate(
            ['slug' => 'inventory.units.manage'],
            ['scope' => PermissionScope::Company, 'module_id' => $inventoryModule->id, 'name' => 'Administrar Unidades']
        );

        $brandManagePerm = Permission::firstOrCreate(
            ['slug' => 'inventory.brands.manage'],
            ['scope' => PermissionScope::Company, 'module_id' => $inventoryModule->id, 'name' => 'Administrar Marcas']
        );

        $priceManagePerm = Permission::firstOrCreate(
            ['slug' => 'inventory.prices.manage'],
            ['scope' => PermissionScope::Company, 'module_id' => $inventoryModule->id, 'name' => 'Administrar Listas de Precios']
        );

        return [
            'module' => $inventoryModule,
            'view' => $viewPerm,
            'prod_manage' => $prodManagePerm,
            'cat_manage' => $catManagePerm,
            'brand_manage' => $brandManagePerm,
            'price_manage' => $priceManagePerm,
            'unit_manage' => $unitManagePerm,
        ];
    }

    function createCatalogTestCompany(string $suffix, array &$cleanupList, bool $provision = true, array $rolePermissions = []): array
    {
        $perms = setupCatalogModuleAndPermissions();

        $unique = Str::lower(Str::random(6));
        $company = Company::create([
            'legal_name' => "Catalog Co {$suffix} {$unique} S.A.C.",
            'trade_name' => "Catalog {$suffix}",
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20'.rand(100000000, 999999999),
            'slug' => "catalog-{$suffix}-{$unique}",
            'contact_email' => "catalog.{$suffix}.{$unique}@example.com",
            'administrative_status' => CompanyStatus::Active,
            'technical_provisioning_status' => ProvisioningStatus::Pending,
        ]);

        $cleanupList[] = $company;

        $license = License::create([
            'company_id' => $company->id,
            'license_key' => 'LIC-CAT-'.Str::upper(Str::random(10)),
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
            'name' => "Rol {$suffix}",
            'slug' => "rol-{$suffix}-{$unique}",
        ]);

        $permIds = [];
        foreach ($rolePermissions as $permSlug) {
            if (isset($perms[$permSlug])) {
                $permIds[] = $perms[$permSlug]->id;
            } elseif ($p = Permission::where('slug', $permSlug)->first()) {
                $permIds[] = $p->id;
            }
        }
        $role->permissions()->sync($permIds);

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
            'perms' => $perms,
        ];
    }

    function createCatalogActiveUser(): User
    {
        return User::factory()->create([
            'status' => UserStatus::Active,
            'two_factor_secret' => encrypt('JBSWY3DPEHPK3PXP'),
            'two_factor_confirmed_at' => now(),
        ]);
    }

    function assignCatalogMembership(Company $company, User $user, CompanyRole $role): Membership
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

    // -------------------------------------------------------------
    // AJUSTE 1: PERMISOS EXPLÍCITOS (SIN AUTORIZACIÓN IMPLÍCITA)
    // -------------------------------------------------------------
    describe('1. Explicit Permissions Separation', function () use (&$cleanupCompanies) {
        test('user with only inventory.products.manage cannot manage categories or units', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('perm-prod-only', $cleanupCompanies, true, ['view', 'prod_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            // Can manage product
            // First we need an active unit in tenant DB
            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
            $manager->disconnect();

            $response = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'PROD-001',
                    'name' => 'Producto Prueba',
                    'unit_of_measure_id' => $unit->id,
                ]);
            $response->assertStatus(201);

            // Attempt to create a category -> 403 Forbidden!
            $catResponse = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/categories", [
                    'name' => 'Categoría No Autorizada',
                ]);
            $catResponse->assertStatus(403);

            // Attempt to create a unit -> 403 Forbidden!
            $unitResponse = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/units", [
                    'code' => 'KGM',
                    'name' => 'Kilogramo',
                ]);
            $unitResponse->assertStatus(403);
        });

        test('user with inventory.categories.manage can manage categories but cannot manage products or units', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('perm-cat-only', $cleanupCompanies, true, ['view', 'cat_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            // Can create category
            $catResponse = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/categories", [
                    'name' => 'Categoría Permitida',
                ]);
            $catResponse->assertStatus(201);

            // Cannot create unit
            $unitResponse = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/units", [
                    'code' => 'KGM',
                    'name' => 'Kilogramo',
                ]);
            $unitResponse->assertStatus(403);

            // Cannot create product
            $prodResponse = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'PROD-002',
                    'name' => 'Producto No Autorizado',
                    'unit_of_measure_id' => 1,
                ]);
            $prodResponse->assertStatus(403);
        });

        test('user with inventory.units.manage can manage units but cannot manage categories or products', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('perm-unit-only', $cleanupCompanies, true, ['view', 'unit_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            // Can create unit
            $unitResponse = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/units", [
                    'code' => 'MTR',
                    'name' => 'Metro',
                ]);
            $unitResponse->assertStatus(201);

            // Cannot create category
            $catResponse = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/categories", [
                    'name' => 'Categoría No Autorizada',
                ]);
            $catResponse->assertStatus(403);

            // Cannot create product
            $prodResponse = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'PROD-003',
                    'name' => 'Producto No Autorizado',
                    'unit_of_measure_id' => 1,
                ]);
            $prodResponse->assertStatus(403);
        });

        test('standard role template company_admin has explicit assignments to categories and units manage', function () {
            $adminTemplate = RoleTemplate::where('slug', 'company_admin')->first();
            expect($adminTemplate)->not->toBeNull();

            $perms = $adminTemplate->permissions->pluck('slug')->all();
            expect($perms)->toContain('inventory.products.view')
                ->toContain('inventory.products.manage')
                ->toContain('inventory.categories.manage')
                ->toContain('inventory.units.manage');
        });
    });

    // -------------------------------------------------------------
    // AJUSTE 2: CONEXIÓN EFECTIVA DE MIGRACIONES (TENANT:MIGRATE)
    // -------------------------------------------------------------
    describe('2. Effective Migration Connection & Runner', function () use (&$cleanupCompanies) {
        test('tenant:migrate runs on an already provisioned company using migration credentials', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('mig-existing', $cleanupCompanies, true);
            $company = $setup['company'];

            // Run tenant:migrate CLI command
            $exitCode = Artisan::call('tenant:migrate', [
                'company' => $company->slug,
            ]);
            expect($exitCode)->toBe(0);

            // Connect as tenant_app to verify tables and migrations exist in the tenant database
            $manager = app(TenantConnectionManager::class);
            $manager->connect($company);

            $tables = DB::connection('tenant')->select("
                SELECT table_name 
                FROM information_schema.tables 
                WHERE table_schema = 'public' 
                AND table_name IN ('categories', 'units_of_measure', 'products')
            ");
            $tableNames = array_map(fn ($r) => $r->table_name, $tables);

            expect($tableNames)->toContain('categories')
                ->toContain('units_of_measure')
                ->toContain('products');

            $manager->disconnect();
        });

        test('newly provisioned company executes all tenant migrations during provisioning', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('mig-new', $cleanupCompanies, true);
            $company = $setup['company'];

            $manager = app(TenantConnectionManager::class);
            $manager->connect($company);

            // Verify categories, units_of_measure and products were created during initial provisioning
            expect(Category::count())->toBe(0);
            expect(UnitOfMeasure::count())->toBe(0);
            expect(Product::count())->toBe(0);

            $manager->disconnect();
        });
    });

    // -------------------------------------------------------------
    // AJUSTE 3: PRIVILEGIOS LIMITADOS AL ERP (LEAST PRIVILEGE)
    // -------------------------------------------------------------
    describe('3. ERP-Scoped Privileges & Isolation from Non-ERP Tables', function () use (&$cleanupCompanies) {
        test('non-ERP table does not receive privileges when tenant:migrate executes', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('least-priv', $cleanupCompanies, true);
            $company = $setup['company']->fresh();
            $connConfig = $company->databaseConnection;

            $provisioner = app(TenantProvisioningService::class);
            $dbPdo = $provisioner->getDatabaseAdminPdo($connConfig->database);

            // Create a foreign / non-ERP table in the commercial database (e.g. ecommerce store table)
            $dbPdo->exec('DROP TABLE IF EXISTS store_foreign_orders');
            $dbPdo->exec('CREATE TABLE store_foreign_orders (id serial primary key, order_ref text)');

            // Re-run tenant:migrate
            $exitCode = Artisan::call('tenant:migrate', [
                'company' => $company->id,
            ]);
            expect($exitCode)->toBe(0);

            // Connect using application credentials (tenant connection)
            $manager = app(TenantConnectionManager::class);
            $manager->connect($company);

            // 1. ERP tables must be accessible for DML
            $cat = Category::create(['name' => 'Cat ERP Priv Test', 'is_active' => true]);
            expect($cat->id)->toBeGreaterThan(0);

            // 2. Foreign / store table must be completely inaccessible to ERP app user
            $denied = false;
            try {
                DB::connection('tenant')->table('store_foreign_orders')->get();
            } catch (QueryException $e) {
                $msg = strtolower($e->getMessage());
                if (str_contains($msg, 'permission denied') || str_contains($msg, 'permiso denegado')) {
                    $denied = true;
                }
            }
            expect($denied)->toBeTrue();

            // 3. tenant_identity table must remain strictly read-only for ERP app user
            $identityUpdateDenied = false;
            try {
                DB::connection('tenant')->table('tenant_identity')->update(['tax_id' => 'tamper']);
            } catch (QueryException $e) {
                $msg = strtolower($e->getMessage());
                if (str_contains($msg, 'permission denied') || str_contains($msg, 'permiso denegado')) {
                    $identityUpdateDenied = true;
                }
            }
            expect($identityUpdateDenied)->toBeTrue();

            $manager->disconnect();
        });
    });

    // -------------------------------------------------------------
    // AJUSTE 4: REFERENCIAS INACTIVAS
    // -------------------------------------------------------------
    describe('4. Inactive References Policy', function () use (&$cleanupCompanies) {
        test('allows editing product keeping its current inactive category and unit, but rejects assigning different inactive references', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('inactive-refs', $cleanupCompanies, true, ['view', 'prod_manage', 'cat_manage', 'unit_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);

            // Create initial active category and unit
            $cat1 = Category::create(['name' => 'Categoría Original', 'is_active' => true]);
            $cat2 = Category::create(['name' => 'Otra Categoría', 'is_active' => false]); // Inactive

            $unit1 = UnitOfMeasure::create(['code' => 'UND', 'name' => 'Unidad', 'is_active' => true]);
            $unit2 = UnitOfMeasure::create(['code' => 'KGM', 'name' => 'Kilogramo', 'is_active' => false]); // Inactive

            // Create product with cat1 and unit1
            $product = Product::create([
                'sku' => 'PROD-ORIG',
                'name' => 'Producto Referencias',
                'category_id' => $cat1->id,
                'unit_of_measure_id' => $unit1->id,
                'is_active' => true,
            ]);

            // Now deactivate cat1 and unit1
            $cat1->update(['is_active' => false]);
            $unit1->update(['is_active' => false]);

            $manager->disconnect();

            // Case A: Update product retaining current inactive cat1 and inactive unit1 -> MUST SUCCEED (200)
            $responseA = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->putJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}", [
                    'sku' => 'PROD-ORIG',
                    'name' => 'Producto Nombre Actualizado',
                    'category_id' => $cat1->id, // Same inactive category retained
                    'unit_of_measure_id' => $unit1->id, // Same inactive unit retained
                ]);
            $responseA->assertStatus(200);

            // Case B: Update product assigning DIFFERENT inactive category cat2 -> MUST FAIL (422)
            $responseB = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->putJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}", [
                    'sku' => 'PROD-ORIG',
                    'name' => 'Producto Intento',
                    'category_id' => $cat2->id, // Different inactive category!
                    'unit_of_measure_id' => $unit1->id,
                ]);
            $responseB->assertStatus(422)
                ->assertJsonValidationErrors(['category_id']);

            // Case C: Update product assigning DIFFERENT inactive unit unit2 -> MUST FAIL (422)
            $responseC = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->putJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}", [
                    'sku' => 'PROD-ORIG',
                    'name' => 'Producto Intento',
                    'category_id' => $cat1->id,
                    'unit_of_measure_id' => $unit2->id, // Different inactive unit!
                ]);
            $responseC->assertStatus(422)
                ->assertJsonValidationErrors(['unit_of_measure_id']);

            // Case D: Creating a brand new product with an inactive category -> MUST FAIL (422)
            $responseD = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'PROD-NEW-FAIL',
                    'name' => 'Producto Invalido',
                    'category_id' => $cat2->id,
                    'unit_of_measure_id' => $unit1->id,
                ]);
            $responseD->assertStatus(422)
                ->assertJsonValidationErrors(['category_id']);
        });
    });

    // -------------------------------------------------------------
    // AJUSTE 5: CAMBIOS DE ESTADO EXPLÍCITOS E IDEMPOTENTES
    // -------------------------------------------------------------
    describe('5. Explicit and Idempotent Status Operations', function () use (&$cleanupCompanies) {
        test('explicit status endpoint sets desired state idempotently', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('status-idempotent', $cleanupCompanies, true, ['view', 'prod_manage', 'cat_manage', 'unit_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
            $product = Product::create([
                'sku' => 'PROD-STAT',
                'name' => 'Producto Estado',
                'unit_of_measure_id' => $unit->id,
                'is_active' => true,
            ]);
            $manager->disconnect();

            // Deactivate explicitly
            $resp1 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->patchJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/status", [
                    'is_active' => false,
                ]);
            $resp1->assertStatus(200);
            expect($resp1->json('product.is_active'))->toBeFalse();

            // Repeat the same request -> must conserve the same result (idempotent, no toggle flip!)
            $resp2 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->patchJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/status", [
                    'is_active' => false,
                ]);
            $resp2->assertStatus(200);
            expect($resp2->json('product.is_active'))->toBeFalse();

            // Activate explicitly
            $resp3 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->patchJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/status", [
                    'is_active' => true,
                ]);
            $resp3->assertStatus(200);
            expect($resp3->json('product.is_active'))->toBeTrue();

            // Repeat activate -> stays true
            $resp4 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->patchJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/status", [
                    'is_active' => true,
                ]);
            $resp4->assertStatus(200);
            expect($resp4->json('product.is_active'))->toBeTrue();
        });

        test('status updates are rejected if company license is in read-only mode', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('status-readonly', $cleanupCompanies, true, ['view', 'prod_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
            $product = Product::create([
                'sku' => 'PROD-RO',
                'name' => 'Producto RO',
                'unit_of_measure_id' => $unit->id,
                'is_active' => true,
            ]);
            $manager->disconnect();

            // Move license into grace period (read-only mode)
            $setup['license']->update([
                'starts_at' => now()->subMonths(13),
                'expires_at' => now()->subDay(), // Expired yesterday -> within 15 days grace period
            ]);

            $resp = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->patchJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/status", [
                    'is_active' => false,
                ]);
            $resp->assertStatus(403);
        });
    });

    // -------------------------------------------------------------
    // AJUSTE 6: UNIDADES INTERNAS Y CATÁLOGO BÁSICO
    // -------------------------------------------------------------
    describe('6. Internal Unit Codes & Normalization', function () use (&$cleanupCompanies) {
        test('unit code is trimmed and capitalized, and unique per tenant', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('unit-norm', $cleanupCompanies, true, ['view', 'unit_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            // Create unit with lowercase and padding
            $resp1 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/units", [
                    'code' => '  kgm  ',
                    'name' => 'Kilogramo',
                    'allows_decimal' => true,
                ]);
            $resp1->assertStatus(201);
            expect($resp1->json('unit.code'))->toBe('KGM');
            expect($resp1->json('unit.allows_decimal'))->toBeTrue();

            // Attempt duplicate code in same company -> 422
            $resp2 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/units", [
                    'code' => 'KGM',
                    'name' => 'Otro Kilogramo',
                ]);
            $resp2->assertStatus(422)
                ->assertJsonValidationErrors(['code']);
        });

        test('product SKU is trimmed and capitalized, and unique per tenant', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('sku-norm', $cleanupCompanies, true, ['view', 'prod_manage', 'unit_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
            $manager->disconnect();

            $resp1 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => '  item-abc  ',
                    'name' => 'Artículo ABC',
                    'unit_of_measure_id' => $unit->id,
                ]);
            $resp1->assertStatus(201);
            expect($resp1->json('product.sku'))->toBe('ITEM-ABC');

            // Duplicate SKU -> 422
            $resp2 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'ITEM-ABC',
                    'name' => 'Artículo Duplicado',
                    'unit_of_measure_id' => $unit->id,
                ]);
            $resp2->assertStatus(422)
                ->assertJsonValidationErrors(['sku']);
        });

        test('barcode is optional and unique when provided but allows multiple nulls', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('barcode-null', $cleanupCompanies, true, ['view', 'prod_manage', 'unit_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
            $manager->disconnect();

            // Product 1 with null barcode
            $r1 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'P-1',
                    'name' => 'Prod 1',
                    'unit_of_measure_id' => $unit->id,
                    'barcode' => null,
                ]);
            $r1->assertStatus(201);

            // Product 2 with null barcode -> allowed!
            $r2 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'P-2',
                    'name' => 'Prod 2',
                    'unit_of_measure_id' => $unit->id,
                    'barcode' => '',
                ]);
            $r2->assertStatus(201);

            // Product 3 with barcode
            $r3 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'P-3',
                    'name' => 'Prod 3',
                    'unit_of_measure_id' => $unit->id,
                    'barcode' => '7750001',
                ]);
            $r3->assertStatus(201);

            // Product 4 with duplicate barcode -> 422
            $r4 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'P-4',
                    'name' => 'Prod 4',
                    'unit_of_measure_id' => $unit->id,
                    'barcode' => '7750001',
                ]);
            $r4->assertStatus(422)
                ->assertJsonValidationErrors(['barcode']);
        });

        test('catalog index endpoint returns products, categories, units, and stats', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('index-full', $cleanupCompanies, true, ['view']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $response = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->getJson("/app/{$setup['company']->slug}/catalog");

            $response->assertStatus(200)
                ->assertJsonStructure([
                    'company' => ['legal_name', 'slug'],
                    'products',
                    'categories',
                    'units',
                    'stats' => ['total_products', 'active_products', 'total_categories', 'total_units'],
                    'can' => ['manage_products', 'manage_categories', 'manage_units'],
                ]);
        });
    });

    // -------------------------------------------------------------
    // CRITERIO 1: OPERACIONES AISLADAS ENTRE EMPRESAS A Y B
    // -------------------------------------------------------------
    describe('7. Multi-Tenant Cross-Company Catalog Isolation (A & B)', function () use (&$cleanupCompanies) {
        test('allows same SKU, equal IDs, isolated operations and clean A -> B -> A sequence', function () use (&$cleanupCompanies) {
            $setupA = createCatalogTestCompany('co-alpha', $cleanupCompanies, true, ['view', 'prod_manage', 'cat_manage', 'unit_manage']);
            $userA = createCatalogActiveUser();
            assignCatalogMembership($setupA['company'], $userA, $setupA['role']);

            $setupB = createCatalogTestCompany('co-beta', $cleanupCompanies, true, ['view', 'prod_manage', 'cat_manage', 'unit_manage']);
            $userB = createCatalogActiveUser();
            assignCatalogMembership($setupB['company'], $userB, $setupB['role']);

            $manager = app(TenantConnectionManager::class);

            // Step 1: In Company A, create Unit, Category and Product with SKU 'SKU-COMMON'
            $manager->connect($setupA['company']);
            $unitA = UnitOfMeasure::create(['code' => 'UND', 'name' => 'Unidad A', 'is_active' => true]);
            $catA = Category::create(['name' => 'Categoría A', 'is_active' => true]);
            $prodA = Product::create([
                'sku' => 'SKU-COMMON',
                'name' => 'Producto Empresa A',
                'category_id' => $catA->id,
                'unit_of_measure_id' => $unitA->id,
                'is_active' => true,
            ]);
            $idA = $prodA->id;
            $manager->disconnect();

            // Step 2: In Company B, create Unit, Category and Product with SAME SKU 'SKU-COMMON'
            $manager->connect($setupB['company']);
            $unitB = UnitOfMeasure::create(['code' => 'UND', 'name' => 'Unidad B', 'is_active' => true]);
            $catB = Category::create(['name' => 'Categoría B', 'is_active' => true]);
            $prodB = Product::create([
                'sku' => 'SKU-COMMON', // Same SKU allowed across different tenants!
                'name' => 'Producto Empresa B',
                'category_id' => $catB->id,
                'unit_of_measure_id' => $unitB->id,
                'is_active' => true,
            ]);
            $idB = $prodB->id;
            $manager->disconnect();

            // Assert both databases allocated primary keys independently (equal identifiers possible)
            expect($idA)->toBe($idB)
                ->and($prodA->sku)->toBe('SKU-COMMON')
                ->and($prodB->sku)->toBe('SKU-COMMON');

            // Step 3: Sequence A -> B -> A via HTTP requests

            // Request 1: Query Company A via HTTP
            $respA1 = $this->actingAs($userA)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->getJson("/app/{$setupA['company']->slug}/catalog");
            $respA1->assertStatus(200);
            expect($respA1->json('products.0.name'))->toBe('Producto Empresa A')
                ->and($respA1->json('products.0.sku'))->toBe('SKU-COMMON');

            // Request 2: Mutate Company B via HTTP
            $respB = $this->actingAs($userB)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->putJson("/app/{$setupB['company']->slug}/catalog/products/{$idB}", [
                    'sku' => 'SKU-COMMON',
                    'name' => 'Producto Empresa B Modificado',
                    'category_id' => $catB->id,
                    'unit_of_measure_id' => $unitB->id,
                ]);
            $respB->assertStatus(200);
            expect($respB->json('product.name'))->toBe('Producto Empresa B Modificado');

            // Request 3: Return to Company A (A -> B -> A sequence)
            // Verify Company A data is completely unchanged (no cross-tenant leakage or mutation)
            $respA2 = $this->actingAs($userA)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->getJson("/app/{$setupA['company']->slug}/catalog");
            $respA2->assertStatus(200);
            expect($respA2->json('products.0.name'))->toBe('Producto Empresa A')
                ->and($respA2->json('products.0.name'))->not->toBe('Producto Empresa B Modificado');
        });
    });

    // -------------------------------------------------------------
    // CRITERIO 2: PROTECCIÓN DE MODELOS Y CONSULTAS ENTRE EMPRESAS
    // -------------------------------------------------------------
    describe('8. Model and Query Tenant Context Binding Protection', function () use (&$cleanupCompanies) {
        test('model instantiated in tenant A cannot be saved or deleted in tenant B', function () use (&$cleanupCompanies) {
            $setupA = createCatalogTestCompany('bind-a', $cleanupCompanies, true, ['view', 'prod_manage', 'cat_manage', 'unit_manage']);
            $setupB = createCatalogTestCompany('bind-b', $cleanupCompanies, true, ['view', 'prod_manage', 'cat_manage', 'unit_manage']);

            $manager = app(TenantConnectionManager::class);

            // Connect to Company A and create product
            $manager->connect($setupA['company']);
            $unitA = UnitOfMeasure::create(['code' => 'UND', 'name' => 'Unidad A', 'is_active' => true]);
            $prodA = Product::create([
                'sku' => 'PROD-A',
                'name' => 'Producto de A',
                'unit_of_measure_id' => $unitA->id,
                'is_active' => true,
            ]);
            $manager->disconnect();

            // Connect to Company B and create product in B with same ID
            $manager->connect($setupB['company']);
            $unitB = UnitOfMeasure::create(['code' => 'UND', 'name' => 'Unidad B', 'is_active' => true]);
            $prodB = Product::create([
                'sku' => 'PROD-B',
                'name' => 'Producto de B',
                'unit_of_measure_id' => $unitB->id,
                'is_active' => true,
            ]);

            // Attempting to mutate $prodA while Company B is connected MUST throw TenantContextException!
            $prodA->name = 'Mutación Ilegal en B';
            expect(fn () => $prodA->save())->toThrow(
                TenantContextException::class,
                "Operación sobre modelo comercial rechazada: el modelo fue instanciado para la empresa [{$setupA['company']->id}]"
            );

            // Attempting to delete $prodA while Company B is connected MUST throw TenantContextException!
            expect(fn () => $prodA->delete())->toThrow(
                TenantContextException::class,
                "Operación sobre modelo comercial rechazada: el modelo fue instanciado para la empresa [{$setupA['company']->id}]"
            );

            // Verify Company B product remains completely untouched
            $freshB = Product::find($prodB->id);
            expect($freshB->name)->toBe('Producto de B');

            $manager->disconnect();
        });

        test('query builder constructed in tenant A cannot be executed in tenant B', function () use (&$cleanupCompanies) {
            $setupA = createCatalogTestCompany('query-a', $cleanupCompanies, true, ['view', 'prod_manage', 'cat_manage', 'unit_manage']);
            $setupB = createCatalogTestCompany('query-b', $cleanupCompanies, true, ['view', 'prod_manage', 'cat_manage', 'unit_manage']);

            $manager = app(TenantConnectionManager::class);

            // Connect to Company A and construct query
            $manager->connect($setupA['company']);
            $unitA = UnitOfMeasure::create(['code' => 'UND', 'name' => 'Unidad A', 'is_active' => true]);
            Product::create([
                'sku' => 'QUERY-A',
                'name' => 'Producto Query A',
                'unit_of_measure_id' => $unitA->id,
                'is_active' => true,
            ]);
            $queryA = Product::where('sku', 'QUERY-A');
            $manager->disconnect();

            // Connect to Company B
            $manager->connect($setupB['company']);

            // Attempting to execute $queryA->get() while B is active MUST throw TenantContextException!
            expect(fn () => $queryA->get())->toThrow(
                TenantContextException::class,
                "Operación de consulta comercial rechazada: la consulta fue construida para la empresa [{$setupA['company']->id}]"
            );

            // Attempting to execute $queryA->update() while B is active MUST throw TenantContextException!
            expect(fn () => $queryA->update(['name' => 'Leak']))->toThrow(
                TenantContextException::class,
                "Operación de consulta comercial rechazada: la consulta fue construida para la empresa [{$setupA['company']->id}]"
            );

            // Attempting to execute $queryA->delete() while B is active MUST throw TenantContextException!
            expect(fn () => $queryA->delete())->toThrow(
                TenantContextException::class,
                "Operación de consulta comercial rechazada: la consulta fue construida para la empresa [{$setupA['company']->id}]"
            );

            $manager->disconnect();
        });
    });

    // -------------------------------------------------------------
    // CRITERIO 3: PRESERVACIÓN DE DATOS EN TENANT:MIGRATE Y RESTRICCIÓN DDL
    // -------------------------------------------------------------
    describe('9. Tenant Migrate Data Preservation & DDL Restriction', function () use (&$cleanupCompanies) {
        test('tenant:migrate preserves existing catalog rows and keeps app user restricted from DDL', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('migrate-data', $cleanupCompanies, true, ['view', 'prod_manage', 'cat_manage', 'unit_manage']);
            $manager = app(TenantConnectionManager::class);

            // 1. Populate initial data in the company
            $manager->connect($setup['company']);
            $cat = Category::create(['name' => 'Electrónica', 'is_active' => true]);
            $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
            $prod = Product::create([
                'sku' => 'PROD-KEEP',
                'name' => 'Teléfono Inteligente',
                'category_id' => $cat->id,
                'unit_of_measure_id' => $unit->id,
                'barcode' => '77509999',
                'is_active' => true,
            ]);
            $manager->disconnect();

            // 2. Execute tenant:migrate command
            $exitCode = Artisan::call('tenant:migrate', [
                'company' => $setup['company']->slug,
            ]);
            expect($exitCode)->toBe(0);

            // 3. Connect as application user and verify all data was preserved
            $manager->connect($setup['company']);
            $freshProd = Product::where('sku', 'PROD-KEEP')->first();
            expect($freshProd)->not->toBeNull()
                ->and($freshProd->name)->toBe('Teléfono Inteligente')
                ->and($freshProd->category_id)->toBe($cat->id)
                ->and($freshProd->unit_of_measure_id)->toBe($unit->id)
                ->and($freshProd->barcode)->toBe('77509999');

            // 4. Verify app_username has full DML on the tables
            $freshProd->update(['name' => 'Teléfono Inteligente Pro']);
            expect($freshProd->fresh()->name)->toBe('Teléfono Inteligente Pro');

            // 5. Verify app_username CANNOT perform DDL operations (Least Privilege)
            $conn = DB::connection('tenant');
            expect(function () use ($conn) {
                $conn->statement('CREATE TABLE probe_ddl_test (id INT)');
            })->toThrow(QueryException::class);

            $manager->disconnect();
        });
    });

    // -------------------------------------------------------------
    // FASE 14: ARQUITECTURA MULTI-INDUSTRIA (CATEGORÍAS N-NIVELES Y MARCAS)
    // -------------------------------------------------------------
    describe('10. Hierarchical Categories & Brands Multi-Industry Architecture (Phase 14)', function () use (&$cleanupCompanies) {
        test('user can create hierarchical categories (N-levels) with full_path calculation and order', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('cat-tree', $cleanupCompanies, true, ['view', 'cat_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            // 1. Root Category
            $responseRoot = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/categories", [
                    'name' => 'Computación',
                    'sort_order' => 1,
                    'is_active' => true,
                ]);
            $responseRoot->assertCreated();
            $rootId = $responseRoot->json('category.id');

            // 2. Child Category Level 2
            $responseChild = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/categories", [
                    'name' => 'Componentes',
                    'parent_id' => $rootId,
                    'sort_order' => 2,
                    'is_active' => true,
                ]);
            $responseChild->assertCreated();
            $childId = $responseChild->json('category.id');

            // 3. Grandchild Category Level 3
            $responseGrandchild = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/categories", [
                    'name' => 'Procesadores',
                    'parent_id' => $childId,
                    'sort_order' => 1,
                    'is_active' => true,
                ]);
            $responseGrandchild->assertCreated();
            $grandchildId = $responseGrandchild->json('category.id');

            // Verify in tenant database
            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);

            /** @var Category $grandchild */
            $grandchild = Category::with('parent.parent')->findOrFail($grandchildId);
            expect($grandchild->name)->toBe('Procesadores')
                ->and($grandchild->parent_id)->toBe($childId)
                ->and($grandchild->parent->name)->toBe('Componentes')
                ->and($grandchild->full_path)->toBe('Computación > Componentes > Procesadores');

            $manager->disconnect();
        });

        test('cannot set a category as its own parent or create ancestor-descendant cycles', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('cat-cycle', $cleanupCompanies, true, ['view', 'cat_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            // Create A -> B
            $resA = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/categories", ['name' => 'Categoría A']);
            $idA = $resA->json('category.id');

            $resB = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/categories", ['name' => 'Categoría B', 'parent_id' => $idA]);
            $idB = $resB->json('category.id');

            // 1. Cannot self-parent (A -> A)
            $selfRes = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->putJson("/app/{$setup['company']->slug}/catalog/categories/{$idA}", [
                    'name' => 'Categoría A Mod',
                    'parent_id' => $idA,
                ]);
            $selfRes->assertUnprocessable()
                ->assertJsonValidationErrors(['parent_id']);

            // 2. Cannot cycle (A -> B, where B is descendant of A)
            $cycleRes = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->putJson("/app/{$setup['company']->slug}/catalog/categories/{$idA}", [
                    'name' => 'Categoría A Mod',
                    'parent_id' => $idB,
                ]);
            $cycleRes->assertUnprocessable()
                ->assertJsonValidationErrors(['parent_id']);
        });

        test('cannot delete category with existing children or products', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('cat-del', $cleanupCompanies, true, ['view', 'cat_manage', 'prod_manage', 'unit_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $resParent = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/categories", ['name' => 'Padre']);
            $parentId = $resParent->json('category.id');

            $resChild = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/categories", ['name' => 'Hijo', 'parent_id' => $parentId]);
            $childId = $resChild->json('category.id');

            // Attempt to delete parent having child
            $delParentRes = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->deleteJson("/app/{$setup['company']->slug}/catalog/categories/{$parentId}");
            $delParentRes->assertStatus(422)
                ->assertJsonFragment(['status' => 'error']);

            // Create unit and product on child
            $resUnit = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/units", ['code' => 'NIU', 'name' => 'Unidad']);
            $unitId = $resUnit->json('unit.id');

            $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'PROD-CHILD',
                    'name' => 'Producto en Hijo',
                    'category_id' => $childId,
                    'unit_of_measure_id' => $unitId,
                ])->assertCreated();

            // Attempt to delete child having product
            $delChildRes = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->deleteJson("/app/{$setup['company']->slug}/catalog/categories/{$childId}");
            $delChildRes->assertStatus(422)
                ->assertJsonFragment(['status' => 'error']);
        });

        test('brands CRUD operations, idempotent status toggling and protected deletion', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('brand-crud', $cleanupCompanies, true, ['view', 'brand_manage', 'prod_manage', 'unit_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            // 1. Create Brand
            $createRes = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/brands", [
                    'name' => 'Asus Republic of Gamers',
                    'website' => 'https://rog.asus.com',
                    'description' => 'Línea de alto rendimiento gamer.',
                    'is_active' => true,
                ]);
            $createRes->assertCreated();
            $brandId = $createRes->json('brand.id');
            expect($createRes->json('brand.slug'))->toBe('asus-republic-of-gamers');

            // 2. Update Brand
            $updateRes = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->putJson("/app/{$setup['company']->slug}/catalog/brands/{$brandId}", [
                    'name' => 'ASUS ROG',
                    'slug' => 'asus-rog',
                    'website' => 'https://rog.asus.com/pe',
                ]);
            $updateRes->assertOk();
            expect($updateRes->json('brand.slug'))->toBe('asus-rog')
                ->and($updateRes->json('brand.name'))->toBe('ASUS ROG');

            // 3. Status toggle idempotent
            $statusRes = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->patchJson("/app/{$setup['company']->slug}/catalog/brands/{$brandId}/status", [
                    'is_active' => false,
                ]);
            $statusRes->assertOk();
            expect($statusRes->json('brand.is_active'))->toBeFalse();

            // Reactivate
            $statusRes2 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->patchJson("/app/{$setup['company']->slug}/catalog/brands/{$brandId}/status", [
                    'is_active' => true,
                ]);
            $statusRes2->assertOk();
            expect($statusRes2->json('brand.is_active'))->toBeTrue();

            // 4. Associate product to brand and test protected delete
            $resUnit = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/units", ['code' => 'NIU', 'name' => 'Unidad']);
            $unitId = $resUnit->json('unit.id');

            $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'ROG-LAPTOP-01',
                    'name' => 'Laptop ROG Zephyrus G14',
                    'brand_id' => $brandId,
                    'unit_of_measure_id' => $unitId,
                ])->assertCreated();

            // Attempt to delete brand with product
            $delRes = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->deleteJson("/app/{$setup['company']->slug}/catalog/brands/{$brandId}");
            $delRes->assertStatus(422)
                ->assertJsonFragment(['status' => 'error']);

            // Disassociate product and delete brand successfully
            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            Product::where('sku', 'ROG-LAPTOP-01')->update(['brand_id' => null]);
            $manager->disconnect();

            $delSuccessRes = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->deleteJson("/app/{$setup['company']->slug}/catalog/brands/{$brandId}");
            $delSuccessRes->assertOk();
        });

        test('multi-tenant database isolation for brands between companies', function () use (&$cleanupCompanies) {
            $setupA = createCatalogTestCompany('brand-iso-a', $cleanupCompanies, true, ['view', 'brand_manage']);
            $userA = createCatalogActiveUser();
            assignCatalogMembership($setupA['company'], $userA, $setupA['role']);

            $setupB = createCatalogTestCompany('brand-iso-b', $cleanupCompanies, true, ['view', 'brand_manage']);
            $userB = createCatalogActiveUser();
            assignCatalogMembership($setupB['company'], $userB, $setupB['role']);

            // Create brand in Company A
            $this->actingAs($userA)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setupA['company']->slug}/catalog/brands", [
                    'name' => 'Marca Secreta Alpha',
                    'slug' => 'marca-alpha',
                ])->assertCreated();

            // Verify Company B cannot see Company A brand
            $indexB = $this->actingAs($userB)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->getJson("/app/{$setupB['company']->slug}/catalog");
            $indexB->assertOk();
            $brandsB = collect($indexB->json('brands'));
            expect($brandsB->pluck('slug')->all())->not->toContain('marca-alpha');

            // Company B can independently create brand with the same slug without collision
            $createB = $this->actingAs($userB)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setupB['company']->slug}/catalog/brands", [
                    'name' => 'Marca Secreta Alpha en B',
                    'slug' => 'marca-alpha',
                ]);
            $createB->assertCreated();
        });
    });

    // -------------------------------------------------------------
    // FASE 15: MOTOR ECONÓMICO DE PRECIOS, ESCALAS Y RÉGIMEN FISCAL SUNAT
    // -------------------------------------------------------------
    describe('11. Price Lists, Volume Tiers & Fiscal Tax Engine (Phase 15)', function () use (&$cleanupCompanies) {
        test('price lists CRUD operations, default flag exclusivity and protected actions', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('price-lists-crud', $cleanupCompanies, true, ['view', 'price_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            // 1. Create first Price List (General) -> Should automatically become default
            $res1 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/price-lists", [
                    'name' => 'Precio Público General',
                    'code' => 'GENERAL',
                    'currency_code' => 'PEN',
                    'is_default' => true,
                ]);
            $res1->assertCreated();
            $generalId = $res1->json('price_list.id');
            expect($res1->json('price_list.is_default'))->toBeTrue();

            // 2. Create second Price List (Mayorista)
            $res2 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/price-lists", [
                    'name' => 'Lista Mayorista',
                    'code' => 'MAYORISTA',
                    'currency_code' => 'PEN',
                    'is_default' => false,
                ]);
            $res2->assertCreated();
            $mayoristaId = $res2->json('price_list.id');
            expect($res2->json('price_list.is_default'))->toBeFalse();

            // 3. Mark Mayorista as default -> General should lose default status
            $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/price-lists/{$mayoristaId}/default")
                ->assertOk();

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            expect(PriceList::find($mayoristaId)->is_default)->toBeTrue()
                ->and(PriceList::find($generalId)->is_default)->toBeFalse();
            $manager->disconnect();

            // 4. Cannot deactivate or delete default price list
            $deactRes = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->patchJson("/app/{$setup['company']->slug}/catalog/price-lists/{$mayoristaId}/status", [
                    'is_active' => false,
                ]);
            $deactRes->assertStatus(422)
                ->assertJsonFragment(['status' => 'error']);

            $delRes = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->deleteJson("/app/{$setup['company']->slug}/catalog/price-lists/{$mayoristaId}");
            $delRes->assertStatus(422)
                ->assertJsonFragment(['status' => 'error']);

            // 5. Delete non-default list without prices
            $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->deleteJson("/app/{$setup['company']->slug}/catalog/price-lists/{$generalId}")
                ->assertOk();
        });

        test('product creation with volume tier pricing and resolution of effective price', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('price-tiers', $cleanupCompanies, true, ['view', 'price_manage', 'prod_manage', 'unit_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            // Create Unit and Default Price List
            $resUnit = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/units", ['code' => 'NIU', 'name' => 'Unidad']);
            $unitId = $resUnit->json('unit.id');

            $resList = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/price-lists", [
                    'name' => 'Lista Base PEN',
                    'code' => 'BASE_PEN',
                    'currency_code' => 'PEN',
                    'is_default' => true,
                ]);
            $listId = $resList->json('price_list.id');

            // Create Product with 3 Volume Tiers:
            // 1+ units: S/ 100.00
            // 12+ units (docena): S/ 85.00
            // 50+ units (cajón): S/ 70.00
            $resProd = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'PROD-TIER-01',
                    'name' => 'Harina Especial 1kg',
                    'unit_of_measure_id' => $unitId,
                    'item_type' => 'standard',
                    'tax_classification' => 'taxable_18',
                    'price_includes_tax' => true,
                    'cost_price' => 50.00,
                    'prices' => [
                        ['price_list_id' => $listId, 'min_quantity' => 1, 'unit_price' => 100.00],
                        ['price_list_id' => $listId, 'min_quantity' => 12, 'unit_price' => 85.00],
                        ['price_list_id' => $listId, 'min_quantity' => 50, 'unit_price' => 70.00],
                    ],
                ]);
            $resProd->assertCreated();
            $prodId = $resProd->json('product.id');

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);

            /** @var Product $product */
            $product = Product::with('prices')->findOrFail($prodId);
            expect($product->prices)->toHaveCount(3)
                ->and($product->cost_price)->toBe('50.0000')
                ->and($product->item_type)->toBe(ItemType::Standard);

            // Test getEffectivePrice resolution
            expect($product->getEffectivePrice($listId, 1))->toBe(100.00)
                ->and($product->getEffectivePrice($listId, 5))->toBe(100.00)
                ->and($product->getEffectivePrice($listId, 12))->toBe(85.00)
                ->and($product->getEffectivePrice($listId, 30))->toBe(85.00)
                ->and($product->getEffectivePrice($listId, 50))->toBe(70.00)
                ->and($product->getEffectivePrice($listId, 100))->toBe(70.00);

            $manager->disconnect();
        });

        test('tax breakdown calculations for taxable 18% (inc and exc IGV) and exempt goods', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('tax-calc', $cleanupCompanies, true, ['view', 'prod_manage', 'unit_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);

            // Case A: Gravado 18% with Price Including Tax (ej. Venta final a consumidor S/ 118.00)
            $prodA = Product::create([
                'sku' => 'PROD-TAX-INC',
                'name' => 'Audífonos Bluetooth',
                'unit_of_measure_id' => $unit->id,
                'item_type' => ItemType::Standard,
                'tax_classification' => TaxClassification::Taxable18,
                'price_includes_tax' => true,
            ]);
            $taxA = $prodA->calculateTaxBreakdown(118.00);
            expect($taxA['subtotal'])->toBe(100.0)
                ->and($taxA['tax'])->toBe(18.0)
                ->and($taxA['total'])->toBe(118.0)
                ->and($taxA['tax_rate'])->toBe(0.18);

            // Case B: Gravado 18% with Price Excluding Tax (ej. Venta corporativa B2B S/ 100.00 + IGV)
            $prodB = Product::create([
                'sku' => 'PROD-TAX-EXC',
                'name' => 'Servidor Rack',
                'unit_of_measure_id' => $unit->id,
                'item_type' => ItemType::Standard,
                'tax_classification' => TaxClassification::Taxable18,
                'price_includes_tax' => false,
            ]);
            $taxB = $prodB->calculateTaxBreakdown(100.00);
            expect($taxB['subtotal'])->toBe(100.0)
                ->and($taxB['tax'])->toBe(18.0)
                ->and($taxB['total'])->toBe(118.0);

            // Case C: Exonerado de IGV (Panadería / Alimentos no procesados)
            $prodC = Product::create([
                'sku' => 'PROD-EXEMPT',
                'name' => 'Pan Baguette Artesanal',
                'unit_of_measure_id' => $unit->id,
                'item_type' => ItemType::Standard,
                'tax_classification' => TaxClassification::Exempt,
                'price_includes_tax' => true,
            ]);
            $taxC = $prodC->calculateTaxBreakdown(5.00);
            expect($taxC['subtotal'])->toBe(5.0)
                ->and($taxC['tax'])->toBe(0.0)
                ->and($taxC['total'])->toBe(5.0);

            // Case D: Servicio Intangible (No genera stock)
            $prodD = Product::create([
                'sku' => 'SERV-MAINT',
                'name' => 'Servicio de Mantenimiento Preventivo',
                'unit_of_measure_id' => $unit->id,
                'item_type' => ItemType::Service,
                'tax_classification' => TaxClassification::Taxable18,
                'price_includes_tax' => true,
            ]);
            expect($prodD->item_type)->toBe(ItemType::Service)
                ->and($prodD->item_type->isPhysical())->toBeFalse();

            $manager->disconnect();
        });

        test('multi-tenant database isolation for price lists between companies', function () use (&$cleanupCompanies) {
            $setupA = createCatalogTestCompany('plist-iso-a', $cleanupCompanies, true, ['view', 'price_manage']);
            $userA = createCatalogActiveUser();
            assignCatalogMembership($setupA['company'], $userA, $setupA['role']);

            $setupB = createCatalogTestCompany('plist-iso-b', $cleanupCompanies, true, ['view', 'price_manage']);
            $userB = createCatalogActiveUser();
            assignCatalogMembership($setupB['company'], $userB, $setupB['role']);

            // Create price list in Company A
            $this->actingAs($userA)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setupA['company']->slug}/catalog/price-lists", [
                    'name' => 'Lista VIP Alpha',
                    'code' => 'VIP_ALPHA',
                    'currency_code' => 'USD',
                ])->assertCreated();

            // Verify Company B cannot see Company A price list
            $indexB = $this->actingAs($userB)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->getJson("/app/{$setupB['company']->slug}/catalog");
            $indexB->assertOk();
            $listsB = collect($indexB->json('price_lists'));
            expect($listsB->pluck('code')->all())->not->toContain('VIP_ALPHA');

            // Company B can independently create a price list with code 'VIP_ALPHA' without collision
            $createB = $this->actingAs($userB)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setupB['company']->slug}/catalog/price-lists", [
                    'name' => 'Lista VIP Alpha en B',
                    'code' => 'VIP_ALPHA',
                    'currency_code' => 'PEN',
                ]);
            $createB->assertCreated();
        });
    });

    describe('Multimedia, Packaging Presentations and Dynamic JSONB Attributes (Phase 16)', function () use (&$cleanupCompanies) {
        test('can upload product images, auto-assign first as primary, set another as primary, and delete image with file cleanup', function () use (&$cleanupCompanies) {
            Storage::fake('public');

            $setup = createCatalogTestCompany('media-crud', $cleanupCompanies, true, ['view', 'prod_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
            $product = Product::create([
                'sku' => 'LAPTOP-PRO-16',
                'name' => 'Laptop Gamer Pro 16',
                'unit_of_measure_id' => $unit->id,
                'is_active' => true,
            ]);
            $manager->disconnect();

            // 1. Upload first image -> automatically marked as primary
            $file1 = UploadedFile::fake()->create('laptop_front.png', 100, 'image/png');
            $resp1 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/images", [
                    'image' => $file1,
                    'alt_text' => 'Vista frontal de laptop',
                ]);

            $resp1->assertStatus(201);
            $img1Id = $resp1->json('image.id');
            $img1Path = $resp1->json('image.file_path');
            expect($resp1->json('image.is_primary'))->toBeTrue();
            Storage::disk('public')->assertExists($img1Path);

            // 2. Upload second image -> should NOT be primary by default
            $file2 = UploadedFile::fake()->create('laptop_ports.jpg', 100, 'image/jpeg');
            $resp2 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/images", [
                    'image' => $file2,
                    'alt_text' => 'Puertos laterales',
                ]);

            $resp2->assertStatus(201);
            $img2Id = $resp2->json('image.id');
            $img2Path = $resp2->json('image.file_path');
            expect($resp2->json('image.is_primary'))->toBeFalse();
            Storage::disk('public')->assertExists($img2Path);

            // 3. Mark second image as primary -> first image demoted
            $resp3 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/images/{$img2Id}/primary");
            $resp3->assertOk();

            $manager->connect($setup['company']);
            $dbImg1 = ProductImage::find($img1Id);
            $dbImg2 = ProductImage::find($img2Id);
            expect($dbImg1->is_primary)->toBeFalse()
                ->and($dbImg2->is_primary)->toBeTrue();
            $manager->disconnect();

            // 4. Delete primary image (img2) -> file removed from disk, and img1 promoted back to primary
            $resp4 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->deleteJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/images/{$img2Id}");
            $resp4->assertOk();

            Storage::disk('public')->assertMissing($img2Path);
            Storage::disk('public')->assertExists($img1Path);

            $manager->connect($setup['company']);
            $dbImg1Reloaded = ProductImage::find($img1Id);
            expect(ProductImage::find($img2Id))->toBeNull()
                ->and($dbImg1Reloaded->is_primary)->toBeTrue();
            $manager->disconnect();
        });

        test('can manage product packaging presentations with conversion factors and price calculations', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('pres-crud', $cleanupCompanies, true, ['view', 'prod_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            $unitBase = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
            $unitBox = UnitOfMeasure::create(['code' => 'BX', 'name' => 'Caja', 'is_active' => true]);

            $product = Product::create([
                'sku' => 'CHOC-001',
                'name' => 'Barra de Chocolate 100g',
                'unit_of_measure_id' => $unitBase->id,
                'cost_price' => 2.50,
                'is_active' => true,
            ]);
            $manager->disconnect();

            // 1. Create packaging presentation: Caja x 24 unidades
            $resp1 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/presentations", [
                    'name' => 'Caja Display x 24',
                    'unit_of_measure_id' => $unitBox->id,
                    'conversion_factor' => 24.0,
                    'barcode' => '775000100245',
                    'unit_price' => 110.00, // Special package price instead of unit * 24
                    'is_active' => true,
                ]);

            $resp1->assertStatus(201);
            $presId = $resp1->json('presentation.id');
            expect($resp1->json('presentation.name'))->toBe('Caja Display x 24')
                ->and((float) $resp1->json('presentation.conversion_factor'))->toBe(24.0)
                ->and((float) $resp1->json('presentation.unit_price'))->toBe(110.00);

            // 2. Test presentation pricing method on model
            $manager->connect($setup['company']);
            /** @var ProductPresentation $presentation */
            $presentation = ProductPresentation::find($presId);
            expect($presentation->getEffectivePrice())->toBe(110.00);

            // Presentation without custom price calculates factor * base unit price
            $presentation->update(['unit_price' => null]);
            expect($presentation->getEffectivePrice(5.00))->toBe(120.00); // 5.00 * 24 = 120.00
            $manager->disconnect();

            // 3. Update presentation
            $resp2 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->putJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/presentations/{$presId}", [
                    'name' => 'Caja Master Display x 24',
                    'unit_of_measure_id' => $unitBox->id,
                    'conversion_factor' => 24.0,
                    'unit_price' => 105.00,
                    'is_active' => true,
                ]);
            $resp2->assertOk();
            expect($resp2->json('presentation.name'))->toBe('Caja Master Display x 24')
                ->and((float) $resp2->json('presentation.unit_price'))->toBe(105.00);

            // 4. Delete presentation
            $resp3 = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->deleteJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/presentations/{$presId}");
            $resp3->assertOk();

            $manager->connect($setup['company']);
            expect(ProductPresentation::find($presId))->toBeNull();
            $manager->disconnect();
        });

        test('can store and query dynamic JSONB attributes for multiple business niches', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('jsonb-attr', $cleanupCompanies, true, ['view', 'prod_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
            $manager->disconnect();

            // 1. Electronics Product with hardware attributes
            $respTech = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'IPHONE-15-PRO',
                    'name' => 'iPhone 15 Pro Max',
                    'unit_of_measure_id' => $unit->id,
                    'attributes' => [
                        'color' => 'Titanio Natural',
                        'almacenamiento' => '256GB',
                        'bateria_mah' => 4422,
                        'garantia' => '12 meses oficial',
                    ],
                ]);
            $respTech->assertStatus(201);
            $techId = $respTech->json('product.id');

            // 2. Fashion Product with textile attributes
            $respFashion = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'POLO-PIMA-M',
                    'name' => 'Polo Cuello V Algodón Pima',
                    'unit_of_measure_id' => $unit->id,
                    'attributes' => [
                        'talla' => 'M',
                        'color' => 'Azul Marino',
                        'material' => '100% Algodón Pima Peruano',
                        'genero' => 'Unisex',
                    ],
                ]);
            $respFashion->assertStatus(201);
            $fashionId = $respFashion->json('product.id');

            // 3. Food & Bakery Product with sanitary and ingredient attributes
            $respFood = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'PAN-MOLDE-INT',
                    'name' => 'Pan de Molde Artesanal Integral',
                    'unit_of_measure_id' => $unit->id,
                    'tax_classification' => 'exempt',
                    'attributes' => [
                        'registro_sanitario' => 'RSA-1029481-PE',
                        'temperatura_conservacion' => 'Ambiente seco y fresco',
                        'gluten_free' => false,
                        'peso_gramos' => 650,
                    ],
                ]);
            $respFood->assertStatus(201);
            $foodId = $respFood->json('product.id');

            // 4. Verify in Catalog Index listing
            $catalogResp = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->getJson("/app/{$setup['company']->slug}/catalog");
            $catalogResp->assertOk();

            $products = collect($catalogResp->json('products'))->keyBy('id');
            expect($products[$techId]['attributes']['color'])->toBe('Titanio Natural')
                ->and($products[$techId]['attributes']['almacenamiento'])->toBe('256GB')
                ->and($products[$fashionId]['attributes']['material'])->toBe('100% Algodón Pima Peruano')
                ->and($products[$foodId]['attributes']['registro_sanitario'])->toBe('RSA-1029481-PE');

            // 5. Verify PostgreSQL JSONB query via Eloquent
            $manager->connect($setup['company']);
            $foundTech = Product::where('attributes->color', 'Titanio Natural')->first();
            expect($foundTech)->not->toBeNull()
                ->and($foundTech->sku)->toBe('IPHONE-15-PRO');

            $foundFood = Product::where('attributes->registro_sanitario', 'RSA-1029481-PE')->first();
            expect($foundFood)->not->toBeNull()
                ->and($foundFood->sku)->toBe('PAN-MOLDE-INT');
            $manager->disconnect();
        });

        test('deleting a product cascades to delete presentations and cleans up all image files from disk', function () use (&$cleanupCompanies) {
            Storage::fake('public');

            $setup = createCatalogTestCompany('cascade-del', $cleanupCompanies, true, ['view', 'prod_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
            $product = Product::create([
                'sku' => 'BUNDLE-01',
                'name' => 'Bundle de Prueba',
                'unit_of_measure_id' => $unit->id,
                'is_active' => true,
            ]);
            $manager->disconnect();

            // Add 2 images
            $fileA = UploadedFile::fake()->create('bundle1.jpg', 100, 'image/jpeg');
            $fileB = UploadedFile::fake()->create('bundle2.jpg', 100, 'image/jpeg');
            $respImgA = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/images", ['image' => $fileA]);
            $respImgB = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/images", ['image' => $fileB]);

            $pathA = $respImgA->json('image.file_path');
            $pathB = $respImgB->json('image.file_path');
            Storage::disk('public')->assertExists($pathA);
            Storage::disk('public')->assertExists($pathB);

            // Add 1 presentation
            $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/presentations", [
                    'name' => 'Pack x 3',
                    'unit_of_measure_id' => $unit->id,
                    'conversion_factor' => 3.0,
                ])->assertCreated();

            // Delete product
            $delResp = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->deleteJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}");
            $delResp->assertOk();

            // Verify files on disk are completely deleted
            Storage::disk('public')->assertMissing($pathA);
            Storage::disk('public')->assertMissing($pathB);

            // Verify database records are cascade-deleted
            $manager->connect($setup['company']);
            expect(Product::find($product->id))->toBeNull()
                ->and(ProductImage::where('product_id', $product->id)->count())->toBe(0)
                ->and(ProductPresentation::where('product_id', $product->id)->count())->toBe(0);
            $manager->disconnect();
        });

        test('rejects SVG upload in product images endpoint', function () use (&$cleanupCompanies) {
            Storage::fake('public');

            $setup = createCatalogTestCompany('svg-block', $cleanupCompanies, true, ['view', 'prod_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
            $product = Product::create([
                'sku' => 'SVG-TEST-01',
                'name' => 'Producto Seguro',
                'unit_of_measure_id' => $unit->id,
                'is_active' => true,
            ]);
            $manager->disconnect();

            $svgFile = UploadedFile::fake()->create('xss.svg', 10, 'image/svg+xml');

            $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/images", [
                    'image' => $svgFile,
                ])
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['image']);
        });

        test('rejects duplicate price tier combinations in product store and update', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('dup-tier', $cleanupCompanies, true, ['view', 'prod_manage', 'price_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
            $list = PriceList::create([
                'name' => 'Público',
                'code' => 'PUBLICO',
                'currency_code' => 'PEN',
                'is_default' => true,
                'is_active' => true,
            ]);
            $existing = Product::create([
                'sku' => 'EXIST-01',
                'name' => 'Existente',
                'unit_of_measure_id' => $unit->id,
                'is_active' => true,
            ]);
            $manager->disconnect();

            // Duplicate tiers on store
            $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products", [
                    'sku' => 'DUP-01',
                    'name' => 'Duplicado',
                    'unit_of_measure_id' => $unit->id,
                    'prices' => [
                        ['price_list_id' => $list->id, 'min_quantity' => 1, 'unit_price' => 50],
                        ['price_list_id' => $list->id, 'min_quantity' => 1.0, 'unit_price' => 45],
                    ],
                ])
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['prices']);

            // Duplicate tiers on update
            $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->putJson("/app/{$setup['company']->slug}/catalog/products/{$existing->id}", [
                    'sku' => 'EXIST-01',
                    'name' => 'Existente',
                    'unit_of_measure_id' => $unit->id,
                    'prices' => [
                        ['price_list_id' => $list->id, 'min_quantity' => 5, 'unit_price' => 40],
                        ['price_list_id' => $list->id, 'min_quantity' => 5, 'unit_price' => 38],
                    ],
                ])
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['prices']);
        });

        test('blocks product deletion when product has stock movements without deleting images', function () use (&$cleanupCompanies) {
            Storage::fake('public');

            $setup = createCatalogTestCompany('del-guard', $cleanupCompanies, true, ['view', 'prod_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
            $warehouse = Warehouse::create(['name' => 'Principal', 'code' => 'ALM-1', 'is_default' => true, 'is_active' => true]);
            $product = Product::create([
                'sku' => 'KARDEX-01',
                'name' => 'Producto con Kardex',
                'unit_of_measure_id' => $unit->id,
                'is_active' => true,
            ]);
            app(InventoryStockService::class)->recordMovement($product, $warehouse, StockMovementType::Initial, 5.0, $user, 10.0);
            $manager->disconnect();

            $tinyPng = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', true) ?: '';
            $imgResp = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}/images", [
                    'image' => UploadedFile::fake()->createWithContent('guard.png', $tinyPng),
                ])->assertCreated();

            $imgPath = $imgResp->json('image.file_path');

            $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->deleteJson("/app/{$setup['company']->slug}/catalog/products/{$product->id}")
                ->assertUnprocessable();

            Storage::disk('public')->assertExists($imgPath);
            $manager->connect($setup['company']);
            expect(Product::find($product->id))->not->toBeNull();
            $manager->disconnect();
        });

        test('bootstraps standard units and default price list idempotently', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('bootstrap', $cleanupCompanies, true, ['view', 'unit_manage', 'price_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            // First call creates 6 units and 1 price list
            $firstResp = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/bootstrap-defaults")
                ->assertOk();

            expect($firstResp->json('created_units'))->toBe(6)
                ->and($firstResp->json('created_price_lists'))->toBe(1);

            // Second call is idempotent (creates 0)
            $secondResp = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->postJson("/app/{$setup['company']->slug}/catalog/bootstrap-defaults")
                ->assertOk();

            expect($secondResp->json('created_units'))->toBe(0)
                ->and($secondResp->json('created_price_lists'))->toBe(0);
        });

        test('catalog index returns total_stock, default_price, company currency and filters by item_type', function () use (&$cleanupCompanies) {
            $setup = createCatalogTestCompany('idx-metrics', $cleanupCompanies, true, ['view', 'prod_manage']);
            $user = createCatalogActiveUser();
            assignCatalogMembership($setup['company'], $user, $setup['role']);

            $manager = app(TenantConnectionManager::class);
            $manager->connect($setup['company']);
            $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
            $servUnit = UnitOfMeasure::create(['code' => 'ZZ', 'name' => 'Servicio', 'is_active' => true]);
            $warehouse = Warehouse::create(['name' => 'Principal', 'code' => 'ALM-1', 'is_default' => true, 'is_active' => true]);
            $list = PriceList::create([
                'name' => 'Público',
                'code' => 'PUBLICO',
                'currency_code' => 'PEN',
                'is_default' => true,
                'is_active' => true,
            ]);

            $goods = Product::create([
                'sku' => 'GOODS-01',
                'name' => 'Monitor 24',
                'item_type' => ItemType::Standard,
                'unit_of_measure_id' => $unit->id,
                'is_active' => true,
            ]);
            $goods->prices()->create(['price_list_id' => $list->id, 'min_quantity' => 1.0, 'unit_price' => 450.00]);
            app(InventoryStockService::class)->recordMovement($goods, $warehouse, StockMovementType::Initial, 8.0, $user, 300.00);

            $service = Product::create([
                'sku' => 'SERV-01',
                'name' => 'Instalación',
                'item_type' => ItemType::Service,
                'unit_of_measure_id' => $servUnit->id,
                'is_active' => true,
            ]);
            $service->prices()->create(['price_list_id' => $list->id, 'min_quantity' => 1.0, 'unit_price' => 80.00]);
            $manager->disconnect();

            $allResp = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->getJson("/app/{$setup['company']->slug}/catalog")
                ->assertOk();

            expect($allResp->json('company.currency.code'))->toBe('PEN');
            $goodsPayload = collect($allResp->json('products'))->firstWhere('sku', 'GOODS-01');
            expect((float) $goodsPayload['total_stock'])->toBe(8.0)
                ->and((float) $goodsPayload['default_price'])->toBe(450.0);

            $serviceFilterResp = $this->actingAs($user)
                ->withSession(['company_2fa_verified_at' => now()->timestamp])
                ->getJson("/app/{$setup['company']->slug}/catalog?item_type=service")
                ->assertOk();

            expect(count($serviceFilterResp->json('products')))->toBe(1)
                ->and($serviceFilterResp->json('products.0.sku'))->toBe('SERV-01');
        });
    });
});
