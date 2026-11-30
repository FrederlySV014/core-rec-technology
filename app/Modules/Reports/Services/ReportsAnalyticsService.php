<?php

namespace App\Modules\Reports\Services;

use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Purchases\Enums\PurchaseOrderStatus;
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\SunatBilling\Enums\ElectronicDocumentStatus;
use App\Modules\SunatBilling\Enums\ElectronicDocumentType;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class ReportsAnalyticsService
{
    /**
     * Validated commercial sale statuses included in revenue & profitability metrics.
     *
     * @var list<string>
     */
    private const EFFECTIVE_SALE_STATUSES = ['confirmed', 'completed'];

    /**
     * Build comprehensive sales analytics for the selected period and filters.
     *
     * @return array{
     *     summary: array{
     *         orders_count: int,
     *         gross_sales: float,
     *         net_subtotal: float,
     *         tax_collected: float,
     *         discounts_total: float,
     *         average_ticket: float,
     *         previous_period_sales: float,
     *         growth_percent: float|null,
     *         cancelled_count: int,
     *         cancelled_total: float,
     *         sales_notes_count: int,
     *         sales_notes_total: float
     *     },
     *     daily_trend: list<array{
     *         date: string,
     *         label: string,
     *         orders_count: int,
     *         total_amount: float
     *     }>,
     *     by_payment_method: list<array{
     *         method: string,
     *         label: string,
     *         orders_count: int,
     *         total_amount: float,
     *         share_percent: float
     *     }>,
     *     by_channel: list<array{
     *         channel: string,
     *         label: string,
     *         orders_count: int,
     *         total_amount: float,
     *         share_percent: float
     *     }>,
     *     by_warehouse: list<array{
     *         warehouse_id: int,
     *         warehouse_name: string,
     *         orders_count: int,
     *         total_amount: float,
     *         share_percent: float
     *     }>,
     *     top_customers: list<array{
     *         customer_id: int|null,
     *         customer_name: string,
     *         document_number: string|null,
     *         orders_count: int,
     *         total_amount: float
     *     }>
     * }
     */
    public function salesAnalytics(Carbon $from, Carbon $to, ?int $warehouseId, string $channel): array
    {
        $fromStart = $from->copy()->startOfDay();
        $toEnd = $to->copy()->endOfDay();

        /** @var object{orders_count: int|string, gross_sales: float|string, net_subtotal: float|string, tax_collected: float|string, discounts_total: float|string}|null $agg */
        $agg = $this->baseSalesQuery($fromStart, $toEnd, $warehouseId, $channel)
            ->whereIn('so.status', self::EFFECTIVE_SALE_STATUSES)
            ->selectRaw('COUNT(*) as orders_count, COALESCE(SUM(so.total_amount), 0) as gross_sales, COALESCE(SUM(so.subtotal), 0) as net_subtotal, COALESCE(SUM(so.tax_amount), 0) as tax_collected, COALESCE(SUM(so.discount_amount), 0) as discounts_total')
            ->first();

        $ordersCount = $agg !== null ? (int) $agg->orders_count : 0;
        $grossSales = $agg !== null ? round((float) $agg->gross_sales, 2) : 0.0;
        $netSubtotal = $agg !== null ? round((float) $agg->net_subtotal, 2) : 0.0;
        $taxCollected = $agg !== null ? round((float) $agg->tax_collected, 2) : 0.0;
        $discountsTotal = $agg !== null ? round((float) $agg->discounts_total, 2) : 0.0;
        $averageTicket = $ordersCount > 0 ? round($grossSales / $ordersCount, 2) : 0.0;

        // Previous period comparison of equal day span
        $days = max(1, (int) $fromStart->diffInDays($toEnd->copy()->startOfDay()) + 1);
        $prevTo = $fromStart->copy()->subDay()->endOfDay();
        $prevFrom = $prevTo->copy()->subDays($days - 1)->startOfDay();

        $prevSales = round((float) $this->baseSalesQuery($prevFrom, $prevTo, $warehouseId, $channel)
            ->whereIn('so.status', self::EFFECTIVE_SALE_STATUSES)
            ->sum('so.total_amount'), 2);

        $growthPercent = $prevSales > 0.0
            ? round((($grossSales - $prevSales) / $prevSales) * 100, 1)
            : null;

        /** @var object{cancelled_count: int|string, cancelled_total: float|string}|null $cancelledAgg */
        $cancelledAgg = $this->baseSalesQuery($fromStart, $toEnd, $warehouseId, $channel)
            ->where('so.status', 'cancelled')
            ->selectRaw('COUNT(*) as cancelled_count, COALESCE(SUM(so.total_amount), 0) as cancelled_total')
            ->first();

        $cancelledCount = $cancelledAgg !== null ? (int) $cancelledAgg->cancelled_count : 0;
        $cancelledTotal = $cancelledAgg !== null ? round((float) $cancelledAgg->cancelled_total, 2) : 0.0;

        $salesNotesCount = 0;
        $salesNotesTotal = 0.0;

        if ($channel !== 'storefront_api') {
            $notesQuery = DB::connection('tenant')
                ->table('sales_notes')
                ->whereBetween('created_at', [$fromStart, $toEnd])
                ->where('status', 'issued');

            if ($warehouseId !== null) {
                $notesQuery->where('warehouse_id', $warehouseId);
            }

            /** @var object{notes_count: int|string, notes_total: float|string}|null $notesAgg */
            $notesAgg = $notesQuery
                ->selectRaw('COUNT(*) as notes_count, COALESCE(SUM(total_amount), 0) as notes_total')
                ->first();

            $salesNotesCount = $notesAgg !== null ? (int) $notesAgg->notes_count : 0;
            $salesNotesTotal = $notesAgg !== null ? round((float) $notesAgg->notes_total, 2) : 0.0;
        }

        $dailyRows = $this->baseSalesQuery($fromStart, $toEnd, $warehouseId, $channel)
            ->whereIn('so.status', self::EFFECTIVE_SALE_STATUSES)
            ->selectRaw("TO_CHAR(so.created_at, 'YYYY-MM-DD') as sale_date, COUNT(*) as orders_count, COALESCE(SUM(so.total_amount), 0) as total_amount")
            ->groupByRaw("TO_CHAR(so.created_at, 'YYYY-MM-DD')")
            ->orderByRaw("TO_CHAR(so.created_at, 'YYYY-MM-DD') ASC")
            ->get();

        $dailyTrend = [];
        foreach ($dailyRows as $row) {
            $dateStr = (string) $row->sale_date;
            $dailyTrend[] = [
                'date' => $dateStr,
                'label' => Carbon::createFromFormat('Y-m-d', $dateStr)?->format('d/m') ?? $dateStr,
                'orders_count' => (int) $row->orders_count,
                'total_amount' => round((float) $row->total_amount, 2),
            ];
        }

        $paymentRows = $this->baseSalesQuery($fromStart, $toEnd, $warehouseId, $channel)
            ->whereIn('so.status', self::EFFECTIVE_SALE_STATUSES)
            ->selectRaw('so.payment_method, COUNT(*) as orders_count, COALESCE(SUM(so.total_amount), 0) as total_amount')
            ->groupBy('so.payment_method')
            ->orderByDesc('total_amount')
            ->get();

        $byPaymentMethod = [];
        foreach ($paymentRows as $row) {
            $methodCode = (string) $row->payment_method;
            $amount = round((float) $row->total_amount, 2);
            $byPaymentMethod[] = [
                'method' => $methodCode,
                'label' => PaymentMethod::tryFrom($methodCode)?->label() ?? ucfirst($methodCode),
                'orders_count' => (int) $row->orders_count,
                'total_amount' => $amount,
                'share_percent' => $grossSales > 0.0 ? round(($amount / $grossSales) * 100, 1) : 0.0,
            ];
        }

        $channelRows = $this->baseSalesQuery($fromStart, $toEnd, $warehouseId, $channel)
            ->whereIn('so.status', self::EFFECTIVE_SALE_STATUSES)
            ->selectRaw('so.source_channel, COUNT(*) as orders_count, COALESCE(SUM(so.total_amount), 0) as total_amount')
            ->groupBy('so.source_channel')
            ->orderByDesc('total_amount')
            ->get();

        $byChannel = [];
        foreach ($channelRows as $row) {
            $channelCode = (string) $row->source_channel;
            $amount = round((float) $row->total_amount, 2);
            $byChannel[] = [
                'channel' => $channelCode,
                'label' => $this->channelLabel($channelCode),
                'orders_count' => (int) $row->orders_count,
                'total_amount' => $amount,
                'share_percent' => $grossSales > 0.0 ? round(($amount / $grossSales) * 100, 1) : 0.0,
            ];
        }

        $warehouseRows = $this->baseSalesQuery($fromStart, $toEnd, $warehouseId, $channel)
            ->join('warehouses as w', 'w.id', '=', 'so.warehouse_id')
            ->whereIn('so.status', self::EFFECTIVE_SALE_STATUSES)
            ->selectRaw('w.id as warehouse_id, w.name as warehouse_name, COUNT(*) as orders_count, COALESCE(SUM(so.total_amount), 0) as total_amount')
            ->groupBy('w.id', 'w.name')
            ->orderByDesc('total_amount')
            ->get();

        $byWarehouse = [];
        foreach ($warehouseRows as $row) {
            $amount = round((float) $row->total_amount, 2);
            $byWarehouse[] = [
                'warehouse_id' => (int) $row->warehouse_id,
                'warehouse_name' => (string) $row->warehouse_name,
                'orders_count' => (int) $row->orders_count,
                'total_amount' => $amount,
                'share_percent' => $grossSales > 0.0 ? round(($amount / $grossSales) * 100, 1) : 0.0,
            ];
        }

        $customerRows = $this->baseSalesQuery($fromStart, $toEnd, $warehouseId, $channel)
            ->leftJoin('customers as c', 'c.id', '=', 'so.customer_id')
            ->whereIn('so.status', self::EFFECTIVE_SALE_STATUSES)
            ->selectRaw("so.customer_id, COALESCE(c.name, 'Clientes Varios') as customer_name, c.document_number, COUNT(*) as orders_count, COALESCE(SUM(so.total_amount), 0) as total_amount")
            ->groupBy('so.customer_id', 'c.name', 'c.document_number')
            ->orderByDesc('total_amount')
            ->limit(10)
            ->get();

        $topCustomers = [];
        foreach ($customerRows as $row) {
            $topCustomers[] = [
                'customer_id' => $row->customer_id !== null ? (int) $row->customer_id : null,
                'customer_name' => (string) $row->customer_name,
                'document_number' => $row->document_number !== null ? (string) $row->document_number : null,
                'orders_count' => (int) $row->orders_count,
                'total_amount' => round((float) $row->total_amount, 2),
            ];
        }

        return [
            'summary' => [
                'orders_count' => $ordersCount,
                'gross_sales' => $grossSales,
                'net_subtotal' => $netSubtotal,
                'tax_collected' => $taxCollected,
                'discounts_total' => $discountsTotal,
                'average_ticket' => $averageTicket,
                'previous_period_sales' => $prevSales,
                'growth_percent' => $growthPercent,
                'cancelled_count' => $cancelledCount,
                'cancelled_total' => $cancelledTotal,
                'sales_notes_count' => $salesNotesCount,
                'sales_notes_total' => $salesNotesTotal,
            ],
            'daily_trend' => $dailyTrend,
            'by_payment_method' => $byPaymentMethod,
            'by_channel' => $byChannel,
            'by_warehouse' => $byWarehouse,
            'top_customers' => $topCustomers,
        ];
    }

    /**
     * Build margin and COGS profitability analytics (calculated on net revenue excluding tax).
     *
     * @return array{
     *     summary: array{
     *         units_sold: float,
     *         net_revenue: float,
     *         total_billed: float,
     *         estimated_cost: float,
     *         gross_profit: float,
     *         margin_percent: float,
     *         products_without_cost_count: int
     *     },
     *     top_products: list<array{
     *         product_id: int,
     *         sku: string,
     *         name: string,
     *         category_name: string,
     *         units_sold: float,
     *         net_revenue: float,
     *         estimated_cost: float,
     *         gross_profit: float,
     *         margin_percent: float,
     *         has_cost_price: bool
     *     }>,
     *     by_category: list<array{
     *         category_name: string,
     *         units_sold: float,
     *         net_revenue: float,
     *         estimated_cost: float,
     *         gross_profit: float,
     *         margin_percent: float
     *     }>
     * }
     */
    public function profitabilityAnalytics(Carbon $from, Carbon $to, ?int $warehouseId, string $channel): array
    {
        $fromStart = $from->copy()->startOfDay();
        $toEnd = $to->copy()->endOfDay();

        $baseItems = DB::connection('tenant')
            ->table('sales_order_items as soi')
            ->join('sales_orders as so', 'so.id', '=', 'soi.sales_order_id')
            ->join('products as p', 'p.id', '=', 'soi.product_id')
            ->leftJoin('categories as c', 'c.id', '=', 'p.category_id')
            ->whereBetween('so.created_at', [$fromStart, $toEnd])
            ->whereIn('so.status', self::EFFECTIVE_SALE_STATUSES);

        if ($warehouseId !== null) {
            $baseItems->where('so.warehouse_id', $warehouseId);
        }

        if ($channel !== 'all') {
            $baseItems->where('so.source_channel', $channel);
        }

        /** @var object{units_sold: float|string, net_revenue: float|string, total_billed: float|string, estimated_cost: float|string}|null $agg */
        $agg = (clone $baseItems)
            ->selectRaw('COALESCE(SUM(soi.quantity), 0) as units_sold, COALESCE(SUM(soi.subtotal), 0) as net_revenue, COALESCE(SUM(soi.total_amount), 0) as total_billed, COALESCE(SUM(soi.quantity * COALESCE(p.cost_price, 0)), 0) as estimated_cost')
            ->first();

        $unitsSold = $agg !== null ? round((float) $agg->units_sold, 2) : 0.0;
        $netRevenue = $agg !== null ? round((float) $agg->net_revenue, 2) : 0.0;
        $totalBilled = $agg !== null ? round((float) $agg->total_billed, 2) : 0.0;
        $estimatedCost = $agg !== null ? round((float) $agg->estimated_cost, 2) : 0.0;
        $grossProfit = round($netRevenue - $estimatedCost, 2);
        $marginPercent = $netRevenue > 0.0 ? round(($grossProfit / $netRevenue) * 100, 1) : 0.0;

        $productsWithoutCostCount = (int) (clone $baseItems)
            ->where(function (Builder $query): void {
                $query->whereNull('p.cost_price')
                    ->orWhere('p.cost_price', '<=', 0);
            })
            ->distinct('p.id')
            ->count('p.id');

        $productRows = (clone $baseItems)
            ->selectRaw("p.id as product_id, p.sku, p.name, COALESCE(c.name, 'Sin categoría') as category_name, p.cost_price, COALESCE(SUM(soi.quantity), 0) as units_sold, COALESCE(SUM(soi.subtotal), 0) as net_revenue, COALESCE(SUM(soi.quantity * COALESCE(p.cost_price, 0)), 0) as estimated_cost")
            ->groupBy('p.id', 'p.sku', 'p.name', 'c.name', 'p.cost_price')
            ->orderByDesc('net_revenue')
            ->limit(15)
            ->get();

        $topProducts = [];
        foreach ($productRows as $row) {
            $rev = round((float) $row->net_revenue, 2);
            $cost = round((float) $row->estimated_cost, 2);
            $profit = round($rev - $cost, 2);
            $topProducts[] = [
                'product_id' => (int) $row->product_id,
                'sku' => (string) $row->sku,
                'name' => (string) $row->name,
                'category_name' => (string) $row->category_name,
                'units_sold' => round((float) $row->units_sold, 2),
                'net_revenue' => $rev,
                'estimated_cost' => $cost,
                'gross_profit' => $profit,
                'margin_percent' => $rev > 0.0 ? round(($profit / $rev) * 100, 1) : 0.0,
                'has_cost_price' => $row->cost_price !== null && (float) $row->cost_price > 0.0,
            ];
        }

        $categoryRows = (clone $baseItems)
            ->selectRaw("COALESCE(c.name, 'Sin categoría') as category_name, COALESCE(SUM(soi.quantity), 0) as units_sold, COALESCE(SUM(soi.subtotal), 0) as net_revenue, COALESCE(SUM(soi.quantity * COALESCE(p.cost_price, 0)), 0) as estimated_cost")
            ->groupByRaw("COALESCE(c.name, 'Sin categoría')")
            ->orderByDesc('net_revenue')
            ->get();

        $byCategory = [];
        foreach ($categoryRows as $row) {
            $rev = round((float) $row->net_revenue, 2);
            $cost = round((float) $row->estimated_cost, 2);
            $profit = round($rev - $cost, 2);
            $byCategory[] = [
                'category_name' => (string) $row->category_name,
                'units_sold' => round((float) $row->units_sold, 2),
                'net_revenue' => $rev,
                'estimated_cost' => $cost,
                'gross_profit' => $profit,
                'margin_percent' => $rev > 0.0 ? round(($profit / $rev) * 100, 1) : 0.0,
            ];
        }

        return [
            'summary' => [
                'units_sold' => $unitsSold,
                'net_revenue' => $netRevenue,
                'total_billed' => $totalBilled,
                'estimated_cost' => $estimatedCost,
                'gross_profit' => $grossProfit,
                'margin_percent' => $marginPercent,
                'products_without_cost_count' => $productsWithoutCostCount,
            ],
            'top_products' => $topProducts,
            'by_category' => $byCategory,
        ];
    }

    /**
     * Build inventory valuation, Kardex movement flow, and stock rotation analytics.
     *
     * @return array{
     *     summary: array{
     *         total_skus: int,
     *         total_units: float,
     *         total_valuation: float,
     *         low_stock_skus: int,
     *         out_of_stock_skus: int,
     *         overstock_skus: int,
     *         movements_in_period: int,
     *         units_in_period: float,
     *         units_out_period: float
     *     },
     *     by_warehouse: list<array{
     *         warehouse_id: int,
     *         warehouse_name: string,
     *         skus_count: int,
     *         total_units: float,
     *         valuation: float,
     *         low_stock_count: int,
     *         out_of_stock_count: int
     *     }>,
     *     by_category: list<array{
     *         category_name: string,
     *         skus_count: int,
     *         total_units: float,
     *         valuation: float,
     *         share_percent: float
     *     }>,
     *     movements_by_type: list<array{
     *         type: string,
     *         label: string,
     *         direction: string,
     *         movements_count: int,
     *         total_quantity: float
     *     }>,
     *     stock_rotation: list<array{
     *         product_id: int,
     *         sku: string,
     *         name: string,
     *         category_name: string,
     *         unit_code: string,
     *         current_stock: float,
     *         valuation: float,
     *         units_sold_period: float,
     *         daily_velocity: float,
     *         days_of_inventory: float|null,
     *         alert_status: string,
     *         is_slow_moving: bool
     *     }>
     * }
     */
    public function inventoryAnalytics(Carbon $from, Carbon $to, ?int $warehouseId): array
    {
        $fromStart = $from->copy()->startOfDay();
        $toEnd = $to->copy()->endOfDay();
        $days = max(1, (int) $fromStart->diffInDays($toEnd->copy()->startOfDay()) + 1);

        $stockRowsQuery = DB::connection('tenant')
            ->table('product_stocks as ps')
            ->join('products as p', 'p.id', '=', 'ps.product_id')
            ->join('warehouses as w', 'w.id', '=', 'ps.warehouse_id')
            ->leftJoin('categories as c', 'c.id', '=', 'p.category_id')
            ->join('units_of_measure as u', 'u.id', '=', 'p.unit_of_measure_id')
            ->where('p.is_active', true)
            ->where('p.item_type', '!=', 'service');

        if ($warehouseId !== null) {
            $stockRowsQuery->where('ps.warehouse_id', $warehouseId);
        }

        /** @var object{total_skus: int|string, total_units: float|string, total_valuation: float|string, low_stock_skus: int|string, out_of_stock_skus: int|string, overstock_skus: int|string}|null $stockAgg */
        $stockAgg = (clone $stockRowsQuery)
            ->selectRaw('COUNT(DISTINCT p.id) as total_skus, COALESCE(SUM(ps.current_quantity), 0) as total_units, COALESCE(SUM(ps.current_quantity * COALESCE(p.cost_price, 0)), 0) as total_valuation, SUM(CASE WHEN ps.min_quantity > 0 AND ps.current_quantity > 0 AND ps.current_quantity <= ps.min_quantity THEN 1 ELSE 0 END) as low_stock_skus, SUM(CASE WHEN ps.current_quantity <= 0 THEN 1 ELSE 0 END) as out_of_stock_skus, SUM(CASE WHEN ps.max_quantity IS NOT NULL AND ps.max_quantity > 0 AND ps.current_quantity > ps.max_quantity THEN 1 ELSE 0 END) as overstock_skus')
            ->first();

        $totalSkus = $stockAgg !== null ? (int) $stockAgg->total_skus : 0;
        $totalUnits = $stockAgg !== null ? round((float) $stockAgg->total_units, 2) : 0.0;
        $totalValuation = $stockAgg !== null ? round((float) $stockAgg->total_valuation, 2) : 0.0;
        $lowStockSkus = $stockAgg !== null ? (int) $stockAgg->low_stock_skus : 0;
        $outOfStockSkus = $stockAgg !== null ? (int) $stockAgg->out_of_stock_skus : 0;
        $overstockSkus = $stockAgg !== null ? (int) $stockAgg->overstock_skus : 0;

        $warehouseRows = (clone $stockRowsQuery)
            ->selectRaw('w.id as warehouse_id, w.name as warehouse_name, COUNT(DISTINCT p.id) as skus_count, COALESCE(SUM(ps.current_quantity), 0) as total_units, COALESCE(SUM(ps.current_quantity * COALESCE(p.cost_price, 0)), 0) as valuation, SUM(CASE WHEN ps.min_quantity > 0 AND ps.current_quantity > 0 AND ps.current_quantity <= ps.min_quantity THEN 1 ELSE 0 END) as low_stock_count, SUM(CASE WHEN ps.current_quantity <= 0 THEN 1 ELSE 0 END) as out_of_stock_count')
            ->groupBy('w.id', 'w.name')
            ->orderByDesc('valuation')
            ->get();

        $byWarehouse = [];
        foreach ($warehouseRows as $row) {
            $byWarehouse[] = [
                'warehouse_id' => (int) $row->warehouse_id,
                'warehouse_name' => (string) $row->warehouse_name,
                'skus_count' => (int) $row->skus_count,
                'total_units' => round((float) $row->total_units, 2),
                'valuation' => round((float) $row->valuation, 2),
                'low_stock_count' => (int) $row->low_stock_count,
                'out_of_stock_count' => (int) $row->out_of_stock_count,
            ];
        }

        $categoryRows = (clone $stockRowsQuery)
            ->selectRaw("COALESCE(c.name, 'Sin categoría') as category_name, COUNT(DISTINCT p.id) as skus_count, COALESCE(SUM(ps.current_quantity), 0) as total_units, COALESCE(SUM(ps.current_quantity * COALESCE(p.cost_price, 0)), 0) as valuation")
            ->groupByRaw("COALESCE(c.name, 'Sin categoría')")
            ->orderByDesc('valuation')
            ->get();

        $byCategory = [];
        foreach ($categoryRows as $row) {
            $val = round((float) $row->valuation, 2);
            $byCategory[] = [
                'category_name' => (string) $row->category_name,
                'skus_count' => (int) $row->skus_count,
                'total_units' => round((float) $row->total_units, 2),
                'valuation' => $val,
                'share_percent' => $totalValuation > 0.0 ? round(($val / $totalValuation) * 100, 1) : 0.0,
            ];
        }

        $movementsQuery = DB::connection('tenant')
            ->table('stock_movements as sm')
            ->whereBetween('sm.created_at', [$fromStart, $toEnd]);

        if ($warehouseId !== null) {
            $movementsQuery->where('sm.warehouse_id', $warehouseId);
        }

        $movementRows = $movementsQuery
            ->selectRaw('sm.type, COUNT(*) as movements_count, COALESCE(SUM(sm.quantity), 0) as total_quantity')
            ->groupBy('sm.type')
            ->orderByDesc('movements_count')
            ->get();

        $movementsInPeriod = 0;
        $unitsInPeriod = 0.0;
        $unitsOutPeriod = 0.0;
        $movementsByType = [];

        foreach ($movementRows as $row) {
            $typeCode = (string) $row->type;
            $enum = StockMovementType::tryFrom($typeCode);
            $qty = round((float) $row->total_quantity, 2);
            $count = (int) $row->movements_count;
            $isAddition = $enum?->isAddition() ?? true;

            $movementsInPeriod += $count;
            if ($isAddition) {
                $unitsInPeriod += $qty;
            } else {
                $unitsOutPeriod += $qty;
            }

            $movementsByType[] = [
                'type' => $typeCode,
                'label' => $enum?->label() ?? ucfirst(str_replace('_', ' ', $typeCode)),
                'direction' => $isAddition ? 'in' : 'out',
                'movements_count' => $count,
                'total_quantity' => $qty,
            ];
        }

        // Sales velocity per product in period for rotation & coverage days
        $salesVelocitySubquery = DB::connection('tenant')
            ->table('sales_order_items as soi')
            ->join('sales_orders as so', 'so.id', '=', 'soi.sales_order_id')
            ->whereBetween('so.created_at', [$fromStart, $toEnd])
            ->whereIn('so.status', self::EFFECTIVE_SALE_STATUSES);

        if ($warehouseId !== null) {
            $salesVelocitySubquery->where('so.warehouse_id', $warehouseId);
        }

        $salesVelocitySubquery
            ->selectRaw('soi.product_id, COALESCE(SUM(soi.quantity), 0) as units_sold_period')
            ->groupBy('soi.product_id');

        $rotationRows = (clone $stockRowsQuery)
            ->leftJoinSub($salesVelocitySubquery, 'vel', fn ($join) => $join->on('vel.product_id', '=', 'p.id'))
            ->selectRaw("p.id as product_id, p.sku, p.name, COALESCE(c.name, 'Sin categoría') as category_name, u.code as unit_code, COALESCE(SUM(ps.current_quantity), 0) as current_stock, COALESCE(SUM(ps.current_quantity * COALESCE(p.cost_price, 0)), 0) as valuation, COALESCE(MAX(vel.units_sold_period), 0) as units_sold_period, MAX(CASE WHEN ps.min_quantity > 0 AND ps.current_quantity > 0 AND ps.current_quantity <= ps.min_quantity THEN 1 ELSE 0 END) as has_low_stock, MAX(CASE WHEN ps.max_quantity IS NOT NULL AND ps.max_quantity > 0 AND ps.current_quantity > ps.max_quantity THEN 1 ELSE 0 END) as has_overstock")
            ->groupBy('p.id', 'p.sku', 'p.name', 'c.name', 'u.code')
            ->orderByDesc('valuation')
            ->limit(25)
            ->get();

        $stockRotation = [];
        foreach ($rotationRows as $row) {
            $currentStock = round((float) $row->current_stock, 2);
            $sold = round((float) $row->units_sold_period, 2);
            $dailyVelocity = $sold > 0.0 ? round($sold / $days, 3) : 0.0;
            $daysOfInventory = $dailyVelocity > 0.0 ? round($currentStock / $dailyVelocity, 1) : null;

            $alertStatus = 'healthy';
            if ($currentStock <= 0.0) {
                $alertStatus = 'out_of_stock';
            } elseif ((int) $row->has_low_stock === 1) {
                $alertStatus = 'low_stock';
            } elseif ((int) $row->has_overstock === 1) {
                $alertStatus = 'overstock';
            }

            $stockRotation[] = [
                'product_id' => (int) $row->product_id,
                'sku' => (string) $row->sku,
                'name' => (string) $row->name,
                'category_name' => (string) $row->category_name,
                'unit_code' => (string) $row->unit_code,
                'current_stock' => $currentStock,
                'valuation' => round((float) $row->valuation, 2),
                'units_sold_period' => $sold,
                'daily_velocity' => $dailyVelocity,
                'days_of_inventory' => $daysOfInventory,
                'alert_status' => $alertStatus,
                'is_slow_moving' => $currentStock > 0.0 && $sold <= 0.0,
            ];
        }

        return [
            'summary' => [
                'total_skus' => $totalSkus,
                'total_units' => $totalUnits,
                'total_valuation' => $totalValuation,
                'low_stock_skus' => $lowStockSkus,
                'out_of_stock_skus' => $outOfStockSkus,
                'overstock_skus' => $overstockSkus,
                'movements_in_period' => $movementsInPeriod,
                'units_in_period' => round($unitsInPeriod, 2),
                'units_out_period' => round($unitsOutPeriod, 2),
            ],
            'by_warehouse' => $byWarehouse,
            'by_category' => $byCategory,
            'movements_by_type' => $movementsByType,
            'stock_rotation' => $stockRotation,
        ];
    }

    /**
     * Build procurement & supplier expenditure analytics.
     *
     * @return array{
     *     summary: array{
     *         orders_count: int,
     *         subtotal: float,
     *         tax_amount: float,
     *         total_spent: float,
     *         received_count: int,
     *         pending_count: int,
     *         cancelled_count: int,
     *         net_cashflow_vs_sales: float
     *     },
     *     by_supplier: list<array{
     *         supplier_id: int,
     *         supplier_name: string,
     *         document_number: string|null,
     *         orders_count: int,
     *         total_amount: float,
     *         share_percent: float
     *     }>,
     *     by_status: list<array{
     *         status: string,
     *         label: string,
     *         orders_count: int,
     *         total_amount: float
     *     }>
     * }
     */
    public function purchasesAnalytics(Carbon $from, Carbon $to, ?int $warehouseId, float $grossSalesInPeriod = 0.0): array
    {
        $fromStart = $from->copy()->startOfDay();
        $toEnd = $to->copy()->endOfDay();

        $baseQuery = DB::connection('tenant')
            ->table('purchase_orders as po')
            ->whereBetween('po.created_at', [$fromStart, $toEnd]);

        if ($warehouseId !== null) {
            $baseQuery->where('po.warehouse_id', $warehouseId);
        }

        /** @var object{orders_count: int|string, subtotal: float|string, tax_amount: float|string, total_spent: float|string, received_count: int|string, pending_count: int|string}|null $activeAgg */
        $activeAgg = (clone $baseQuery)
            ->where('po.status', '!=', 'cancelled')
            ->selectRaw("COUNT(*) as orders_count, COALESCE(SUM(po.subtotal), 0) as subtotal, COALESCE(SUM(po.tax_amount), 0) as tax_amount, COALESCE(SUM(po.total_amount), 0) as total_spent, SUM(CASE WHEN po.status = 'received' THEN 1 ELSE 0 END) as received_count, SUM(CASE WHEN po.status IN ('draft', 'approved', 'partially_received') THEN 1 ELSE 0 END) as pending_count")
            ->first();

        $cancelledCount = (int) (clone $baseQuery)->where('po.status', 'cancelled')->count();

        $ordersCount = $activeAgg !== null ? (int) $activeAgg->orders_count : 0;
        $subtotal = $activeAgg !== null ? round((float) $activeAgg->subtotal, 2) : 0.0;
        $taxAmount = $activeAgg !== null ? round((float) $activeAgg->tax_amount, 2) : 0.0;
        $totalSpent = $activeAgg !== null ? round((float) $activeAgg->total_spent, 2) : 0.0;
        $receivedCount = $activeAgg !== null ? (int) $activeAgg->received_count : 0;
        $pendingCount = $activeAgg !== null ? (int) $activeAgg->pending_count : 0;

        $supplierRows = (clone $baseQuery)
            ->join('suppliers as s', 's.id', '=', 'po.supplier_id')
            ->where('po.status', '!=', 'cancelled')
            ->selectRaw('s.id as supplier_id, s.name as supplier_name, s.document_number, COUNT(*) as orders_count, COALESCE(SUM(po.total_amount), 0) as total_amount')
            ->groupBy('s.id', 's.name', 's.document_number')
            ->orderByDesc('total_amount')
            ->limit(10)
            ->get();

        $bySupplier = [];
        foreach ($supplierRows as $row) {
            $amount = round((float) $row->total_amount, 2);
            $bySupplier[] = [
                'supplier_id' => (int) $row->supplier_id,
                'supplier_name' => (string) $row->supplier_name,
                'document_number' => $row->document_number !== null ? (string) $row->document_number : null,
                'orders_count' => (int) $row->orders_count,
                'total_amount' => $amount,
                'share_percent' => $totalSpent > 0.0 ? round(($amount / $totalSpent) * 100, 1) : 0.0,
            ];
        }

        $statusRows = (clone $baseQuery)
            ->selectRaw('po.status, COUNT(*) as orders_count, COALESCE(SUM(po.total_amount), 0) as total_amount')
            ->groupBy('po.status')
            ->orderByDesc('orders_count')
            ->get();

        $byStatus = [];
        foreach ($statusRows as $row) {
            $statusCode = (string) $row->status;
            $byStatus[] = [
                'status' => $statusCode,
                'label' => PurchaseOrderStatus::tryFrom($statusCode)?->label() ?? ucfirst($statusCode),
                'orders_count' => (int) $row->orders_count,
                'total_amount' => round((float) $row->total_amount, 2),
            ];
        }

        return [
            'summary' => [
                'orders_count' => $ordersCount,
                'subtotal' => $subtotal,
                'tax_amount' => $taxAmount,
                'total_spent' => $totalSpent,
                'received_count' => $receivedCount,
                'pending_count' => $pendingCount,
                'cancelled_count' => $cancelledCount,
                'net_cashflow_vs_sales' => round($grossSalesInPeriod - $totalSpent, 2),
            ],
            'by_supplier' => $bySupplier,
            'by_status' => $byStatus,
        ];
    }

    /**
     * Build SUNAT RVIE-ready fiscal sales ledger (adding 01/03/08 and subtracting 07 credit notes, excluding voided/rejected).
     *
     * @return array{
     *     summary: array{
     *         documents_count: int,
     *         net_taxable_base: float,
     *         net_igv_payable: float,
     *         net_total_billed: float,
     *         accepted_count: int,
     *         pending_count: int,
     *         voided_count: int,
     *         rejected_count: int
     *     },
     *     by_document_type: list<array{
     *         document_type: string,
     *         label: string,
     *         documents_count: int,
     *         subtotal: float,
     *         tax_amount: float,
     *         total_amount: float
     *     }>,
     *     documents: list<array{
     *         id: int,
     *         issued_at: string|null,
     *         document_type: string,
     *         document_type_label: string,
     *         full_number: string,
     *         customer_document_type: string,
     *         customer_document_number: string|null,
     *         customer_name: string,
     *         currency_code: string,
     *         subtotal: float,
     *         tax_amount: float,
     *         total_amount: float,
     *         status: string,
     *         status_label: string,
     *         sunat_response_code: string|null
     *     }>
     * }
     */
    public function sunatFiscalLedger(Carbon $from, Carbon $to): array
    {
        $fromStart = $from->copy()->startOfDay();
        $toEnd = $to->copy()->endOfDay();

        $baseQuery = DB::connection('tenant')
            ->table('electronic_documents as ed')
            ->whereRaw('COALESCE(ed.issued_at, ed.created_at) BETWEEN ? AND ?', [$fromStart, $toEnd]);

        /** @var object{documents_count: int|string, accepted_count: int|string, pending_count: int|string, voided_count: int|string, rejected_count: int|string}|null $countsAgg */
        $countsAgg = (clone $baseQuery)
            ->selectRaw("COUNT(*) as documents_count, SUM(CASE WHEN ed.status IN ('accepted', 'observed') THEN 1 ELSE 0 END) as accepted_count, SUM(CASE WHEN ed.status IN ('pending', 'sent') THEN 1 ELSE 0 END) as pending_count, SUM(CASE WHEN ed.status = 'voided' THEN 1 ELSE 0 END) as voided_count, SUM(CASE WHEN ed.status = 'rejected' THEN 1 ELSE 0 END) as rejected_count")
            ->first();

        /** @var object{net_base: float|string, net_igv: float|string, net_total: float|string}|null $fiscalNet */
        $fiscalNet = (clone $baseQuery)
            ->whereNotIn('ed.status', ['voided', 'rejected'])
            ->selectRaw("COALESCE(SUM(CASE WHEN ed.document_type = '07' THEN -ed.subtotal ELSE ed.subtotal END), 0) as net_base, COALESCE(SUM(CASE WHEN ed.document_type = '07' THEN -ed.tax_amount ELSE ed.tax_amount END), 0) as net_igv, COALESCE(SUM(CASE WHEN ed.document_type = '07' THEN -ed.total_amount ELSE ed.total_amount END), 0) as net_total")
            ->first();

        $typeRows = (clone $baseQuery)
            ->whereNotIn('ed.status', ['voided', 'rejected'])
            ->selectRaw('ed.document_type, COUNT(*) as documents_count, COALESCE(SUM(ed.subtotal), 0) as subtotal, COALESCE(SUM(ed.tax_amount), 0) as tax_amount, COALESCE(SUM(ed.total_amount), 0) as total_amount')
            ->groupBy('ed.document_type')
            ->orderBy('ed.document_type')
            ->get();

        $byDocumentType = [];
        foreach ($typeRows as $row) {
            $typeCode = (string) $row->document_type;
            $byDocumentType[] = [
                'document_type' => $typeCode,
                'label' => ElectronicDocumentType::tryFrom($typeCode)?->label() ?? $typeCode,
                'documents_count' => (int) $row->documents_count,
                'subtotal' => round((float) $row->subtotal, 2),
                'tax_amount' => round((float) $row->tax_amount, 2),
                'total_amount' => round((float) $row->total_amount, 2),
            ];
        }

        $docRows = (clone $baseQuery)
            ->select([
                'ed.id',
                'ed.issued_at',
                'ed.created_at',
                'ed.document_type',
                'ed.full_number',
                'ed.customer_document_type',
                'ed.customer_document_number',
                'ed.customer_name',
                'ed.currency_code',
                'ed.subtotal',
                'ed.tax_amount',
                'ed.total_amount',
                'ed.status',
                'ed.sunat_response_code',
            ])
            ->orderByRaw('COALESCE(ed.issued_at, ed.created_at) DESC, ed.id DESC')
            ->limit(50)
            ->get();

        $documents = [];
        foreach ($docRows as $row) {
            $typeCode = (string) $row->document_type;
            $statusCode = (string) $row->status;
            $issuedRaw = $row->issued_at ?? $row->created_at;

            $documents[] = [
                'id' => (int) $row->id,
                'issued_at' => $issuedRaw !== null ? Carbon::parse((string) $issuedRaw)->format('d/m/Y H:i') : null,
                'document_type' => $typeCode,
                'document_type_label' => ElectronicDocumentType::tryFrom($typeCode)?->label() ?? $typeCode,
                'full_number' => (string) $row->full_number,
                'customer_document_type' => (string) $row->customer_document_type,
                'customer_document_number' => $row->customer_document_number !== null ? (string) $row->customer_document_number : null,
                'customer_name' => (string) $row->customer_name,
                'currency_code' => (string) $row->currency_code,
                'subtotal' => round((float) $row->subtotal, 2),
                'tax_amount' => round((float) $row->tax_amount, 2),
                'total_amount' => round((float) $row->total_amount, 2),
                'status' => $statusCode,
                'status_label' => ElectronicDocumentStatus::tryFrom($statusCode)?->label() ?? ucfirst($statusCode),
                'sunat_response_code' => $row->sunat_response_code !== null ? (string) $row->sunat_response_code : null,
            ];
        }

        return [
            'summary' => [
                'documents_count' => $countsAgg !== null ? (int) $countsAgg->documents_count : 0,
                'net_taxable_base' => $fiscalNet !== null ? round((float) $fiscalNet->net_base, 2) : 0.0,
                'net_igv_payable' => $fiscalNet !== null ? round((float) $fiscalNet->net_igv, 2) : 0.0,
                'net_total_billed' => $fiscalNet !== null ? round((float) $fiscalNet->net_total, 2) : 0.0,
                'accepted_count' => $countsAgg !== null ? (int) $countsAgg->accepted_count : 0,
                'pending_count' => $countsAgg !== null ? (int) $countsAgg->pending_count : 0,
                'voided_count' => $countsAgg !== null ? (int) $countsAgg->voided_count : 0,
                'rejected_count' => $countsAgg !== null ? (int) $countsAgg->rejected_count : 0,
            ],
            'by_document_type' => $byDocumentType,
            'documents' => $documents,
        ];
    }

    /**
     * Build CSV export rows for sales orders in the period.
     *
     * @return list<list<string|int|float|null>>
     */
    public function salesExportRows(Carbon $from, Carbon $to, ?int $warehouseId, string $channel): array
    {
        $rows = $this->baseSalesQuery($from->copy()->startOfDay(), $to->copy()->endOfDay(), $warehouseId, $channel)
            ->leftJoin('customers as c', 'c.id', '=', 'so.customer_id')
            ->join('warehouses as w', 'w.id', '=', 'so.warehouse_id')
            ->select([
                'so.order_number',
                'so.created_at',
                'so.status',
                'so.source_channel',
                'so.payment_method',
                'w.name as warehouse_name',
                DB::raw("COALESCE(c.name, 'Clientes Varios') as customer_name"),
                'c.document_number',
                'so.currency_code',
                'so.discount_amount',
                'so.subtotal',
                'so.tax_amount',
                'so.total_amount',
            ])
            ->orderByDesc('so.created_at')
            ->get();

        $output = [];
        foreach ($rows as $row) {
            $paymentCode = (string) $row->payment_method;
            $output[] = [
                (string) $row->order_number,
                Carbon::parse((string) $row->created_at)->format('Y-m-d H:i:s'),
                (string) $row->status,
                $this->channelLabel((string) $row->source_channel),
                PaymentMethod::tryFrom($paymentCode)?->label() ?? $paymentCode,
                (string) $row->warehouse_name,
                (string) $row->customer_name,
                $row->document_number !== null ? (string) $row->document_number : '',
                (string) $row->currency_code,
                number_format((float) $row->discount_amount, 2, '.', ''),
                number_format((float) $row->subtotal, 2, '.', ''),
                number_format((float) $row->tax_amount, 2, '.', ''),
                number_format((float) $row->total_amount, 2, '.', ''),
            ];
        }

        return $output;
    }

    /**
     * Build CSV export rows for product profitability.
     *
     * @return list<list<string|int|float|null>>
     */
    public function profitabilityExportRows(Carbon $from, Carbon $to, ?int $warehouseId, string $channel): array
    {
        $query = DB::connection('tenant')
            ->table('sales_order_items as soi')
            ->join('sales_orders as so', 'so.id', '=', 'soi.sales_order_id')
            ->join('products as p', 'p.id', '=', 'soi.product_id')
            ->leftJoin('categories as c', 'c.id', '=', 'p.category_id')
            ->whereBetween('so.created_at', [$from->copy()->startOfDay(), $to->copy()->endOfDay()])
            ->whereIn('so.status', self::EFFECTIVE_SALE_STATUSES);

        if ($warehouseId !== null) {
            $query->where('so.warehouse_id', $warehouseId);
        }

        if ($channel !== 'all') {
            $query->where('so.source_channel', $channel);
        }

        $rows = $query
            ->selectRaw("p.sku, p.name, COALESCE(c.name, 'Sin categoría') as category_name, COALESCE(SUM(soi.quantity), 0) as units_sold, COALESCE(SUM(soi.subtotal), 0) as net_revenue, COALESCE(SUM(soi.quantity * COALESCE(p.cost_price, 0)), 0) as estimated_cost")
            ->groupBy('p.id', 'p.sku', 'p.name', 'c.name')
            ->orderByDesc('net_revenue')
            ->get();

        $output = [];
        foreach ($rows as $row) {
            $rev = (float) $row->net_revenue;
            $cost = (float) $row->estimated_cost;
            $profit = $rev - $cost;
            $margin = $rev > 0.0 ? ($profit / $rev) * 100 : 0.0;

            $output[] = [
                (string) $row->sku,
                (string) $row->name,
                (string) $row->category_name,
                number_format((float) $row->units_sold, 2, '.', ''),
                number_format($rev, 2, '.', ''),
                number_format($cost, 2, '.', ''),
                number_format($profit, 2, '.', ''),
                number_format($margin, 1, '.', '').'%',
            ];
        }

        return $output;
    }

    /**
     * Build CSV export rows for current inventory valuation by warehouse.
     *
     * @return list<list<string|int|float|null>>
     */
    public function inventoryValuationExportRows(?int $warehouseId): array
    {
        $query = DB::connection('tenant')
            ->table('product_stocks as ps')
            ->join('products as p', 'p.id', '=', 'ps.product_id')
            ->join('warehouses as w', 'w.id', '=', 'ps.warehouse_id')
            ->leftJoin('categories as c', 'c.id', '=', 'p.category_id')
            ->join('units_of_measure as u', 'u.id', '=', 'p.unit_of_measure_id')
            ->where('p.is_active', true)
            ->where('p.item_type', '!=', 'service');

        if ($warehouseId !== null) {
            $query->where('ps.warehouse_id', $warehouseId);
        }

        $rows = $query
            ->select([
                'w.name as warehouse_name',
                'p.sku',
                'p.name as product_name',
                DB::raw("COALESCE(c.name, 'Sin categoría') as category_name"),
                'u.code as unit_code',
                'ps.current_quantity',
                'ps.min_quantity',
                'ps.max_quantity',
                'p.cost_price',
            ])
            ->orderBy('w.name')
            ->orderBy('p.name')
            ->get();

        $output = [];
        foreach ($rows as $row) {
            $qty = (float) $row->current_quantity;
            $unitCost = $row->cost_price !== null ? (float) $row->cost_price : 0.0;
            $valuation = $qty * $unitCost;

            $output[] = [
                (string) $row->warehouse_name,
                (string) $row->sku,
                (string) $row->product_name,
                (string) $row->category_name,
                (string) $row->unit_code,
                number_format($qty, 2, '.', ''),
                number_format((float) $row->min_quantity, 2, '.', ''),
                $row->max_quantity !== null ? number_format((float) $row->max_quantity, 2, '.', '') : '',
                number_format($unitCost, 2, '.', ''),
                number_format($valuation, 2, '.', ''),
            ];
        }

        return $output;
    }

    /**
     * Build CSV export rows for Kardex stock movements in the period.
     *
     * @return list<list<string|int|float|null>>
     */
    public function stockMovementsExportRows(Carbon $from, Carbon $to, ?int $warehouseId): array
    {
        $query = DB::connection('tenant')
            ->table('stock_movements as sm')
            ->join('products as p', 'p.id', '=', 'sm.product_id')
            ->join('warehouses as w', 'w.id', '=', 'sm.warehouse_id')
            ->whereBetween('sm.created_at', [$from->copy()->startOfDay(), $to->copy()->endOfDay()]);

        if ($warehouseId !== null) {
            $query->where('sm.warehouse_id', $warehouseId);
        }

        $rows = $query
            ->select([
                'sm.created_at',
                'w.name as warehouse_name',
                'p.sku',
                'p.name as product_name',
                'sm.type',
                'sm.quantity',
                'sm.previous_quantity',
                'sm.new_quantity',
                'sm.unit_cost',
                'sm.notes',
            ])
            ->orderByDesc('sm.created_at')
            ->orderByDesc('sm.id')
            ->get();

        $output = [];
        foreach ($rows as $row) {
            $typeCode = (string) $row->type;
            $output[] = [
                Carbon::parse((string) $row->created_at)->format('Y-m-d H:i:s'),
                (string) $row->warehouse_name,
                (string) $row->sku,
                (string) $row->product_name,
                StockMovementType::tryFrom($typeCode)?->label() ?? $typeCode,
                number_format((float) $row->quantity, 2, '.', ''),
                number_format((float) $row->previous_quantity, 2, '.', ''),
                number_format((float) $row->new_quantity, 2, '.', ''),
                $row->unit_cost !== null ? number_format((float) $row->unit_cost, 2, '.', '') : '',
                $row->notes !== null ? (string) $row->notes : '',
            ];
        }

        return $output;
    }

    /**
     * Build CSV export rows for purchase orders in the period.
     *
     * @return list<list<string|int|float|null>>
     */
    public function purchasesExportRows(Carbon $from, Carbon $to, ?int $warehouseId): array
    {
        $query = DB::connection('tenant')
            ->table('purchase_orders as po')
            ->join('suppliers as s', 's.id', '=', 'po.supplier_id')
            ->join('warehouses as w', 'w.id', '=', 'po.warehouse_id')
            ->whereBetween('po.created_at', [$from->copy()->startOfDay(), $to->copy()->endOfDay()]);

        if ($warehouseId !== null) {
            $query->where('po.warehouse_id', $warehouseId);
        }

        $rows = $query
            ->select([
                'po.order_number',
                'po.created_at',
                'po.status',
                's.name as supplier_name',
                's.document_number',
                'w.name as warehouse_name',
                'po.currency_code',
                'po.subtotal',
                'po.tax_amount',
                'po.total_amount',
            ])
            ->orderByDesc('po.created_at')
            ->get();

        $output = [];
        foreach ($rows as $row) {
            $statusCode = (string) $row->status;
            $output[] = [
                (string) $row->order_number,
                Carbon::parse((string) $row->created_at)->format('Y-m-d H:i:s'),
                PurchaseOrderStatus::tryFrom($statusCode)?->label() ?? $statusCode,
                (string) $row->supplier_name,
                $row->document_number !== null ? (string) $row->document_number : '',
                (string) $row->warehouse_name,
                (string) $row->currency_code,
                number_format((float) $row->subtotal, 2, '.', ''),
                number_format((float) $row->tax_amount, 2, '.', ''),
                number_format((float) $row->total_amount, 2, '.', ''),
            ];
        }

        return $output;
    }

    /**
     * Build CSV export rows for SUNAT electronic documents (RVIE style ledger).
     *
     * @return list<list<string|int|float|null>>
     */
    public function sunatLedgerExportRows(Carbon $from, Carbon $to): array
    {
        $rows = DB::connection('tenant')
            ->table('electronic_documents as ed')
            ->whereRaw('COALESCE(ed.issued_at, ed.created_at) BETWEEN ? AND ?', [
                $from->copy()->startOfDay(),
                $to->copy()->endOfDay(),
            ])
            ->select([
                'ed.issued_at',
                'ed.created_at',
                'ed.document_type',
                'ed.series',
                'ed.correlative',
                'ed.full_number',
                'ed.customer_document_type',
                'ed.customer_document_number',
                'ed.customer_name',
                'ed.currency_code',
                'ed.subtotal',
                'ed.tax_amount',
                'ed.total_amount',
                'ed.status',
                'ed.sunat_response_code',
            ])
            ->orderByRaw('COALESCE(ed.issued_at, ed.created_at) DESC, ed.id DESC')
            ->get();

        $output = [];
        foreach ($rows as $row) {
            $typeCode = (string) $row->document_type;
            $statusCode = (string) $row->status;
            $issuedRaw = $row->issued_at ?? $row->created_at;

            $output[] = [
                $issuedRaw !== null ? Carbon::parse((string) $issuedRaw)->format('Y-m-d H:i:s') : '',
                $typeCode,
                ElectronicDocumentType::tryFrom($typeCode)?->label() ?? $typeCode,
                (string) $row->series,
                (string) $row->correlative,
                (string) $row->full_number,
                (string) $row->customer_document_type,
                $row->customer_document_number !== null ? (string) $row->customer_document_number : '',
                (string) $row->customer_name,
                (string) $row->currency_code,
                number_format((float) $row->subtotal, 2, '.', ''),
                number_format((float) $row->tax_amount, 2, '.', ''),
                number_format((float) $row->total_amount, 2, '.', ''),
                ElectronicDocumentStatus::tryFrom($statusCode)?->label() ?? $statusCode,
                $row->sunat_response_code !== null ? (string) $row->sunat_response_code : '',
            ];
        }

        return $output;
    }

    /**
     * Build a base sales query scoped to period, warehouse, and source channel.
     */
    protected function baseSalesQuery(Carbon $fromStart, Carbon $toEnd, ?int $warehouseId, string $channel): Builder
    {
        $query = DB::connection('tenant')
            ->table('sales_orders as so')
            ->whereBetween('so.created_at', [$fromStart, $toEnd]);

        if ($warehouseId !== null) {
            $query->where('so.warehouse_id', $warehouseId);
        }

        if ($channel !== 'all') {
            $query->where('so.source_channel', $channel);
        }

        return $query;
    }

    /**
     * Map source_channel database slug to a human-readable Spanish label.
     */
    protected function channelLabel(string $channel): string
    {
        return match ($channel) {
            'pos' => 'Terminal POS / Mostrador',
            'storefront_api' => 'Tienda Virtual (API)',
            default => ucfirst(str_replace('_', ' ', $channel)),
        };
    }
}
