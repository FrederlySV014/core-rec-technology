<?php

namespace App\Modules\Companies\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Catalog\Models\Product;
use App\Modules\Companies\Models\Company;
use App\Modules\Inventory\Models\ProductStock;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class CompanyWorkspaceController extends Controller
{
    public function __construct(
        protected TenantConnectionManager $tenantConnectionManager
    ) {}

    /**
     * Display the commercial mission control dashboard (Workspace).
     */
    public function index(Request $request, Company $company): Response|JsonResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;

        $isProvisioned = $effectiveCompany->technical_provisioning_status === ProvisioningStatus::Ready
            && $effectiveCompany->databaseConnection !== null;

        $metrics = [
            'today_sales_total' => 0.0,
            'today_sales_count' => 0,
            'month_sales_total' => 0.0,
            'total_orders_count' => 0,
            'inventory_valuation' => 0.0,
            'total_stock_units' => 0.0,
            'low_stock_count' => 0,
            'out_of_stock_count' => 0,
            'warehouses_count' => 0,
            'products_count' => 0,
            'customers_count' => 0,
        ];

        $criticalStockAlerts = [];
        $recentSales = [];

        if ($isProvisioned) {
            try {
                if (! $this->tenantConnectionManager->hasActiveTenant() || $this->tenantConnectionManager->getActiveCompany()?->id !== $effectiveCompany->id) {
                    $this->tenantConnectionManager->connect($effectiveCompany);
                }

                $today = Carbon::today();
                $startOfMonth = Carbon::now()->startOfMonth();

                // Sales Metrics
                $todaySales = SalesOrder::whereDate('created_at', $today)->where('status', 'completed');
                $metrics['today_sales_total'] = (float) $todaySales->sum('total_amount');
                $metrics['today_sales_count'] = $todaySales->count();

                $monthSales = SalesOrder::where('created_at', '>=', $startOfMonth)->where('status', 'completed');
                $metrics['month_sales_total'] = (float) $monthSales->sum('total_amount');
                $metrics['total_orders_count'] = SalesOrder::count();

                // Inventory Metrics
                $allStocks = ProductStock::with('product')->get();
                $metrics['total_stock_units'] = (float) $allStocks->sum('current_quantity');
                $metrics['inventory_valuation'] = (float) $allStocks->sum(function (ProductStock $s) {
                    $cost = $s->product->cost_price ? (float) $s->product->cost_price : 0.0;

                    return (float) $s->current_quantity * $cost;
                });
                $metrics['low_stock_count'] = $allStocks->filter(fn (ProductStock $s) => $s->isLowStock())->count();

                $activeProducts = Product::where('is_active', true)->with(['stocks.warehouse', 'unitOfMeasure'])->get();
                $metrics['products_count'] = $activeProducts->count();
                $metrics['out_of_stock_count'] = $activeProducts->filter(fn (Product $p) => $p->total_stock <= 0)->count();

                $metrics['warehouses_count'] = Warehouse::where('is_active', true)->count();
                $metrics['customers_count'] = Customer::where('is_active', true)->count();

                // Critical Stock Alerts (Top 5 items with low stock or depleted)
                $criticalStockAlerts = $activeProducts
                    ->filter(fn (Product $p) => $p->total_stock <= 0 || $p->stocks->contains(fn (ProductStock $s) => $s->isLowStock()))
                    ->take(5)
                    ->map(fn (Product $p) => [
                        'id' => $p->id,
                        'sku' => $p->sku,
                        'name' => $p->name,
                        'unit_code' => $p->unitOfMeasure->code,
                        'total_stock' => $p->total_stock,
                        'is_out_of_stock' => $p->total_stock <= 0,
                    ])
                    ->values()
                    ->all();

                // Recent Sales (Top 5 orders)
                $recentSales = SalesOrder::with(['customer', 'warehouse'])
                    ->orderByDesc('created_at')
                    ->limit(5)
                    ->get()
                    ->map(fn (SalesOrder $o) => [
                        'id' => $o->id,
                        'order_number' => $o->order_number,
                        'customer_name' => $o->customer ? $o->customer->name : 'Clientes Varios',
                        'warehouse_name' => $o->warehouse->name,
                        'total_amount' => (float) $o->total_amount,
                        'payment_method_label' => $o->payment_method->label(),
                        'created_at' => $o->created_at?->format('H:i - d/m'),
                    ]);
            } catch (Throwable) {
                // If tenant query fails (e.g. database still initializing), keep defaults
            } finally {
                $this->tenantConnectionManager->disconnect();
            }
        }

        // Compute available quick action buttons based on user permissions
        $permissions = [
            'can_manage_products' => $context instanceof CompanyContext && $context->hasPermission('inventory.products.manage'),
            'can_view_catalog' => $context instanceof CompanyContext && $context->hasPermission('inventory.products.view'),
            'can_adjust_stock' => $context instanceof CompanyContext && $context->hasPermission('inventory.stock.adjust'),
            'can_view_inventory' => $context instanceof CompanyContext && $context->hasPermission('inventory.stock.view'),
            'can_create_sale' => $context instanceof CompanyContext && $context->hasPermission('sales.orders.create'),
            'can_view_sales' => $context instanceof CompanyContext && $context->hasPermission('sales.orders.view'),
            'can_manage_customers' => $context instanceof CompanyContext && $context->hasPermission('sales.customers.manage'),
            'can_view_customers' => $context instanceof CompanyContext && $context->hasPermission('sales.customers.view'),
            'can_manage_members' => $context instanceof CompanyContext && $context->hasPermission('commercial.members.manage'),
        ];

        $props = [
            'company' => [
                'legal_name' => $effectiveCompany->legal_name,
                'trade_name' => $effectiveCompany->trade_name,
                'slug' => $effectiveCompany->slug,
                'tax_id' => $effectiveCompany->tax_id,
                'tax_id_type' => $effectiveCompany->tax_id_type,
            ],
            'license' => [
                'status' => $context ? $context->effectiveLicense->validityStatus->value : 'active',
                'is_read_only' => $context instanceof CompanyContext ? $context->isReadOnly : false,
                'plan_name' => $context ? $context->effectiveLicense->license?->plan_name : 'Plan Comercial',
                'enabled_modules' => $context ? $context->enabledModuleSlugs : [],
            ],
            'is_database_provisioned' => $isProvisioned,
            'database_status' => $effectiveCompany->technical_provisioning_status->value,
            'metrics' => $metrics,
            'critical_stock_alerts' => $criticalStockAlerts,
            'recent_sales' => $recentSales,
            'permissions' => $permissions,
            'effective_permissions' => $context ? $context->effectivePermissionSlugs : [],
        ];

        if ($request->wantsJson()) {
            return response()->json($props);
        }

        return Inertia::render('company/workspace', $props);
    }
}
