<?php

use App\Http\Controllers\Auth\CompanyInvitationController;
use App\Http\Controllers\Auth\TwoFactorEmailCodeController;
use App\Http\Controllers\Company\CompanyMemberController;
use App\Http\Controllers\Company\CompanyOwnershipTransferController;
use App\Http\Controllers\Company\CompanyRoleController;
use App\Http\Controllers\Company\CompanySettingsController;
use App\Http\Controllers\Platform\PlatformAuditController;
use App\Http\Controllers\Platform\PlatformBillingController;
use App\Http\Controllers\Platform\PlatformCompanyController;
use App\Http\Controllers\Platform\PlatformDashboardController;
use App\Http\Controllers\Platform\PlatformGeocodingController;
use App\Http\Controllers\Platform\PlatformLicenseController;
use App\Http\Controllers\Platform\PlatformOperationsController;
use App\Http\Controllers\Platform\PlatformProvisioningController;
use App\Http\Controllers\Platform\PlatformStaffController;
use App\Http\Controllers\Public\InvoiceCheckoutController;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Catalog\Http\Controllers\BrandController;
use App\Modules\Catalog\Http\Controllers\CategoryController;
use App\Modules\Catalog\Http\Controllers\PriceListController;
use App\Modules\Catalog\Http\Controllers\ProductCatalogController;
use App\Modules\Catalog\Http\Controllers\ProductController;
use App\Modules\Catalog\Http\Controllers\ProductImageController;
use App\Modules\Catalog\Http\Controllers\ProductPresentationController;
use App\Modules\Catalog\Http\Controllers\UnitOfMeasureController;
use App\Modules\Companies\Http\Controllers\CompanyWorkspaceController;
use App\Modules\Identity\Models\Membership;
use App\Modules\Inventory\Http\Controllers\InventoryCountController;
use App\Modules\Inventory\Http\Controllers\InventoryStockController;
use App\Modules\Inventory\Http\Controllers\WarehouseController;
use App\Modules\Purchases\Http\Controllers\PurchaseController;
use App\Modules\Purchases\Http\Controllers\SupplierController;
use App\Modules\Reports\Http\Controllers\ReportsController;
use App\Modules\Sales\Http\Controllers\CustomerController;
use App\Modules\Sales\Http\Controllers\SalesNoteController;
use App\Modules\Sales\Http\Controllers\SalesOrderController;
use App\Modules\Storefront\Http\Controllers\StorefrontIntegrationController;
use App\Modules\SunatBilling\Http\Controllers\ElectronicBillingController;
use App\Modules\Tenancy\Models\TenantIdentity;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Illuminate\Support\Facades\Route;

Route::model('membership', Membership::class);
Route::model('role', CompanyRole::class);

Route::inertia('/', 'welcome')->name('home');

