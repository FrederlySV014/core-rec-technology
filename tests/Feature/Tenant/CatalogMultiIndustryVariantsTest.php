<?php

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\Permission;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Models\UnitOfMeasure;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Enums\UserStatus;
use App\Modules\Identity\Models\Membership;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Services\TenantProvisioningService;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

describe('Multi-Industry Catalog, Images/Presentations on Create & Variant Matrix (Phase 27)', function () {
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

    function createMultiCatalogCompany(string $suffix, array &$cleanupList): array
    {
        $modules = Module::whereIn('slug', ['core_commercial', 'inventory'])->pluck('id')->all();
        $unique = Str::lower(Str::random(6));

        $company = Company::create([
            'legal_name' => "MultiCatalog {$suffix} {$unique} S.A.C.",
            'trade_name' => "MultiCat {$suffix}",
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20'.rand(100000000, 999999999),
            'slug' => "mc-{$suffix}-{$unique}",
            'contact_email' => "mc.{$suffix}.{$unique}@example.com",
            'administrative_status' => CompanyStatus::Active,
            'technical_provisioning_status' => ProvisioningStatus::Pending,
        ]);

        $cleanupList[] = $company;

        $license = License::create([
            'company_id' => $company->id,
            'license_key' => 'LIC-MC-'.Str::upper(Str::random(8)),
            'plan_name' => 'Plan Multi-Rubro',
            'max_users' => 15,
            'starts_at' => now()->subDays(2),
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
        $role->permissions()->sync(Permission::where('scope', PermissionScope::Company)->pluck('id')->all());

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

        return ['company' => $company, 'user' => $user];
    }

    test('creates a product atomically with multiple images, presentations with barcode, JSONB attributes, and enforces presentation barcode uniqueness', function () use (&$cleanupCompanies) {
        Storage::fake('public');

        $setup = createMultiCatalogCompany('create', $cleanupCompanies);
        /** @var Company $company */
        $company = $setup['company'];
        /** @var User $user */
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unitNiu = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $unitBx = UnitOfMeasure::create(['code' => 'BX', 'name' => 'Caja', 'is_active' => true]);
        $category = Category::create(['name' => 'Farmacia', 'slug' => 'farmacia', 'is_active' => true]);
        $brand = Brand::create(['name' => 'Genfar', 'slug' => 'genfar', 'is_active' => true]);
        $priceList = PriceList::create([
            'name' => 'Público General',
            'code' => 'PUBLICO',
            'currency_code' => 'PEN',
            'is_default' => true,
            'is_active' => true,
        ]);
        $manager->disconnect();

        $tinyPng = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', true) ?: '';
        $img1 = UploadedFile::fake()->createWithContent('front.png', $tinyPng);
        $img2 = UploadedFile::fake()->createWithContent('back.png', $tinyPng);

        $response = $this->actingAs($user)
            ->withSession(['auth.2fa_passed' => true])
            ->post("/app/{$company->slug}/catalog/products", [
                'sku' => 'MED-PARA-500',
                'name' => 'Paracetamol 500mg',
                'item_type' => 'standard',
                'tax_classification' => 'taxable_18',
                'price_includes_tax' => 'true',
                'cost_price' => '0.80',
                'barcode' => '7750000100001',
                'category_id' => $category->id,
                'brand_id' => $brand->id,
                'unit_of_measure_id' => $unitNiu->id,
                'prices' => json_encode([
                    ['price_list_id' => $priceList->id, 'min_quantity' => 1, 'unit_price' => 1.50],
                ]),
                'presentations' => json_encode([
                    [
                        'name' => 'Caja x 100',
                        'unit_of_measure_id' => $unitBx->id,
                        'conversion_factor' => 100,
                        'barcode' => '7750000111222',
                        'unit_price' => 120.00,
                        'is_active' => true,
                    ],
                ]),
                'attributes' => json_encode([
                    'principio_activo' => 'Paracetamol',
                    'laboratorio' => 'Genfar',
                    'registro_sanitario' => 'EN-09876',
                ]),
                'images' => [$img1, $img2],
                'primary_image_index' => 1,
            ], ['Accept' => 'application/json']);

        $response->assertCreated()
            ->assertJsonPath('status', 'ok')
            ->assertJsonPath('product.sku', 'MED-PARA-500')
            ->assertJsonCount(2, 'product.images')
            ->assertJsonPath('product.images.0.is_primary', false)
            ->assertJsonPath('product.images.1.is_primary', true)
            ->assertJsonPath('product.presentations.0.barcode', '7750000111222')
            ->assertJsonPath('product.attributes.principio_activo', 'Paracetamol');

        $storedPaths = collect($response->json('product.images'))->pluck('file_path')->all();
        foreach ($storedPaths as $path) {
            Storage::disk('public')->assertExists($path);
        }

        // Search by presentation barcode
        $this->actingAs($user)
            ->withSession(['auth.2fa_passed' => true])
            ->getJson("/app/{$company->slug}/catalog?search=7750000111222")
            ->assertOk()
            ->assertJsonCount(1, 'products')
            ->assertJsonPath('products.0.sku', 'MED-PARA-500');

        // Search by JSONB attribute value
        $this->actingAs($user)
            ->withSession(['auth.2fa_passed' => true])
            ->getJson("/app/{$company->slug}/catalog?search=EN-09876")
            ->assertOk()
            ->assertJsonCount(1, 'products')
            ->assertJsonPath('products.0.sku', 'MED-PARA-500');

        // Reject duplicate presentation barcode matching existing presentation barcode
        $this->actingAs($user)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$company->slug}/catalog/products", [
                'sku' => 'MED-OTRO-001',
                'name' => 'Otro Producto',
                'unit_of_measure_id' => $unitNiu->id,
                'presentations' => [
                    [
                        'name' => 'Caja Duplicada',
                        'unit_of_measure_id' => $unitBx->id,
                        'conversion_factor' => 12,
                        'barcode' => '7750000111222',
                    ],
                ],
            ])->assertUnprocessable()
            ->assertJsonValidationErrors(['presentations']);
    });

    test('creates multi-SKU variant matrix in bulk with cloned independent images, shared presentations, and rejects SKU collisions', function () use (&$cleanupCompanies) {
        Storage::fake('public');

        $setup = createMultiCatalogCompany('matrix', $cleanupCompanies);
        /** @var Company $company */
        $company = $setup['company'];
        /** @var User $user */
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unitNiu = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $unitBx = UnitOfMeasure::create(['code' => 'BX', 'name' => 'Caja', 'is_active' => true]);
        $category = Category::create(['name' => 'Indumentaria', 'slug' => 'indumentaria', 'is_active' => true]);
        $brand = Brand::create(['name' => 'PimaPeru', 'slug' => 'pimaperu', 'is_active' => true]);
        $priceList = PriceList::create([
            'name' => 'Minorista',
            'code' => 'MIN',
            'currency_code' => 'PEN',
            'is_default' => true,
            'is_active' => true,
        ]);
        $manager->disconnect();

        $variants = [
            ['sku' => 'POLO-S-NEG', 'name' => 'Polo Pima — S / Negro', 'barcode' => '775100000001', 'cost_price' => 22, 'unit_price' => 59, 'attributes' => ['talla' => 'S', 'color' => 'Negro']],
            ['sku' => 'POLO-S-BLA', 'name' => 'Polo Pima — S / Blanco', 'barcode' => '775100000002', 'cost_price' => 22, 'unit_price' => 59, 'attributes' => ['talla' => 'S', 'color' => 'Blanco']],
            ['sku' => 'POLO-M-NEG', 'name' => 'Polo Pima — M / Negro', 'barcode' => '775100000003', 'cost_price' => 22, 'unit_price' => 65, 'attributes' => ['talla' => 'M', 'color' => 'Negro']],
            ['sku' => 'POLO-M-BLA', 'name' => 'Polo Pima — M / Blanco', 'barcode' => '775100000004', 'cost_price' => 22, 'unit_price' => 65, 'attributes' => ['talla' => 'M', 'color' => 'Blanco']],
        ];

        $tinyPng = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', true) ?: '';
        $sharedImg1 = UploadedFile::fake()->createWithContent('look1.png', $tinyPng);
        $sharedImg2 = UploadedFile::fake()->createWithContent('look2.png', $tinyPng);

        $bulkResp = $this->actingAs($user)
            ->withSession(['auth.2fa_passed' => true])
            ->post("/app/{$company->slug}/catalog/products/variants/bulk", [
                'base_name' => 'Polo Algodón Pima',
                'variant_group' => 'Polo Pima Verano 2026',
                'item_type' => 'standard',
                'tax_classification' => 'taxable_18',
                'price_includes_tax' => 'true',
                'category_id' => $category->id,
                'brand_id' => $brand->id,
                'unit_of_measure_id' => $unitNiu->id,
                'price_list_id' => $priceList->id,
                'shared_attributes' => json_encode(['material' => 'Algodón Pima 100%']),
                'presentations' => json_encode([
                    [
                        'name' => 'Pack x 6',
                        'unit_of_measure_id' => $unitBx->id,
                        'conversion_factor' => 6,
                        'unit_price' => 300,
                        'is_active' => true,
                    ],
                ]),
                'variants' => json_encode($variants),
                'images' => [$sharedImg1, $sharedImg2],
                'primary_image_index' => 1,
            ], ['Accept' => 'application/json']);

        $bulkResp->assertCreated()
            ->assertJsonPath('status', 'ok')
            ->assertJsonPath('created_count', 4)
            ->assertJsonCount(4, 'products');

        $createdProducts = $bulkResp->json('products');
        $firstVariantId = $createdProducts[0]['id'];
        $firstVariantPaths = collect($createdProducts[0]['images'])->pluck('file_path')->all();
        $secondVariantPaths = collect($createdProducts[1]['images'])->pluck('file_path')->all();

        expect($createdProducts[0]['attributes']['grupo_variante'])->toBe('Polo Pima Verano 2026');
        expect($createdProducts[0]['attributes']['material'])->toBe('Algodón Pima 100%');
        expect($createdProducts[0]['attributes']['talla'])->toBe('S');
        expect($createdProducts[1]['images'][1]['is_primary'])->toBeTrue();
        expect($createdProducts[2]['presentations'][0]['name'])->toBe('Pack x 6');
        expect((float) $createdProducts[2]['prices'][0]['unit_price'])->toBe(65.0);

        // Paths must be distinct files per variant
        expect($firstVariantPaths[0])->not->toBe($secondVariantPaths[0]);
        Storage::disk('public')->assertExists($firstVariantPaths[0]);
        Storage::disk('public')->assertExists($secondVariantPaths[0]);

        // Deleting variant 1 deletes its own files while leaving variant 2 images intact
        $this->actingAs($user)
            ->withSession(['auth.2fa_passed' => true])
            ->deleteJson("/app/{$company->slug}/catalog/products/{$firstVariantId}")
            ->assertOk();

        Storage::disk('public')->assertMissing($firstVariantPaths[0]);
        Storage::disk('public')->assertExists($secondVariantPaths[0]);
        Storage::disk('public')->assertExists($secondVariantPaths[1]);

        // Submitting a batch containing an already existing SKU returns 422
        $this->actingAs($user)
            ->withSession(['auth.2fa_passed' => true])
            ->postJson("/app/{$company->slug}/catalog/products/variants/bulk", [
                'base_name' => 'Polo Repetido',
                'unit_of_measure_id' => $unitNiu->id,
                'variants' => [
                    ['sku' => 'POLO-S-BLA', 'name' => 'Duplicado', 'attributes' => ['talla' => 'S']],
                ],
            ])->assertUnprocessable()
            ->assertJsonValidationErrors(['variants']);
    });
});
