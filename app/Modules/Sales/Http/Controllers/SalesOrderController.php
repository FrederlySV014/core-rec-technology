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
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\Sales\Http\Requests\StoreSalesOrderRequest;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Sales\Models\SalesOrderItem;
use App\Modules\Sales\Services\SalesOrderService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SalesOrderController extends Controller
{
    public function __construct(
        protected SalesOrderService $salesService
    ) {}

    /**
     * Display the POS sales terminal and historical sales orders.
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

        // Orders query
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
            'subtotal' => (float) $o->subtotal,
            'tax_amount' => (float) $o->tax_amount,
            'total_amount' => (float) $o->total_amount,
            'payment_method' => $o->payment_method->value,
            'payment_method_label' => $o->payment_method->label(),
            'status' => $o->status->value,
            'status_label' => $o->status->label(),
            'items_count' => $o->items->count(),
            'notes' => $o->notes,
            'created_at' => $o->created_at?->toIso8601String(),
        ]);

        // Products for POS terminal (with stock per warehouse and price lists)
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

        // Metrics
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
            'products' => $posProducts,
            'warehouses' => $warehouses,
            'customers' => $customers,
            'price_lists' => $priceLists,
            'stats' => [
                'today_total' => $todayTotal,
                'today_count' => $todayCount,
                'month_total' => $monthTotal,
                'total_orders' => SalesOrder::count(),
            ],
            'filters' => [
                'search' => $search,
                'warehouse_id' => $warehouseFilter,
                'payment_method' => $paymentFilter,
                'date' => $dateFilter,
            ],
            'permissions' => [
                'can_create_order' => $canCreateOrder,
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
     * Store and finalize a sales order from POS terminal.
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

        /** @var User|null $actor */
        $actor = $request->user();

        /** @var array<int, array{product_id: int, quantity: float, unit_price?: float|null}> $itemsData */
        $itemsData = $data['items'];

        $order = $this->salesService->createOrder(
            warehouse: $warehouse,
            itemsData: $itemsData,
            customer: $customer,
            priceList: $priceList,
            paymentMethod: $paymentMethod,
            actor: $actor,
            notes: $data['notes'] ?? null
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Venta {$order->order_number} procesada exitosamente.",
                'order' => [
                    'id' => $order->id,
                    'order_number' => $order->order_number,
                    'total_amount' => (float) $order->total_amount,
                    'created_at' => $order->created_at?->toIso8601String(),
                ],
            ], 201);
        }

        return back()->with('success', "Venta {$order->order_number} procesada exitosamente.");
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
                'subtotal' => (float) $so->subtotal,
                'tax_amount' => (float) $so->tax_amount,
                'total_amount' => (float) $so->total_amount,
                'payment_method' => $so->payment_method->label(),
                'status' => $so->status->label(),
                'notes' => $so->notes,
                'user_name' => $so->user ? $so->user->name : 'Sistema',
                'items' => $so->items->map(fn (SalesOrderItem $item) => [
                    'id' => $item->id,
                    'product_sku' => $item->product_sku,
                    'product_name' => $item->product_name,
                    'unit_code' => $item->unitOfMeasure->code,
                    'quantity' => (float) $item->quantity,
                    'unit_price' => (float) $item->unit_price,
                    'subtotal' => (float) $item->subtotal,
                    'tax_amount' => (float) $item->tax_amount,
                    'total_amount' => (float) $item->total_amount,
                ]),
            ],
        ]);
    }
}
