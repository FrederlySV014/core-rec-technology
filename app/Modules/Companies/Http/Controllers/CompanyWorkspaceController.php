<?php

namespace App\Modules\Companies\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Catalog\Models\Product;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Models\CompanyLocation;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Models\Membership;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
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

        $databaseConnectionError = false;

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

                $todayStart = Carbon::today();
                $startOfMonth = Carbon::now()->startOfMonth();

                /** @var object{orders_count: int|string, total_sum: float|string}|null $todaySalesSummary */
                $todaySalesSummary = DB::connection('tenant')
                    ->table('sales_orders')
                    ->where('created_at', '>=', $todayStart)
                    ->whereIn('status', ['confirmed', 'completed'])
                    ->selectRaw('COUNT(*) as orders_count, COALESCE(SUM(total_amount), 0) as total_sum')
                    ->first();

                $metrics['today_sales_count'] = $todaySalesSummary !== null ? (int) $todaySalesSummary->orders_count : 0;
                $metrics['today_sales_total'] = $todaySalesSummary !== null ? (float) $todaySalesSummary->total_sum : 0.0;

                $metrics['month_sales_total'] = (float) SalesOrder::where('created_at', '>=', $startOfMonth)
                    ->whereIn('status', ['confirmed', 'completed'])
                    ->sum('total_amount');
                $metrics['total_orders_count'] = SalesOrder::whereIn('status', ['confirmed', 'completed'])->count();

                /** @var object{total_units: string|int|float, valuation: string|int|float}|null $stockAgg */
                $stockAgg = DB::connection('tenant')
                    ->table('product_stocks as ps')
                    ->join('products as p', 'p.id', '=', 'ps.product_id')
                    ->where('p.is_active', true)
                    ->where('p.item_type', '!=', 'service')
                    ->selectRaw('COALESCE(SUM(ps.current_quantity), 0) as total_units, COALESCE(SUM(ps.current_quantity * COALESCE(p.cost_price, 0)), 0) as valuation')
                    ->first();

                $metrics['total_stock_units'] = (float) ($stockAgg->total_units ?? 0.0);
                $metrics['inventory_valuation'] = (float) ($stockAgg->valuation ?? 0.0);

                $metrics['low_stock_count'] = (int) DB::connection('tenant')
                    ->table('product_stocks as ps')
                    ->join('products as p', 'p.id', '=', 'ps.product_id')
                    ->where('p.is_active', true)
                    ->where('p.item_type', '!=', 'service')
                    ->where('ps.min_quantity', '>', 0)
                    ->whereColumn('ps.current_quantity', '<=', 'ps.min_quantity')
                    ->count();

                $metrics['products_count'] = Product::where('is_active', true)->count();

                $metrics['out_of_stock_count'] = (int) DB::connection('tenant')
                    ->table('products as p')
                    ->where('p.is_active', true)
                    ->where('p.item_type', '!=', 'service')
                    ->whereRaw('COALESCE((SELECT SUM(ps.current_quantity) FROM product_stocks ps WHERE ps.product_id = p.id), 0) <= 0')
                    ->count();

                $metrics['warehouses_count'] = Warehouse::where('is_active', true)->count();
                $metrics['customers_count'] = Customer::where('is_active', true)->count();

                $stockSubquery = DB::connection('tenant')
                    ->table('product_stocks')
                    ->selectRaw('product_id, COALESCE(SUM(current_quantity), 0) as total_stock, MAX(CASE WHEN min_quantity > 0 AND current_quantity <= min_quantity THEN 1 ELSE 0 END) as has_low_stock')
                    ->groupBy('product_id');

                $criticalStockAlerts = DB::connection('tenant')
                    ->table('products as p')
                    ->join('units_of_measure as u', 'u.id', '=', 'p.unit_of_measure_id')
                    ->leftJoinSub($stockSubquery, 'agg', fn ($join) => $join->on('agg.product_id', '=', 'p.id'))
                    ->where('p.is_active', true)
                    ->where('p.item_type', '!=', 'service')
                    ->where(function ($query): void {
                        $query->whereRaw('COALESCE(agg.total_stock, 0) <= 0')
                            ->orWhereRaw('COALESCE(agg.has_low_stock, 0) = 1');
                    })
                    ->selectRaw('p.id, p.sku, p.name, u.code as unit_code, COALESCE(agg.total_stock, 0) as total_stock')
                    ->orderByRaw('COALESCE(agg.total_stock, 0) ASC, p.id ASC')
                    ->limit(5)
                    ->get()
                    ->map(function (object $row): array {
                        $totalStock = (float) $row->total_stock;

                        return [
                            'id' => (int) $row->id,
                            'sku' => (string) $row->sku,
                            'name' => (string) $row->name,
                            'unit_code' => (string) $row->unit_code,
                            'total_stock' => $totalStock,
                            'is_out_of_stock' => $totalStock <= 0,
                        ];
                    })
                    ->values()
                    ->all();

                $recentSales = SalesOrder::with(['customer:id,name', 'warehouse:id,name'])
                    ->whereIn('status', ['confirmed', 'completed'])
                    ->orderByDesc('created_at')
                    ->limit(5)
                    ->get()
                    ->map(fn (SalesOrder $o): array => [
                        'id' => $o->id,
                        'order_number' => $o->order_number,
                        'customer_name' => $o->customer ? $o->customer->name : 'Clientes Varios',
                        'warehouse_name' => $o->warehouse->name,
                        'total_amount' => (float) $o->total_amount,
                        'payment_method_label' => $o->payment_method->label(),
                        'source_channel' => $o->source_channel,
                        'created_at' => $o->created_at?->format('H:i - d/m'),
                    ])
                    ->values()
                    ->all();
            } catch (Throwable $e) {
                $databaseConnectionError = true;
                Log::warning('Workspace tenant metrics query failed.', [
                    'company_id' => $effectiveCompany->id,
                    'slug' => $effectiveCompany->slug,
                    'error' => $e->getMessage(),
                ]);
            } finally {
                $this->tenantConnectionManager->disconnect();
            }
        }

        // Central organizational & capacity metrics
        $activeUsersCount = Membership::where('company_id', $effectiveCompany->id)
            ->where('status', MembershipStatus::Active->value)
            ->count();

        $activeLocationsCount = CompanyLocation::where('company_id', $effectiveCompany->id)
            ->where('is_active', true)
            ->count();

        $totalLocationsCount = CompanyLocation::where('company_id', $effectiveCompany->id)->count();

        /** @var CompanyLocation|null $primaryLocation */
        $primaryLocation = CompanyLocation::where('company_id', $effectiveCompany->id)
            ->where('is_primary', true)
            ->with('manager:id,name')
            ->first();

        $licenseModel = $context?->effectiveLicense->license;
        $expiresAt = $licenseModel?->expires_at;
        $daysRemaining = $expiresAt !== null
            ? (int) now()->startOfDay()->diffInDays($expiresAt->copy()->startOfDay(), false)
            : null;

        // Compute available quick action buttons based on user permissions and enabled modules
        $permissions = [
            'can_view_company' => $context instanceof CompanyContext && $context->hasPermission('commercial.company.view'),
            'can_update_company' => $context instanceof CompanyContext && $context->hasPermission('commercial.company.update'),
            'can_manage_products' => $context instanceof CompanyContext && $context->hasPermission('inventory.products.manage'),
            'can_view_catalog' => $context instanceof CompanyContext && $context->isModuleEnabled('inventory') && $context->hasPermission('inventory.products.view'),
            'can_adjust_stock' => $context instanceof CompanyContext && $context->isModuleEnabled('inventory') && $context->hasPermission('inventory.stock.adjust'),
            'can_view_inventory' => $context instanceof CompanyContext && $context->isModuleEnabled('inventory') && $context->hasPermission('inventory.stock.view'),
            'can_view_purchases' => $context instanceof CompanyContext && $context->isModuleEnabled('purchases') && $context->hasPermission('purchases.orders.view'),
            'can_create_sale' => $context instanceof CompanyContext && $context->isModuleEnabled('sales') && $context->hasPermission('sales.orders.create'),
            'can_view_sales' => $context instanceof CompanyContext && $context->isModuleEnabled('sales') && $context->hasPermission('sales.orders.view'),
            'can_manage_customers' => $context instanceof CompanyContext && $context->isModuleEnabled('sales') && $context->hasPermission('sales.customers.manage'),
            'can_view_customers' => $context instanceof CompanyContext && $context->isModuleEnabled('sales') && $context->hasPermission('sales.customers.view'),
            'can_view_billing' => $context instanceof CompanyContext && $context->isModuleEnabled('sunat_billing') && $context->hasPermission('billing.invoices.view'),
            'can_manage_storefront' => $context instanceof CompanyContext && $context->isModuleEnabled('storefront_api') && $context->hasPermission('storefront.api.manage'),
            'can_view_reports' => $context instanceof CompanyContext && $context->isModuleEnabled('reports') && ($context->hasPermission('reports.sales.view') || $context->hasPermission('reports.inventory.view')),
            'can_manage_members' => $context instanceof CompanyContext && $context->hasPermission('commercial.members.view'),
            'can_manage_roles' => $context instanceof CompanyContext && $context->hasPermission('commercial.roles.view'),
        ];

        $props = [
            'company' => [
                'legal_name' => $effectiveCompany->legal_name,
                'trade_name' => $effectiveCompany->trade_name,
                'slug' => $effectiveCompany->slug,
                'country_code' => $effectiveCompany->country_code,
                'tax_id' => $effectiveCompany->tax_id,
                'tax_id_type' => $effectiveCompany->tax_id_type,
                'logo_url' => $effectiveCompany->logoUrl(),
                'cover_image_url' => $effectiveCompany->coverImageUrl(),
                'currency' => CountryFiscalRegistry::currencyForCountry($effectiveCompany->country_code),
            ],
            'license' => [
                'status' => $context ? $context->effectiveLicense->validityStatus->value : 'active',
                'is_read_only' => $context instanceof CompanyContext ? $context->isReadOnly : false,
                'plan_name' => $licenseModel !== null ? $licenseModel->plan_name : 'Plan Comercial',
                'expires_at' => $expiresAt?->toIso8601String(),
                'days_remaining' => $daysRemaining,
                'max_users' => $licenseModel?->max_users,
                'max_branches' => $licenseModel?->max_branches,
                'grace_period_days' => $licenseModel !== null ? $licenseModel->grace_period_days : 0,
                'enabled_modules' => $context ? $context->enabledModuleSlugs : [],
            ],
            'capacity' => [
                'active_users_count' => $activeUsersCount,
                'max_users' => $licenseModel?->max_users,
                'active_locations_count' => $activeLocationsCount,
                'total_locations_count' => $totalLocationsCount,
                'max_branches' => $licenseModel?->max_branches,
            ],
            'primary_location' => $primaryLocation ? [
                'id' => $primaryLocation->id,
                'name' => $primaryLocation->name,
                'code' => $primaryLocation->code,
                'sunat_establishment_code' => $primaryLocation->sunat_establishment_code,
                'address' => $primaryLocation->address,
                'district' => $primaryLocation->district,
                'city_province' => $primaryLocation->city_province,
                'phone' => $primaryLocation->phone,
                'manager_display' => $primaryLocation->manager !== null ? $primaryLocation->manager->name : $primaryLocation->manager_name,
            ] : null,
            'is_database_provisioned' => $isProvisioned,
            'database_connection_error' => $databaseConnectionError,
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