Route::get('pay/{paymentToken}', [InvoiceCheckoutController::class, 'show'])
    ->where('paymentToken', '[A-Za-z0-9_\-]+')
    ->name('billing.checkout.show');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('dashboard', [PlatformDashboardController::class, 'index'])->name('dashboard');

    // Platform Administration routes (scoped strictly to SaaS operators with specific permissions and 2FA)
    Route::prefix('platform')->middleware(['privileged.2fa:platform'])->group(function () {
        Route::get('companies', [PlatformCompanyController::class, 'index'])
            ->middleware('platform.can:platform.companies.view')
            ->name('platform.companies.index');

        Route::post('companies', [PlatformCompanyController::class, 'store'])
            ->middleware('platform.can:platform.companies.manage')
            ->name('platform.companies.store');

        Route::put('companies/{company}', [PlatformCompanyController::class, 'update'])
            ->middleware('platform.can:platform.companies.manage')
            ->name('platform.companies.update');

        Route::patch('companies/{company}/status', [PlatformCompanyController::class, 'updateStatus'])
            ->middleware('platform.can:platform.companies.manage')
            ->name('platform.companies.status');

        Route::post('companies/{company}/fiscal-identity/correct', [PlatformCompanyController::class, 'correctFiscalIdentity'])
            ->middleware('platform.can:platform.companies.manage')
            ->name('platform.companies.fiscal-identity.correct');

        Route::post('companies/{company}/owner/resend-setup', [PlatformCompanyController::class, 'resendOwnerSetup'])
            ->middleware('platform.can:platform.companies.manage')
            ->name('platform.companies.owner.resend-setup');

        Route::get('geocoding/search', [PlatformGeocodingController::class, 'search'])
            ->middleware(['platform.can:platform.companies.view', 'throttle:30,1'])
            ->name('platform.geocoding.search');

        Route::get('geocoding/reverse', [PlatformGeocodingController::class, 'reverse'])
            ->middleware(['platform.can:platform.companies.view', 'throttle:30,1'])
            ->name('platform.geocoding.reverse');

        Route::get('licenses', [PlatformLicenseController::class, 'index'])
            ->middleware('platform.can:platform.licenses.view')
            ->name('platform.licenses.index');

        Route::post('licenses', [PlatformLicenseController::class, 'store'])
            ->middleware('platform.can:platform.licenses.manage')
            ->name('platform.licenses.store');

        Route::post('licenses/renew', [PlatformLicenseController::class, 'renew'])
            ->middleware('platform.can:platform.licenses.manage')
            ->name('platform.licenses.renew');

        Route::put('licenses/{license}', [PlatformLicenseController::class, 'update'])
            ->middleware('platform.can:platform.licenses.manage')
            ->name('platform.licenses.update');

        Route::patch('licenses/{license}/status', [PlatformLicenseController::class, 'updateStatus'])
            ->middleware('platform.can:platform.licenses.manage')
            ->name('platform.licenses.status');

        Route::patch('modules/{module}/status', [PlatformLicenseController::class, 'updateModuleStatus'])
            ->middleware('platform.can:platform.modules.manage')
            ->name('platform.modules.status');

        Route::put('modules/{module}', [PlatformLicenseController::class, 'updateModule'])
            ->middleware('platform.can:platform.modules.manage')
            ->name('platform.modules.update');

        Route::get('billing', [PlatformBillingController::class, 'index'])
            ->middleware('platform.can:platform.billing.view')
            ->name('platform.billing.index');

        Route::get('billing/invoices/export', [PlatformBillingController::class, 'exportInvoices'])
            ->middleware('platform.can:platform.billing.view')
            ->name('platform.billing.invoices.export');

        Route::post('billing/plans', [PlatformBillingController::class, 'storePlan'])
            ->middleware('platform.can:platform.billing.manage')
            ->name('platform.billing.plans.store');

        Route::put('billing/plans/{plan}', [PlatformBillingController::class, 'updatePlan'])
            ->middleware('platform.can:platform.billing.manage')
            ->name('platform.billing.plans.update');

        Route::post('billing/invoices', [PlatformBillingController::class, 'storeInvoice'])
            ->middleware('platform.can:platform.billing.manage')
            ->name('platform.billing.invoices.store');

        Route::post('billing/cycle/run', [PlatformBillingController::class, 'runCycle'])
            ->middleware('platform.can:platform.billing.manage')
            ->name('platform.billing.cycle.run');

        Route::get('billing/invoices/{invoice}/evidence', [PlatformBillingController::class, 'downloadEvidence'])
            ->middleware('platform.can:platform.billing.view')
            ->name('platform.billing.invoices.evidence');

        Route::post('billing/invoices/{invoice}/pay', [PlatformBillingController::class, 'recordPayment'])
            ->middleware('platform.can:platform.billing.manage')
            ->name('platform.billing.invoices.pay');

        Route::post('billing/invoices/{invoice}/void', [PlatformBillingController::class, 'voidInvoice'])
            ->middleware('platform.can:platform.billing.manage')
            ->name('platform.billing.invoices.void');

        Route::get('staff', [PlatformStaffController::class, 'index'])
            ->middleware('platform.can:platform.staff.view')
            ->name('platform.staff.index');

        Route::post('staff', [PlatformStaffController::class, 'store'])
            ->middleware('platform.can:platform.staff.manage')
            ->name('platform.staff.store');

        Route::put('staff/{user}/roles', [PlatformStaffController::class, 'updateRoles'])
            ->middleware('platform.can:platform.staff.manage')
            ->whereNumber('user')
            ->name('platform.staff.roles.update');

        Route::post('staff/{user}/toggle-suspension', [PlatformStaffController::class, 'toggleSuspension'])
            ->middleware('platform.can:platform.staff.manage')
            ->whereNumber('user')
            ->name('platform.staff.suspension.toggle');

        Route::post('staff/{user}/terminate-sessions', [PlatformStaffController::class, 'terminateSessions'])
            ->middleware('platform.can:platform.staff.manage')
            ->whereNumber('user')
            ->name('platform.staff.sessions.terminate');

        Route::post('staff/{user}/resend-onboarding', [PlatformStaffController::class, 'resendOnboarding'])
            ->middleware('platform.can:platform.staff.manage')
            ->whereNumber('user')
            ->name('platform.staff.onboarding.resend');

        Route::delete('staff/{user}', [PlatformStaffController::class, 'destroy'])
            ->middleware('platform.can:platform.staff.manage')
            ->whereNumber('user')
            ->name('platform.staff.destroy');

        Route::post('roles', [PlatformStaffController::class, 'storeRole'])
            ->middleware('platform.can:platform.staff.manage')
            ->name('platform.roles.store');

        Route::put('roles/{platformRole}', [PlatformStaffController::class, 'updateRole'])
            ->middleware('platform.can:platform.staff.manage')
            ->whereNumber('platformRole')
            ->name('platform.roles.update');

        Route::delete('roles/{platformRole}', [PlatformStaffController::class, 'destroyRole'])
            ->middleware('platform.can:platform.staff.manage')
            ->whereNumber('platformRole')
            ->name('platform.roles.destroy');

        Route::get('audit', [PlatformAuditController::class, 'index'])
            ->middleware('platform.can:platform.audit.view')
            ->name('platform.audit.index');

        Route::get('audit/export', [PlatformAuditController::class, 'export'])
            ->middleware('platform.can:platform.audit.view')
            ->name('platform.audit.export');

        Route::get('companies/{company}/provisioning', [PlatformProvisioningController::class, 'status'])
            ->middleware('platform.can:platform.provisioning.view')
            ->name('platform.provisioning.status');

        Route::post('companies/{company}/provision', [PlatformProvisioningController::class, 'provision'])
            ->middleware('platform.can:platform.provisioning.manage')
            ->name('platform.provisioning.store');

        Route::post('companies/{company}/provision/retry', [PlatformProvisioningController::class, 'retry'])
            ->middleware('platform.can:platform.provisioning.retry')
            ->name('platform.provisioning.retry');

        Route::post('companies/{company}/provision/migrate', [PlatformProvisioningController::class, 'migrate'])
            ->middleware('platform.can:platform.provisioning.manage')
            ->name('platform.provisioning.migrate');

        Route::get('operations', [PlatformOperationsController::class, 'index'])
            ->middleware('platform.can:platform.provisioning.view')
            ->name('platform.operations.index');

        Route::post('operations/migrate-fleet', [PlatformOperationsController::class, 'migrateFleet'])
            ->middleware('platform.can:platform.provisioning.manage')
            ->name('platform.operations.migrate-fleet');

        Route::post('operations/dunning/run', [PlatformOperationsController::class, 'runDunning'])
            ->middleware('platform.can:platform.billing.manage')
            ->name('platform.operations.dunning.run');

        Route::post('operations/failed-jobs/{uuid}/retry', [PlatformOperationsController::class, 'retryFailedJob'])
            ->middleware('platform.can:platform.provisioning.manage')
            ->name('platform.operations.jobs.retry');

        Route::delete('operations/failed-jobs/{uuid}', [PlatformOperationsController::class, 'forgetFailedJob'])
            ->middleware('platform.can:platform.provisioning.manage')
            ->name('platform.operations.jobs.forget');
    });

    // Commercial Context Routes: /app/{company:slug}
    Route::prefix('app/{company:slug}')->middleware(['company.context', 'privileged.2fa:company'])->group(function () {
        Route::get('/', [CompanyWorkspaceController::class, 'index'])->name('company.workspace');

        // Company Operational Profile & Branches (Central DB)
        Route::get('settings', [CompanySettingsController::class, 'index'])
            ->middleware('company.can:commercial.company.view,read_only')
            ->name('company.settings.index');

        Route::post('settings/profile', [CompanySettingsController::class, 'updateProfile'])
            ->middleware('company.can:commercial.company.update,mutable')
            ->name('company.settings.profile.update');

        Route::post('settings/locations', [CompanySettingsController::class, 'storeLocation'])
            ->middleware('company.can:commercial.company.update,mutable')
            ->name('company.settings.locations.store');

        Route::put('settings/locations/{location}', [CompanySettingsController::class, 'updateLocation'])
            ->middleware('company.can:commercial.company.update,mutable')
            ->name('company.settings.locations.update');

        Route::post('settings/locations/{location}/primary', [CompanySettingsController::class, 'setPrimaryLocation'])
            ->middleware('company.can:commercial.company.update,mutable')
            ->name('company.settings.locations.primary');

        Route::patch('settings/locations/{location}/toggle-status', [CompanySettingsController::class, 'toggleLocationStatus'])
            ->middleware('company.can:commercial.company.update,mutable')
            ->name('company.settings.locations.toggle-status');

        Route::delete('settings/locations/{location}', [CompanySettingsController::class, 'destroyLocation'])
            ->middleware('company.can:commercial.company.update,mutable')
            ->name('company.settings.locations.destroy');

        Route::get('geocoding/search', [PlatformGeocodingController::class, 'search'])
            ->middleware(['company.can:commercial.company.view,read_only', 'throttle:30,1'])
            ->name('company.geocoding.search');

        Route::get('geocoding/reverse', [PlatformGeocodingController::class, 'reverse'])
            ->middleware(['company.can:commercial.company.view,read_only', 'throttle:30,1'])
            ->name('company.geocoding.reverse');

        // Commercial Database Routes (require active tenant connection and valid identity)
        Route::middleware(['tenant.connection'])->group(function () {
            if (app()->environment('local', 'testing')) {
                Route::get('diagnostic/tenant-identity', function (TenantConnectionManager $manager) {
                    /** @var TenantIdentity|null $identity */
                    $identity = TenantIdentity::first();

                    return response()->json([
                        'status' => 'ok',
                        'company_id' => $identity ? (int) $identity->company_id : null,
                        'tax_id' => $identity?->tax_id,
                        'schema_version' => $identity?->schema_version,
                        'is_connection_open' => $manager->isConnectionOpen(),
                    ]);
                })->middleware('company.can:inventory.products.view,read_only')->name('company.diagnostic.identity');

                Route::get('diagnostic/commercial-query', function () {
                    /** @var TenantIdentity|null $identity */
                    $identity = TenantIdentity::first();

                    return response()->json([
                        'status' => 'ok',
                        'company_id' => $identity ? (int) $identity->company_id : null,
                        'tax_id' => $identity?->tax_id,
                    ]);
                })->middleware('company.can:inventory.products.view,read_only')->name('company.diagnostic.query');
            }

            // Product Catalog Routes
            Route::prefix('catalog')->group(function () {
                Route::get('/', [ProductCatalogController::class, 'index'])
                    ->middleware('company.can:inventory.products.view,read_only')
                    ->name('company.catalog.index');

                Route::post('bootstrap-defaults', [ProductCatalogController::class, 'bootstrapDefaults'])
                    ->middleware('company.can:inventory.units.manage|inventory.prices.manage,mutable')
                    ->name('company.catalog.bootstrap-defaults');

                // Categories
                Route::post('categories', [CategoryController::class, 'store'])
                    ->middleware('company.can:inventory.categories.manage,mutable')
                    ->name('company.catalog.categories.store');

                Route::put('categories/{category}', [CategoryController::class, 'update'])
                    ->middleware('company.can:inventory.categories.manage,mutable')
                    ->name('company.catalog.categories.update');

                Route::patch('categories/{category}/status', [CategoryController::class, 'setStatus'])
                    ->middleware('company.can:inventory.categories.manage,mutable')
                    ->name('company.catalog.categories.status');

                Route::delete('categories/{category}', [CategoryController::class, 'destroy'])
                    ->middleware('company.can:inventory.categories.manage,mutable')
                    ->name('company.catalog.categories.destroy');

                // Brands
                Route::post('brands', [BrandController::class, 'store'])
                    ->middleware('company.can:inventory.brands.manage,mutable')
                    ->name('company.catalog.brands.store');

                Route::put('brands/{brand}', [BrandController::class, 'update'])
                    ->middleware('company.can:inventory.brands.manage,mutable')
                    ->name('company.catalog.brands.update');

                Route::patch('brands/{brand}/status', [BrandController::class, 'setStatus'])
                    ->middleware('company.can:inventory.brands.manage,mutable')
                    ->name('company.catalog.brands.status');

                Route::delete('brands/{brand}', [BrandController::class, 'destroy'])
                    ->middleware('company.can:inventory.brands.manage,mutable')
                    ->name('company.catalog.brands.destroy');

                // Units of measure
                Route::post('units', [UnitOfMeasureController::class, 'store'])
                    ->middleware('company.can:inventory.units.manage,mutable')
                    ->name('company.catalog.units.store');

                Route::put('units/{unit}', [UnitOfMeasureController::class, 'update'])
                    ->middleware('company.can:inventory.units.manage,mutable')
                    ->name('company.catalog.units.update');

                Route::patch('units/{unit}/status', [UnitOfMeasureController::class, 'setStatus'])
                    ->middleware('company.can:inventory.units.manage,mutable')
                    ->name('company.catalog.units.status');

                // Price Lists
                Route::post('price-lists', [PriceListController::class, 'store'])
                    ->middleware('company.can:inventory.prices.manage,mutable')
                    ->name('company.catalog.price-lists.store');

                Route::put('price-lists/{price_list}', [PriceListController::class, 'update'])
                    ->middleware('company.can:inventory.prices.manage,mutable')
                    ->name('company.catalog.price-lists.update');

                Route::patch('price-lists/{price_list}/status', [PriceListController::class, 'setStatus'])
                    ->middleware('company.can:inventory.prices.manage,mutable')
                    ->name('company.catalog.price-lists.status');

                Route::post('price-lists/{price_list}/default', [PriceListController::class, 'setDefault'])
                    ->middleware('company.can:inventory.prices.manage,mutable')
                    ->name('company.catalog.price-lists.default');

                Route::delete('price-lists/{price_list}', [PriceListController::class, 'destroy'])
                    ->middleware('company.can:inventory.prices.manage,mutable')
                    ->name('company.catalog.price-lists.destroy');

                // Products
                Route::post('products', [ProductController::class, 'store'])
                    ->middleware('company.can:inventory.products.manage,mutable')
                    ->name('company.catalog.products.store');

                Route::post('products/variants/bulk', [ProductController::class, 'storeVariantsBulk'])
                    ->middleware('company.can:inventory.products.manage,mutable')
                    ->name('company.catalog.products.variants.bulk');

                Route::put('products/{product}', [ProductController::class, 'update'])
                    ->middleware('company.can:inventory.products.manage,mutable')
                    ->name('company.catalog.products.update');

                Route::patch('products/{product}/status', [ProductController::class, 'setStatus'])
                    ->middleware('company.can:inventory.products.manage,mutable')
                    ->name('company.catalog.products.status');

                Route::delete('products/{product}', [ProductController::class, 'destroy'])
                    ->middleware('company.can:inventory.products.manage,mutable')
                    ->name('company.catalog.products.destroy');

                // Product Images
                Route::post('products/{product}/images', [ProductImageController::class, 'store'])
                    ->middleware('company.can:inventory.products.manage,mutable')
                    ->name('company.catalog.products.images.store');

                Route::post('products/{product}/images/{image}/primary', [ProductImageController::class, 'setPrimary'])
                    ->middleware('company.can:inventory.products.manage,mutable')
                    ->name('company.catalog.products.images.primary');

                Route::delete('products/{product}/images/{image}', [ProductImageController::class, 'destroy'])
                    ->middleware('company.can:inventory.products.manage,mutable')
                    ->name('company.catalog.products.images.destroy');

                // Product Presentations
                Route::post('products/{product}/presentations', [ProductPresentationController::class, 'store'])
                    ->middleware('company.can:inventory.products.manage,mutable')
                    ->name('company.catalog.products.presentations.store');

                Route::put('products/{product}/presentations/{presentation}', [ProductPresentationController::class, 'update'])
                    ->middleware('company.can:inventory.products.manage,mutable')
                    ->name('company.catalog.products.presentations.update');

                Route::delete('products/{product}/presentations/{presentation}', [ProductPresentationController::class, 'destroy'])
                    ->middleware('company.can:inventory.products.manage,mutable')
                    ->name('company.catalog.products.presentations.destroy');
            });

            // Inventory & Stock Management (Fases 17 y 20)
            Route::prefix('inventory')->group(function () {
                Route::get('/', [InventoryStockController::class, 'index'])
                    ->middleware('company.can:inventory.stock.view,read_only')
                    ->name('company.inventory.index');

                Route::post('bootstrap-default-warehouse', [InventoryStockController::class, 'bootstrapDefaultWarehouse'])
                    ->middleware('company.can:inventory.warehouses.manage,mutable')
                    ->name('company.inventory.bootstrap-default-warehouse');

                Route::post('adjust', [InventoryStockController::class, 'adjust'])
                    ->middleware('company.can:inventory.stock.adjust,mutable')
                    ->name('company.inventory.adjust');

                Route::post('transfer', [InventoryStockController::class, 'transfer'])
                    ->middleware('company.can:inventory.stock.adjust,mutable')
                    ->name('company.inventory.transfer');

                Route::post('thresholds', [InventoryStockController::class, 'updateThresholds'])
                    ->middleware('company.can:inventory.stock.adjust,mutable')
                    ->name('company.inventory.thresholds');

                Route::get('kardex/{product}', [InventoryStockController::class, 'kardex'])
                    ->middleware('company.can:inventory.stock.view,read_only')
                    ->name('company.inventory.kardex');

                Route::get('consistency', [InventoryStockController::class, 'consistency'])
                    ->middleware('company.can:inventory.stock.view,read_only')
                    ->name('company.inventory.consistency');

                // Physical Inventory Counts (Fase 20)
                Route::prefix('counts')->group(function () {
                    Route::post('/', [InventoryCountController::class, 'store'])
                        ->middleware('company.can:inventory.stock.adjust,mutable')
                        ->name('company.inventory.counts.store');

                    Route::get('{count}', [InventoryCountController::class, 'show'])
                        ->middleware('company.can:inventory.stock.view,read_only')
                        ->name('company.inventory.counts.show');

                    Route::put('{count}/items', [InventoryCountController::class, 'updateItems'])
                        ->middleware('company.can:inventory.stock.adjust,mutable')
                        ->name('company.inventory.counts.items.update');

                    Route::post('{count}/complete', [InventoryCountController::class, 'complete'])
                        ->middleware('company.can:inventory.stock.adjust,mutable')
                        ->name('company.inventory.counts.complete');

                    Route::post('{count}/cancel', [InventoryCountController::class, 'cancel'])
                        ->middleware('company.can:inventory.stock.adjust,mutable')
                        ->name('company.inventory.counts.cancel');
                });

                // Warehouses
                Route::post('warehouses', [WarehouseController::class, 'store'])
                    ->middleware('company.can:inventory.warehouses.manage,mutable')
                    ->name('company.inventory.warehouses.store');

                Route::put('warehouses/{warehouse}', [WarehouseController::class, 'update'])
                    ->middleware('company.can:inventory.warehouses.manage,mutable')
                    ->name('company.inventory.warehouses.update');

                Route::patch('warehouses/{warehouse}/status', [WarehouseController::class, 'setStatus'])
                    ->middleware('company.can:inventory.warehouses.manage,mutable')
                    ->name('company.inventory.warehouses.status');

                Route::post('warehouses/{warehouse}/default', [WarehouseController::class, 'setDefault'])
                    ->middleware('company.can:inventory.warehouses.manage,mutable')
                    ->name('company.inventory.warehouses.default');

                Route::delete('warehouses/{warehouse}', [WarehouseController::class, 'destroy'])
                    ->middleware('company.can:inventory.warehouses.manage,mutable')
                    ->name('company.inventory.warehouses.destroy');
            });

            // Purchases & Suppliers (Fase 21)
            Route::prefix('purchases')->group(function () {
                Route::get('/', [PurchaseController::class, 'index'])
                    ->middleware('company.can:purchases.orders.view,read_only')
                    ->name('company.purchases.index');

                // Suppliers
                Route::post('suppliers', [SupplierController::class, 'store'])
                    ->middleware('company.can:purchases.orders.manage,mutable')
                    ->name('company.purchases.suppliers.store');

                Route::put('suppliers/{supplier}', [SupplierController::class, 'update'])
                    ->middleware('company.can:purchases.orders.manage,mutable')
                    ->name('company.purchases.suppliers.update');

                Route::patch('suppliers/{supplier}/status', [SupplierController::class, 'setStatus'])
                    ->middleware('company.can:purchases.orders.manage,mutable')
                    ->name('company.purchases.suppliers.status');

                Route::delete('suppliers/{supplier}', [SupplierController::class, 'destroy'])
                    ->middleware('company.can:purchases.orders.manage,mutable')
                    ->name('company.purchases.suppliers.destroy');

                // Purchase Quotes
                Route::post('quotes', [PurchaseController::class, 'storeQuote'])
                    ->middleware('company.can:purchases.orders.manage,mutable')
                    ->name('company.purchases.quotes.store');

                Route::post('quotes/{quote}/convert', [PurchaseController::class, 'convertQuote'])
                    ->middleware('company.can:purchases.orders.manage,mutable')
                    ->name('company.purchases.quotes.convert');

                Route::post('quotes/{quote}/reject', [PurchaseController::class, 'rejectQuote'])
                    ->middleware('company.can:purchases.orders.manage,mutable')
                    ->name('company.purchases.quotes.reject');

                // Purchase Orders & Goods Receipts
                Route::post('orders', [PurchaseController::class, 'storeOrder'])
                    ->middleware('company.can:purchases.orders.manage,mutable')
                    ->name('company.purchases.orders.store');

                Route::get('orders/{order}', [PurchaseController::class, 'showOrder'])
                    ->middleware('company.can:purchases.orders.view,read_only')
                    ->name('company.purchases.orders.show');

                Route::post('orders/{order}/approve', [PurchaseController::class, 'approveOrder'])
                    ->middleware('company.can:purchases.orders.manage,mutable')
                    ->name('company.purchases.orders.approve');

                Route::post('orders/{order}/cancel', [PurchaseController::class, 'cancelOrder'])
                    ->middleware('company.can:purchases.orders.manage,mutable')
                    ->name('company.purchases.orders.cancel');

                Route::post('orders/{order}/receipts', [PurchaseController::class, 'storeReceipt'])
                    ->middleware('company.can:purchases.orders.manage,mutable')
                    ->name('company.purchases.orders.receipts.store');
            });

            // Customers Directory (Fase 18)
            Route::prefix('customers')->group(function () {
                Route::get('/', [CustomerController::class, 'index'])
                    ->middleware('company.can:sales.customers.view,read_only')
                    ->name('company.customers.index');

                Route::get('{customer}', [CustomerController::class, 'show'])
                    ->middleware('company.can:sales.customers.view,read_only')
                    ->name('company.customers.show');

                Route::post('/', [CustomerController::class, 'store'])
                    ->middleware('company.can:sales.customers.manage,mutable')
                    ->name('company.customers.store');

                Route::put('{customer}', [CustomerController::class, 'update'])
                    ->middleware('company.can:sales.customers.manage,mutable')
                    ->name('company.customers.update');

                Route::patch('{customer}/status', [CustomerController::class, 'setStatus'])
                    ->middleware('company.can:sales.customers.manage,mutable')
                    ->name('company.customers.status');

                Route::delete('{customer}', [CustomerController::class, 'destroy'])
                    ->middleware('company.can:sales.customers.manage,mutable')
                    ->name('company.customers.destroy');
            });

            // Sales Orders, Quotes & POS (Fases 18 y 22)
            Route::prefix('sales')->group(function () {
                Route::get('/', [SalesOrderController::class, 'index'])
                    ->middleware('company.can:sales.orders.view,read_only')
                    ->name('company.sales.index');

                Route::post('/', [SalesOrderController::class, 'store'])
                    ->middleware('company.can:sales.orders.create,mutable')
                    ->name('company.sales.store');

                Route::post('quotes', [SalesOrderController::class, 'storeQuote'])
                    ->middleware('company.can:sales.orders.create,mutable')
                    ->name('company.sales.quotes.store');

                Route::post('quotes/{quote}/convert', [SalesOrderController::class, 'convertQuote'])
                    ->middleware('company.can:sales.orders.create,mutable')
                    ->name('company.sales.quotes.convert');

                Route::post('quotes/{quote}/reject', [SalesOrderController::class, 'rejectQuote'])
                    ->middleware('company.can:sales.orders.create,mutable')
                    ->name('company.sales.quotes.reject');

                // Sales Notes (Fase 23)
                Route::post('notes', [SalesNoteController::class, 'store'])
                    ->middleware('company.can:sales.orders.create,mutable')
                    ->name('company.sales.notes.store');

                Route::get('notes/{note}', [SalesNoteController::class, 'show'])
                    ->middleware('company.can:sales.orders.view,read_only')
                    ->name('company.sales.notes.show');

                Route::post('notes/{note}/cancel', [SalesNoteController::class, 'cancel'])
                    ->middleware('company.can:sales.orders.cancel,mutable')
                    ->name('company.sales.notes.cancel');

                Route::post('{order}/confirm', [SalesOrderController::class, 'confirm'])
                    ->middleware('company.can:sales.orders.create,mutable')
                    ->name('company.sales.confirm');

                Route::post('{order}/complete', [SalesOrderController::class, 'complete'])
                    ->middleware('company.can:sales.orders.create,mutable')
                    ->name('company.sales.complete');

                Route::post('{order}/cancel', [SalesOrderController::class, 'cancel'])
                    ->middleware('company.can:sales.orders.cancel,mutable')
                    ->name('company.sales.cancel');

                Route::get('{order}', [SalesOrderController::class, 'show'])
                    ->middleware('company.can:sales.orders.view,read_only')
                    ->name('company.sales.show');
            });

            // Electronic Billing SUNAT / PSE-OSE (Fase 23)
            Route::prefix('billing')->group(function () {
                Route::get('/', [ElectronicBillingController::class, 'index'])
                    ->middleware('company.can:billing.invoices.view,read_only')
                    ->name('company.billing.index');

                Route::put('settings', [ElectronicBillingController::class, 'updateSettings'])
                    ->middleware('company.can:billing.invoices.issue,mutable')
                    ->name('company.billing.settings.update');

                Route::post('series', [ElectronicBillingController::class, 'storeSeries'])
                    ->middleware('company.can:billing.invoices.issue,mutable')
                    ->name('company.billing.series.store');

                Route::patch('series/{series}', [ElectronicBillingController::class, 'updateSeries'])
                    ->middleware('company.can:billing.invoices.issue,mutable')
                    ->name('company.billing.series.update');

                Route::post('orders/{order}/issue', [ElectronicBillingController::class, 'issueFromOrder'])
                    ->middleware('company.can:billing.invoices.issue,mutable')
                    ->name('company.billing.orders.issue');

                Route::post('notes/{note}/formalize', [ElectronicBillingController::class, 'formalizeNote'])
                    ->middleware('company.can:billing.invoices.issue,mutable')
                    ->name('company.billing.notes.formalize');

                Route::get('documents/{document}', [ElectronicBillingController::class, 'show'])
                    ->middleware('company.can:billing.invoices.view,read_only')
                    ->name('company.billing.documents.show');

                Route::get('documents/{document}/xml', [ElectronicBillingController::class, 'downloadXml'])
                    ->middleware('company.can:billing.invoices.view,read_only')
                    ->name('company.billing.documents.xml');

                Route::get('documents/{document}/cdr', [ElectronicBillingController::class, 'downloadCdr'])
                    ->middleware('company.can:billing.invoices.view,read_only')
                    ->name('company.billing.documents.cdr');

                Route::get('documents/{document}/summary-xml', [ElectronicBillingController::class, 'downloadSummaryXml'])
                    ->middleware('company.can:billing.invoices.view,read_only')
                    ->name('company.billing.documents.summary-xml');

                Route::post('documents/{document}/query-status', [ElectronicBillingController::class, 'queryStatus'])
                    ->middleware('company.can:billing.invoices.view,read_only')
                    ->name('company.billing.documents.query-status');

                Route::post('documents/{document}/retry', [ElectronicBillingController::class, 'retry'])
                    ->middleware('company.can:billing.invoices.issue,mutable')
                    ->name('company.billing.documents.retry');

                Route::post('documents/{document}/credit-note', [ElectronicBillingController::class, 'issueCreditNote'])
                    ->middleware('company.can:billing.invoices.cancel,mutable')
                    ->name('company.billing.documents.credit-note');

                Route::post('documents/{document}/debit-note', [ElectronicBillingController::class, 'issueDebitNote'])
                    ->middleware('company.can:billing.invoices.issue,mutable')
                    ->name('company.billing.documents.debit-note');

                Route::post('documents/{document}/void', [ElectronicBillingController::class, 'void'])
                    ->middleware('company.can:billing.invoices.cancel,mutable')
                    ->name('company.billing.documents.void');
            });

            // Storefront API Credentials Management (Fase 25)
            Route::prefix('integrations/storefront')->group(function () {
                Route::get('/', [StorefrontIntegrationController::class, 'index'])
                    ->middleware('company.can:storefront.api.manage,read_only')
                    ->name('company.integrations.storefront.index');

                Route::post('keys', [StorefrontIntegrationController::class, 'storeKey'])
                    ->middleware('company.can:storefront.api.manage,mutable')
                    ->name('company.integrations.storefront.keys.store');

                Route::post('keys/{key}/rotate', [StorefrontIntegrationController::class, 'rotateKey'])
                    ->middleware('company.can:storefront.api.manage,mutable')
                    ->name('company.integrations.storefront.keys.rotate');

                Route::patch('keys/{key}/toggle', [StorefrontIntegrationController::class, 'toggleKey'])
                    ->middleware('company.can:storefront.api.manage,mutable')
                    ->name('company.integrations.storefront.keys.toggle');

                Route::delete('keys/{key}', [StorefrontIntegrationController::class, 'destroyKey'])
                    ->middleware('company.can:storefront.api.manage,mutable')
                    ->name('company.integrations.storefront.keys.destroy');
            });

            // Reports & Analytics (Fase 26)
            Route::prefix('reports')->group(function () {
                Route::get('/', [ReportsController::class, 'index'])
                    ->middleware('company.can:reports.sales.view|reports.inventory.view,read_only')
                    ->name('company.reports.index');

                Route::get('export/{dataset}', [ReportsController::class, 'exportCsv'])
                    ->middleware('company.can:reports.sales.view|reports.inventory.view,read_only')
                    ->name('company.reports.export');
            });
        });

        // Commercial test endpoints to prove authorization enforcement (central policy evaluation)
        Route::get('test/inventory/view', fn () => response()->json([
            'status' => 'ok',
            'action' => 'inventory.products.view',
        ]))->middleware('company.can:inventory.products.view,read_only');

        Route::post('test/inventory/manage', fn () => response()->json([
            'status' => 'ok',
            'action' => 'inventory.products.manage',
        ]))->middleware('company.can:inventory.products.manage,mutable');

        Route::post('test/reports/export', fn () => response()->json([
            'status' => 'ok',
            'action' => 'reports.sales.view',
        ]))->middleware('company.can:reports.sales.view,read_only');

        Route::post('test/sales/create', fn () => response()->json([
            'status' => 'ok',
            'action' => 'sales.orders.create',
        ]))->middleware('company.can:sales.orders.create,mutable');

        // Members & Invitations management with granular permissions
        Route::get('members', [CompanyMemberController::class, 'index'])
            ->middleware('company.can:commercial.members.view,security_admin')
            ->name('company.members.index');

        Route::post('members/invite', [CompanyMemberController::class, 'invite'])
            ->middleware('company.can:commercial.members.invite,security_admin')
            ->name('company.members.invite');

        Route::post('members/invitations/{invitationId}/resend', [CompanyMemberController::class, 'resend'])
            ->middleware('company.can:commercial.members.invite,security_admin')
            ->name('company.members.invitations.resend');

        Route::delete('members/invitations/{invitationId}', [CompanyMemberController::class, 'cancel'])
            ->middleware('company.can:commercial.members.invite,security_admin')
            ->name('company.members.invitations.cancel');

        Route::post('members/{membership}/toggle-suspension', [CompanyMemberController::class, 'toggleSuspension'])
            ->middleware('company.can:commercial.members.suspend|commercial.members.reactivate,security_admin')
            ->name('company.members.suspension.toggle');

        Route::delete('members/{membership}', [CompanyMemberController::class, 'destroy'])
            ->middleware('company.can:commercial.members.revoke,security_admin')
            ->name('company.members.destroy');

        Route::put('members/{membership}/roles', [CompanyMemberController::class, 'updateRoles'])
            ->middleware('company.can:commercial.members.assign_roles,security_admin')
            ->name('company.members.roles.update');

        Route::patch('members/{membership}/location', [CompanyMemberController::class, 'updateLocation'])
            ->middleware('company.can:commercial.members.assign_roles,security_admin')
            ->name('company.members.location.update');

        // Company Roles CRUD with granular permissions
        Route::get('roles', [CompanyRoleController::class, 'index'])
            ->middleware('company.can:commercial.roles.view,security_admin')
            ->name('company.roles.index');

        Route::post('roles', [CompanyRoleController::class, 'store'])
            ->middleware('company.can:commercial.roles.create,security_admin')
            ->name('company.roles.store');

        Route::put('roles/{role}', [CompanyRoleController::class, 'update'])
            ->middleware('company.can:commercial.roles.update,security_admin')
            ->name('company.roles.update');

        Route::delete('roles/{role}', [CompanyRoleController::class, 'destroy'])
            ->middleware('company.can:commercial.roles.delete,security_admin')
            ->name('company.roles.destroy');

        // Ownership Transfer (initiated by owner, accepted by verified active member with 2FA)
        Route::post('ownership-transfers', [CompanyOwnershipTransferController::class, 'initiate'])
            ->middleware(['company.can:commercial.ownership.transfer,security_admin', 'password.confirm'])
            ->name('company.ownership-transfers.initiate');

        Route::post('ownership-transfers/cancel', [CompanyOwnershipTransferController::class, 'cancel'])
            ->middleware('company.can:commercial.ownership.transfer,security_admin')
            ->name('company.ownership-transfers.cancel');

        Route::get('ownership-transfers/{token}', [CompanyOwnershipTransferController::class, 'show'])
            ->name('company.ownership-transfers.show');

        Route::post('ownership-transfers/{token}/accept', [CompanyOwnershipTransferController::class, 'accept'])
            ->middleware('password.confirm')
            ->name('company.ownership-transfers.accept');
    });

    Route::post('invitations/{token}/accept', [CompanyInvitationController::class, 'accept'])->name('invitations.accept');
});

// Public Two-Factor Email Code Resend route
Route::post('two-factor-challenge/resend', [TwoFactorEmailCodeController::class, 'resendChallenge'])
    ->middleware(['guest:'.config('fortify.guard', 'web'), 'throttle:3,1'])
    ->name('two-factor.login.resend');

// Public Invitation acceptance routes
Route::get('invitations/{token}', [CompanyInvitationController::class, 'show'])->name('invitations.show');
Route::post('invitations/{token}/register', [CompanyInvitationController::class, 'registerAndAccept'])->name('invitations.register');

require __DIR__.'/settings.php';
