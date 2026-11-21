<?php

use App\Http\Controllers\Auth\CompanyInvitationController;
use App\Http\Controllers\Company\CompanyMemberController;
use App\Http\Controllers\Company\CompanyOwnershipTransferController;
use App\Http\Controllers\Company\CompanyRoleController;
use App\Http\Controllers\Platform\PlatformBillingController;
use App\Http\Controllers\Platform\PlatformCompanyController;
use App\Http\Controllers\Platform\PlatformDashboardController;
use App\Http\Controllers\Platform\PlatformLicenseController;
use App\Http\Controllers\Platform\PlatformProvisioningController;
use App\Http\Controllers\Platform\PlatformStaffController;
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
use App\Modules\Inventory\Http\Controllers\InventoryStockController;
use App\Modules\Inventory\Http\Controllers\WarehouseController;
use App\Modules\Sales\Http\Controllers\CustomerController;
use App\Modules\Sales\Http\Controllers\SalesOrderController;
use App\Modules\Tenancy\Models\TenantIdentity;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Illuminate\Support\Facades\Route;

Route::model('membership', Membership::class);
Route::model('role', CompanyRole::class);

Route::inertia('/', 'welcome')->name('home');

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

        Route::get('billing', [PlatformBillingController::class, 'index'])
            ->middleware('platform.can:platform.billing.view')
            ->name('platform.billing.index');

        Route::post('billing/plans', [PlatformBillingController::class, 'storePlan'])
            ->middleware('platform.can:platform.billing.manage')
            ->name('platform.billing.plans.store');

        Route::put('billing/plans/{plan}', [PlatformBillingController::class, 'updatePlan'])
            ->middleware('platform.can:platform.billing.manage')
            ->name('platform.billing.plans.update');

        Route::post('billing/invoices', [PlatformBillingController::class, 'storeInvoice'])
            ->middleware('platform.can:platform.billing.manage')
            ->name('platform.billing.invoices.store');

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
            ->name('platform.staff.roles.update');

        Route::post('staff/{user}/toggle-suspension', [PlatformStaffController::class, 'toggleSuspension'])
            ->middleware('platform.can:platform.staff.manage')
            ->name('platform.staff.suspension.toggle');

        Route::delete('staff/{user}', [PlatformStaffController::class, 'destroy'])
            ->middleware('platform.can:platform.staff.manage')
            ->name('platform.staff.destroy');

        Route::get('audit', [PlatformStaffController::class, 'audit'])
            ->middleware('platform.can:platform.audit.view')
            ->name('platform.audit.index');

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
    });

    // Commercial Context Routes: /app/{company:slug}
    Route::prefix('app/{company:slug}')->middleware(['company.context', 'privileged.2fa:company'])->group(function () {
        Route::get('/', [CompanyWorkspaceController::class, 'index'])->name('company.workspace');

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

            // Inventory & Stock Management (Fase 17)
            Route::prefix('inventory')->group(function () {
                Route::get('/', [InventoryStockController::class, 'index'])
                    ->middleware('company.can:inventory.stock.view,read_only')
                    ->name('company.inventory.index');

                Route::post('adjust', [InventoryStockController::class, 'adjust'])
                    ->middleware('company.can:inventory.stock.adjust,mutable')
                    ->name('company.inventory.adjust');

                Route::get('kardex/{product}', [InventoryStockController::class, 'kardex'])
                    ->middleware('company.can:inventory.stock.view,read_only')
                    ->name('company.inventory.kardex');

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

            // Customers Directory (Fase 18)
            Route::prefix('customers')->group(function () {
                Route::get('/', [CustomerController::class, 'index'])
                    ->middleware('company.can:sales.customers.view,read_only')
                    ->name('company.customers.index');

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

            // Sales Orders & POS (Fase 18)
            Route::prefix('sales')->group(function () {
                Route::get('/', [SalesOrderController::class, 'index'])
                    ->middleware('company.can:sales.orders.view,read_only')
                    ->name('company.sales.index');

                Route::post('/', [SalesOrderController::class, 'store'])
                    ->middleware('company.can:sales.orders.create,mutable')
                    ->name('company.sales.store');

                Route::get('{order}', [SalesOrderController::class, 'show'])
                    ->middleware('company.can:sales.orders.view,read_only')
                    ->name('company.sales.show');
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

// Public Invitation acceptance routes
Route::get('invitations/{token}', [CompanyInvitationController::class, 'show'])->name('invitations.show');
Route::post('invitations/{token}/register', [CompanyInvitationController::class, 'registerAndAccept'])->name('invitations.register');

require __DIR__.'/settings.php';
