<?php

namespace App\Modules\Sales\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Models\Product;
use App\Modules\Companies\Models\Company;
use App\Modules\Inventory\Models\ProductStock;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Sales\Enums\DiscountType;
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\Sales\Enums\SalesOrderStatus;
use App\Modules\Sales\Http\Requests\StoreSalesOrderRequest;
use App\Modules\Sales\Http\Requests\StoreSalesQuoteRequest;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Sales\Models\SalesOrderItem;
use App\Modules\Sales\Models\SalesQuote;
use App\Modules\Sales\Services\SalesOrderService;
use App\Modules\Sales\Services\SalesQuoteService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SalesOrderController extends Controller
{
    public function __construct(
        protected SalesOrderService $salesService,
        protected SalesQuoteService $quoteService
    ) {}

    /**
     * Display the POS sales terminal, quotes, and historical sales orders.
     */
    public function index(Request $request, Company $company): Response|JsonResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;

        $search = $request->string('search')->trim()->toString();
        $warehouseFilter = $request->input('warehouse_id');
        $paymentFilter = $request->input('payment_method');
        $dateFilter = $request->input('date');

        $ordersQuery = SalesOrder::with(['customer', 'warehouse', 'priceList', 'items'])
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($search !== '') {
            $ordersQuery->where(function ($q) use ($search) {
                $q->where('order_number', 'ilike', "%{$search}%")
                    ->orWhereHas('customer', function ($cq) use ($search) {
                        $cq->where('name', 'ilike', "%{$search}%")
                            ->orWhere('document_number', 'ilike', "%{$search}%");
                    });
            });
        }

        if (! empty($warehouseFilter) && $warehouseFilter !== 'all') {
            $ordersQuery->where('warehouse_id', (int) $warehouseFilter);
        }

        if (! empty($paymentFilter) && $paymentFilter !== 'all') {
            $ordersQuery->where('payment_method', $paymentFilter);
        }

        if (! empty($dateFilter)) {
            $ordersQuery->whereDate('created_at', $dateFilter);
        }

        $orders = $ordersQuery->limit(100)->get()->map(fn (SalesOrder $o) => [
            'id' => $o->id,
            'order_number' => $o->order_number,
            'customer' => $o->customer ? [
                'id' => $o->customer->id,
                'name' => $o->customer->name,
                'document_type' => $o->customer->document_type->value,
                'document_number' => $o->customer->document_number,
            ] : null,
            'warehouse' => [
                'id' => $o->warehouse->id,
                'name' => $o->warehouse->name,
                'code' => $o->warehouse->code,
            ],
            'price_list' => $o->priceList ? [
                'id' => $o->priceList->id,
                'name' => $o->priceList->name,
            ] : null,
            'currency_code' => $o->currency_code,
            'discount_type' => $o->discount_type->value,
            'discount_amount' => (float) $o->discount_amount,
            'subtotal' => (float) $o->subtotal,
            'tax_amount' => (float) $o->tax_amount,
            'total_amount' => (float) $o->total_amount,
            'payment_method' => $o->payment_method->value,
            'payment_method_label' => $o->payment_method->label(),
            'status' => $o->status->value,
            'status_label' => $o->status->label(),
            'stock_deducted' => $o->stock_deducted,
            'items_count' => $o->items->count(),
            'notes' => $o->notes,
            'created_at' => $o->created_at?->toIso8601String(),
        ]);

        $quotes = SalesQuote::with(['customer', 'warehouse', 'items'])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get()
            ->map(fn (SalesQuote $q) => [
                'id' => $q->id,
                'quote_number' => $q->quote_number,
                'customer' => $q->customer ? [
                    'id' => $q->customer->id,
                    'name' => $q->customer->name,
                ] : null,
                'warehouse' => [
                    'id' => $q->warehouse->id,
                    'name' => $q->warehouse->name,
                    'code' => $q->warehouse->code,
                ],
                'currency_code' => $q->currency_code,
                'valid_until' => $q->valid_until?->toDateString(),
                'discount_amount' => (float) $q->discount_amount,
                'subtotal' => (float) $q->subtotal,
                'tax_amount' => (float) $q->tax_amount,
                'total_amount' => (float) $q->total_amount,
                'status' => $q->status->value,
                'status_label' => $q->status->label(),
                'items_count' => $q->items->count(),
                'created_at' => $q->created_at?->toIso8601String(),
            ]);

        $posProducts = Product::where('is_active', true)
            ->with(['unitOfMeasure', 'prices.priceList', 'stocks'])
            ->orderBy('name')
            ->get()
            ->map(fn (Product $p) => [
                'id' => $p->id,
                'sku' => $p->sku,
                'name' => $p->name,
                'barcode' => $p->barcode,
                'item_type' => $p->item_type ? $p->item_type->value : 'standard',
                'is_physical' => $p->item_type ? $p->item_type->isPhysical() : true,
                'tax_classification' => $p->tax_classification ? $p->tax_classification->value : 'taxable_18',
                'price_includes_tax' => $p->price_includes_tax,
                'unit_of_measure' => [
                    'id' => $p->unitOfMeasure->id,
                    'code' => $p->unitOfMeasure->code,
                    'name' => $p->unitOfMeasure->name,
                ],
                'cost_price' => $p->cost_price !== null ? (float) $p->cost_price : null,
                'total_stock' => $p->total_stock,
                'prices' => $p->prices->map(fn ($pr) => [
                    'price_list_id' => $pr->price_list_id,
                    'min_quantity' => (float) $pr->min_quantity,
                    'unit_price' => (float) $pr->unit_price,
                ]),
                'stocks' => $p->stocks->keyBy('warehouse_id')->map(fn (ProductStock $s) => (float) $s->current_quantity),
            ]);

        $warehouses = Warehouse::where('is_active', true)
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get()
            ->map(fn (Warehouse $w) => [
                'id' => $w->id,
                'name' => $w->name,
                'code' => $w->code,
                'is_default' => $w->is_default,
            ]);

        $customers = Customer::where('is_active', true)
            ->orderBy('name')
            ->get()
            ->map(fn (Customer $c) => [
                'id' => $c->id,
                'name' => $c->name,
                'trade_name' => $c->trade_name,
                'document_type' => $c->document_type->value,
                'document_number' => $c->document_number,
                'phone' => $c->phone,
                'address' => $c->address,
            ]);

        $priceLists = PriceList::where('is_active', true)
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get()
            ->map(fn (PriceList $pl) => [
                'id' => $pl->id,
                'name' => $pl->name,
                'code' => $pl->code,
                'currency_code' => $pl->currency_code,
                'is_default' => $pl->is_default,
            ]);

        $today = Carbon::today();
        $startOfMonth = Carbon::now()->startOfMonth();

        $todayOrders = SalesOrder::whereDate('created_at', $today)->where('status', 'completed');
        $todayTotal = (float) $todayOrders->sum('total_amount');
        $todayCount = $todayOrders->count();

        $monthOrders = SalesOrder::where('created_at', '>=', $startOfMonth)->where('status', 'completed');
        $monthTotal = (float) $monthOrders->sum('total_amount');

        $canCreateOrder = $context instanceof CompanyContext
            ? $context->hasPermission('sales.orders.create')
            : false;
        $canCancelOrder = $context instanceof CompanyContext
            ? $context->hasPermission('sales.orders.cancel')
            : false;
        $canManageCustomers = $context instanceof CompanyContext
            ? $context->hasPermission('sales.customers.manage')
            : false;

        $props = [
            'company' => [
                'legal_name' => $effectiveCompany->legal_name,
                'trade_name' => $effectiveCompany->trade_name,
                'slug' => $effectiveCompany->slug,
            ],
            'orders' => $orders,
            'quotes' => $quotes,
            'products' => $posProducts,
            'warehouses' => $warehouses,
            'customers' => $customers,
            'price_lists' => $priceLists,
            'stats' => [
                'today_total' => $todayTotal,
                'today_count' => $todayCount,
                'month_total' => $monthTotal,
                'total_orders' => SalesOrder::count(),
                'quotes_count' => SalesQuote::count(),
            ],
            'filters' => [
                'search' => $search,
                'warehouse_id' => $warehouseFilter,
                'payment_method' => $paymentFilter,
                'date' => $dateFilter,
            ],
            'permissions' => [
                'can_create_order' => $canCreateOrder,
                'can_cancel_order' => $canCancelOrder,
                'can_manage_customers' => $canManageCustomers,
            ],
            'is_read_only' => $context instanceof CompanyContext ? $context->isReadOnly : false,
        ];

        if ($request->wantsJson()) {
            return response()->json($props);
        }

        return Inertia::render('company/sales/index', $props);
    }

    /**
     * Store a sales order (POS direct sale or Draft/Confirmed order).
     */
    public function store(StoreSalesOrderRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $data = $request->validated();

        /** @var Warehouse $warehouse */
        $warehouse = Warehouse::findOrFail((int) $data['warehouse_id']);

        $customer = ! empty($data['customer_id'])
            ? Customer::find((int) $data['customer_id'])
            : null;

        $priceList = ! empty($data['price_list_id'])
            ? PriceList::find((int) $data['price_list_id'])
            : null;

        $paymentMethod = PaymentMethod::from($data['payment_method']);
        $discountType = isset($data['discount_type'])
            ? DiscountType::from((string) $data['discount_type'])
            : DiscountType::None;
        $discountValue = isset($data['discount_value']) ? (float) $data['discount_value'] : 0.0;

        $mode = (string) ($data['order_mode'] ?? 'direct_sale');
        $initialStatus = match ($mode) {
            'draft' => SalesOrderStatus::Draft,
            'confirmed' => SalesOrderStatus::Confirmed,
            default => SalesOrderStatus::Completed,
        };

        /** @var User|null $actor */
        $actor = $request->user();

        /** @var array<int, array{product_id: int, quantity: float, unit_price?: float|null, discount_percent?: float|null, discount_amount?: float|null}> $itemsData */
        $itemsData = $data['items'];

        $order = $this->salesService->createOrder(
            warehouse: $warehouse,
            itemsData: $itemsData,
            customer: $customer,
            priceList: $priceList,
            paymentMethod: $paymentMethod,
            actor: $actor,
            notes: $data['notes'] ?? null,
            discountType: $discountType,
            discountValue: $discountValue,
            initialStatus: $initialStatus
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Venta {$order->order_number} procesada exitosamente.",
                'order' => [
                    'id' => $order->id,
                    'order_number' => $order->order_number,
                    'status' => $order->status->value,
                    'stock_deducted' => $order->stock_deducted,
                    'discount_amount' => (float) $order->discount_amount,
                    'subtotal' => (float) $order->subtotal,
                    'tax_amount' => (float) $order->tax_amount,
                    'total_amount' => (float) $order->total_amount,
                    'created_at' => $order->created_at?->toIso8601String(),
                ],
            ], 201);
        }

        return back()->with('success', "Venta {$order->order_number} procesada exitosamente.");
    }

    /**
     * Store a sales quote without affecting inventory.
     */
    public function storeQuote(StoreSalesQuoteRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $data = $request->validated();

        /** @var Warehouse $warehouse */
        $warehouse = Warehouse::findOrFail((int) $data['warehouse_id']);
        $customer = ! empty($data['customer_id']) ? Customer::find((int) $data['customer_id']) : null;
        $priceList = ! empty($data['price_list_id']) ? PriceList::find((int) $data['price_list_id']) : null;
        $discountType = isset($data['discount_type'])
            ? DiscountType::from((string) $data['discount_type'])
            : DiscountType::None;
        $discountValue = isset($data['discount_value']) ? (float) $data['discount_value'] : 0.0;

        /** @var array<int, array{product_id: int, quantity: float, unit_price?: float|null, discount_percent?: float|null, discount_amount?: float|null}> $itemsData */
        $itemsData = $data['items'];

        $quote = $this->quoteService->createQuote(
            warehouse: $warehouse,
            itemsData: $itemsData,
            customer: $customer,
            priceList: $priceList,
            validUntil: $data['valid_until'] ?? null,
            discountType: $discountType,
            discountValue: $discountValue,
            actor: $request->user(),
            notes: $data['notes'] ?? null
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Cotización {$quote->quote_number} emitida exitosamente.",
                'quote' => [
                    'id' => $quote->id,
                    'quote_number' => $quote->quote_number,
                    'discount_amount' => (float) $quote->discount_amount,
                    'subtotal' => (float) $quote->subtotal,
                    'tax_amount' => (float) $quote->tax_amount,
                    'total_amount' => (float) $quote->total_amount,
                    'status' => $quote->status->value,
                ],
            ], 201);
        }

        return back()->with('success', "Cotización {$quote->quote_number} emitida exitosamente.");
    }

    /**
     * Convert a sales quote to a draft order or direct sale.
     */
    public function convertQuote(Request $request, Company $company, int|string $quote): JsonResponse|RedirectResponse
    {
        /** @var SalesQuote $record */
        $record = SalesQuote::findOrFail((int) $quote);

        $mode = $request->string('order_mode', 'draft')->toString();
        $targetStatus = $mode === 'direct_sale' ? SalesOrderStatus::Completed : SalesOrderStatus::Draft;
        $paymentMethod = PaymentMethod::tryFrom($request->string('payment_method', 'cash')->toString()) ?? PaymentMethod::Cash;

        $order = $this->quoteService->convertToOrder(
            quote: $record,
            targetStatus: $targetStatus,
            paymentMethod: $paymentMethod,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Cotización convertida en orden {$order->order_number}.",
                'order' => [
                    'id' => $order->id,
                    'order_number' => $order->order_number,
                    'status' => $order->status->value,
                    'stock_deducted' => $order->stock_deducted,
                    'total_amount' => (float) $order->total_amount,
                ],
            ], 201);
        }

        return back()->with('success', "Cotización convertida en orden {$order->order_number}.");
    }

    /**
     * Confirm a draft sales order (deducts stock atomically).
     */
    public function confirm(Request $request, Company $company, int|string $order): JsonResponse|RedirectResponse
    {
        /** @var SalesOrder $record */
        $record = SalesOrder::findOrFail((int) $order);
        $confirmed = $this->salesService->confirmOrder($record, $request->user());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Pedido {$confirmed->order_number} confirmado y stock descontado.",
                'order' => [
                    'id' => $confirmed->id,
                    'status' => $confirmed->status->value,
                    'stock_deducted' => $confirmed->stock_deducted,
                ],
            ]);
        }

        return back()->with('success', "Pedido {$confirmed->order_number} confirmado.");
    }

    /**
     * Complete a draft or confirmed sales order.
     */
    public function complete(Request $request, Company $company, int|string $order): JsonResponse|RedirectResponse
    {
        /** @var SalesOrder $record */
        $record = SalesOrder::findOrFail((int) $order);
        $completed = $this->salesService->completeOrder($record, $request->user());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Venta {$completed->order_number} completada.",
                'order' => [
                    'id' => $completed->id,
                    'status' => $completed->status->value,
                    'stock_deducted' => $completed->stock_deducted,
                ],
            ]);
        }

        return back()->with('success', "Venta {$completed->order_number} completada.");
    }

    /**
     * Cancel a sales order and revert stock if previously deducted.
     */
    public function cancel(Request $request, Company $company, int|string $order): JsonResponse|RedirectResponse
    {
        /** @var SalesOrder $record */
        $record = SalesOrder::findOrFail((int) $order);
        $reason = $request->string('reason')->trim()->toString() ?: null;

        $cancelled = $this->salesService->cancelOrder($record, $request->user(), $reason);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Orden {$cancelled->order_number} anulada.",
                'order' => [
                    'id' => $cancelled->id,
                    'status' => $cancelled->status->value,
                    'stock_deducted' => $cancelled->stock_deducted,
                ],
            ]);
        }

        return back()->with('success', "Orden {$cancelled->order_number} anulada.");
    }

    /**
     * Get detail receipt for a sales order.
     */
    public function show(Request $request, Company $company, int|string $order): JsonResponse
    {
        /** @var SalesOrder $so */
        $so = SalesOrder::with(['customer', 'warehouse', 'priceList', 'items.unitOfMeasure', 'user'])
            ->findOrFail((int) $order);

        return response()->json([
            'status' => 'ok',
            'order' => [
                'id' => $so->id,
                'order_number' => $so->order_number,
                'created_at' => $so->created_at?->format('d/m/Y H:i:s'),
                'customer' => $so->customer ? [
                    'id' => $so->customer->id,
                    'name' => $so->customer->name,
                    'document_type' => $so->customer->document_type->label(),
                    'document_number' => $so->customer->document_number,
                    'address' => $so->customer->address,
                ] : null,
                'warehouse' => [
                    'name' => $so->warehouse->name,
                    'code' => $so->warehouse->code,
                    'address' => $so->warehouse->address,
                ],
                'price_list' => $so->priceList?->name,
                'currency_code' => $so->currency_code,
                'discount_type' => $so->discount_type->value,
                'discount_amount' => (float) $so->discount_amount,
                'subtotal' => (float) $so->subtotal,
                'tax_amount' => (float) $so->tax_amount,
                'total_amount' => (float) $so->total_amount,
                'payment_method' => $so->payment_method->label(),
                'status' => $so->status->label(),
                'stock_deducted' => $so->stock_deducted,
                'notes' => $so->notes,
                'user_name' => $so->user ? $so->user->name : 'Sistema',
                'items' => $so->items->map(fn (SalesOrderItem $item) => [
                    'id' => $item->id,
                    'product_sku' => $item->product_sku,
                    'product_name' => $item->product_name,
                    'unit_code' => $item->unitOfMeasure->code,
                    'quantity' => (float) $item->quantity,
                    'unit_price' => (float) $item->unit_price,
                    'discount_percent' => (float) $item->discount_percent,
                    'discount_amount' => (float) $item->discount_amount,
                    'subtotal' => (float) $item->subtotal,
                    'tax_amount' => (float) $item->tax_amount,
                    'total_amount' => (float) $item->total_amount,
                ]),
            ],
        ]);
    }
}
