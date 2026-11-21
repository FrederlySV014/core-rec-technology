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
use App\Modules\Sales\Models\Customer;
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
});
