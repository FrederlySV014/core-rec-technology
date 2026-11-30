<?php

namespace App\Modules\Purchases\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Catalog\Models\Product;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchases\Enums\PurchaseOrderStatus;
use App\Modules\Purchases\Http\Requests\StorePurchaseOrderRequest;
use App\Modules\Purchases\Http\Requests\StorePurchaseQuoteRequest;
use App\Modules\Purchases\Http\Requests\StorePurchaseReceiptRequest;
use App\Modules\Purchases\Models\PurchaseOrder;
use App\Modules\Purchases\Models\PurchaseOrderItem;
use App\Modules\Purchases\Models\PurchaseQuote;
use App\Modules\Purchases\Models\PurchaseQuoteItem;
use App\Modules\Purchases\Models\PurchaseReceipt;
use App\Modules\Purchases\Models\PurchaseReceiptItem;
use App\Modules\Purchases\Models\Supplier;
use App\Modules\Purchases\Services\PurchaseOrderService;
use App\Modules\Purchases\Services\PurchaseQuoteService;
use App\Modules\Purchases\Services\PurchaseReceiptService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class PurchaseController extends Controller
{
    public function __construct(
        protected PurchaseQuoteService $quoteService,
        protected PurchaseOrderService $orderService,
        protected PurchaseReceiptService $receiptService
    ) {}

    /**
     * Display the Purchases workspace (orders, quotes, receipts, suppliers).
     */
    public function index(Request $request, Company $company): Response|JsonResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;
        $companyCurrency = CountryFiscalRegistry::currencyForCountry($effectiveCompany->country_code);

        $suppliers = Supplier::query()
            ->withCount(['orders', 'quotes'])
            ->orderBy('name')
            ->get();

        $warehouses = Warehouse::query()
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get();

        $products = Product::query()
            ->with('unitOfMeasure')
            ->where('is_active', true)
            ->orderBy('name')
            ->get();

        $orders = PurchaseOrder::with([
            'supplier',
            'warehouse',
            'user',
            'approver',
            'quote',
            'items.unitOfMeasure',
            'receipts.warehouse',
            'receipts.items.product',
        ])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get();

        $quotes = PurchaseQuote::with(['supplier', 'warehouse', 'user', 'items.unitOfMeasure'])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get();

        $receipts = PurchaseReceipt::with(['purchaseOrder.supplier', 'warehouse', 'user', 'items.product'])
            ->orderByDesc('received_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get();

        $pendingOrdersCount = PurchaseOrder::query()
            ->whereIn('status', [PurchaseOrderStatus::Approved->value, PurchaseOrderStatus::PartiallyReceived->value])
            ->count();
        $totalQuotesCount = PurchaseQuote::query()->count();
        $totalReceiptsCount = PurchaseReceipt::query()->count();

        $canManage = $context instanceof CompanyContext
            ? $context->hasPermission('purchases.orders.manage')
            : false;

        $props = [
            'company' => [
                'legal_name' => $effectiveCompany->legal_name,
                'trade_name' => $effectiveCompany->trade_name,
                'slug' => $effectiveCompany->slug,
                'currency' => $companyCurrency,
            ],
            'suppliers' => $suppliers->map(function (Supplier $s): array {
                $ordersCount = (int) ($s->getAttribute('orders_count') ?? 0);
                $quotesCount = (int) ($s->getAttribute('quotes_count') ?? 0);

                return [
                    'id' => $s->id,
                    'document_type' => $s->document_type->value,
                    'document_type_label' => $s->document_type->label(),
                    'document_number' => $s->document_number,
                    'name' => $s->name,
                    'trade_name' => $s->trade_name,
                    'email' => $s->email,
                    'phone' => $s->phone,
                    'address' => $s->address,
                    'contact_name' => $s->contact_name,
                    'payment_terms_days' => $s->payment_terms_days,
                    'is_active' => $s->is_active,
                    'orders_count' => $ordersCount,
                    'quotes_count' => $quotesCount,
                    'can_delete' => $ordersCount === 0 && $quotesCount === 0,
                ];
            })->values()->all(),
            'warehouses' => $warehouses->map(fn (Warehouse $w): array => [
                'id' => $w->id,
                'name' => $w->name,
                'code' => $w->code,
                'is_default' => $w->is_default,
                'is_active' => $w->is_active,
            ])->values()->all(),
            'products' => $products->map(fn (Product $p): array => [
                'id' => $p->id,
                'sku' => $p->sku,
                'name' => $p->name,
                'item_type' => $p->item_type->value ?? 'standard',
                'tax_classification' => $p->tax_classification->value ?? 'taxable_18',
                'cost_price' => $p->cost_price !== null ? (float) $p->cost_price : 0.0,
                'unit_code' => $p->unitOfMeasure->code,
            ])->values()->all(),
            'orders' => $orders->map(fn (PurchaseOrder $o): array => $this->serializeOrder($o))->values()->all(),
            'quotes' => $quotes->map(fn (PurchaseQuote $q): array => [
                'id' => $q->id,
                'quote_number' => $q->quote_number,
                'supplier' => ['id' => $q->supplier->id, 'name' => $q->supplier->name],
                'warehouse' => ['id' => $q->warehouse->id, 'name' => $q->warehouse->name, 'code' => $q->warehouse->code],
                'currency_code' => $q->currency_code,
                'valid_until' => $q->valid_until?->toDateString(),
                'is_expired' => $q->valid_until !== null && $q->valid_until->lt(now()->startOfDay()),
                'subtotal' => (float) $q->subtotal,
                'tax_amount' => (float) $q->tax_amount,
                'total_amount' => (float) $q->total_amount,
                'status' => $q->status->value,
                'status_label' => $q->status->label(),
                'items_count' => $q->items->count(),
                'items' => $q->items->map(fn (PurchaseQuoteItem $qi): array => [
                    'id' => $qi->id,
                    'product_sku' => $qi->product_sku,
                    'product_name' => $qi->product_name,
                    'unit_code' => $qi->unitOfMeasure->code,
                    'quantity' => (float) $qi->quantity,
                    'unit_cost' => (float) $qi->unit_cost,
                    'total_amount' => (float) $qi->total_amount,
                ])->values()->all(),
                'creator' => $q->user ? [
                    'id' => $q->user->id,
                    'name' => $q->user->name,
                ] : null,
                'notes' => $q->notes,
                'created_at' => $q->created_at?->toIso8601String(),
            ])->values()->all(),
            'receipts' => $receipts->map(fn (PurchaseReceipt $r): array => [
                'id' => $r->id,
                'receipt_number' => $r->receipt_number,
                'order_number' => $r->purchaseOrder->order_number,
                'supplier_name' => $r->purchaseOrder->supplier->name,
                'warehouse' => ['id' => $r->warehouse->id, 'name' => $r->warehouse->name, 'code' => $r->warehouse->code],
                'supplier_document_number' => $r->supplier_document_number,
                'received_at' => $r->received_at->toIso8601String(),
                'total_units' => (float) $r->items->sum(fn (PurchaseReceiptItem $i): float => (float) $i->received_quantity),
                'items_count' => $r->items->count(),
                'creator' => $r->user ? [
                    'id' => $r->user->id,
                    'name' => $r->user->name,
                ] : null,
                'items' => $r->items->map(fn (PurchaseReceiptItem $ri): array => [
                    'id' => $ri->id,
                    'product_sku' => $ri->product->sku,
                    'product_name' => $ri->product->name,
                    'received_quantity' => (float) $ri->received_quantity,
                    'unit_cost' => (float) $ri->unit_cost,
                ])->values()->all(),
                'notes' => $r->notes,
            ])->values()->all(),
            'stats' => [
                'suppliers_count' => $suppliers->where('is_active', true)->count(),
                'pending_orders_count' => $pendingOrdersCount,
                'quotes_count' => $totalQuotesCount,
                'receipts_count' => $totalReceiptsCount,
            ],
            'permissions' => [
                'can_manage_purchases' => $canManage,
            ],
        ];

        if ($request->wantsJson()) {
            return response()->json($props);
        }

        return Inertia::render('company/purchases/index', $props);
    }

    public function storeQuote(StorePurchaseQuoteRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;
        $defaultCurrency = CountryFiscalRegistry::currencyForCountry($effectiveCompany->country_code)['code'];

        $validated = $request->validated();
        /** @var Supplier $supplier */
        $supplier = Supplier::findOrFail((int) $validated['supplier_id']);
        /** @var Warehouse $warehouse */
        $warehouse = Warehouse::findOrFail((int) $validated['warehouse_id']);

        /** @var list<array{product_id: int, quantity: float, unit_cost: float}> $items */
        $items = array_values(array_map(fn (array $line): array => [
            'product_id' => (int) $line['product_id'],
            'quantity' => (float) $line['quantity'],
            'unit_cost' => (float) $line['unit_cost'],
        ], $validated['items']));

        $quote = $this->quoteService->createQuote(
            supplier: $supplier,
            warehouse: $warehouse,
            itemsData: $items,
            currencyCode: (string) ($validated['currency_code'] ?? $defaultCurrency),
            validUntil: $validated['valid_until'] ?? null,
            actor: $request->user(),
            notes: $validated['notes'] ?? null
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Cotización de compra {$quote->quote_number} registrada.",
                'quote' => $quote,
            ], 201);
        }

        return back()->with('success', "Cotización de compra {$quote->quote_number} registrada.");
    }

    public function convertQuote(Request $request, Company $company, int|string $quote): JsonResponse|RedirectResponse
    {
        /** @var PurchaseQuote $record */
        $record = PurchaseQuote::findOrFail((int) $quote);

        $order = $this->quoteService->convertToOrder(
            quote: $record,
            actor: $request->user(),
            expectedDate: $request->string('expected_date')->trim()->toString() ?: null
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Orden de compra {$order->order_number} generada desde {$record->quote_number}.",
                'order' => $this->serializeOrder($order),
            ], 201);
        }

        return back()->with('success', "Orden de compra {$order->order_number} generada exitosamente.");
    }

    public function rejectQuote(Request $request, Company $company, int|string $quote): JsonResponse|RedirectResponse
    {
        /** @var PurchaseQuote $record */
        $record = PurchaseQuote::findOrFail((int) $quote);

        $rejected = $this->quoteService->rejectQuote($record);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Cotización {$rejected->quote_number} marcada como rechazada.",
                'quote' => $rejected,
            ]);
        }

        return back()->with('success', "Cotización {$rejected->quote_number} marcada como rechazada.");
    }

    public function storeOrder(StorePurchaseOrderRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;
        $defaultCurrency = CountryFiscalRegistry::currencyForCountry($effectiveCompany->country_code)['code'];

        $validated = $request->validated();
        /** @var Supplier $supplier */
        $supplier = Supplier::findOrFail((int) $validated['supplier_id']);
        /** @var Warehouse $warehouse */
        $warehouse = Warehouse::findOrFail((int) $validated['warehouse_id']);

        /** @var list<array{product_id: int, quantity: float, unit_cost: float}> $items */
        $items = array_values(array_map(fn (array $line): array => [
            'product_id' => (int) $line['product_id'],
            'quantity' => (float) $line['quantity'],
            'unit_cost' => (float) $line['unit_cost'],
        ], $validated['items']));

        $order = $this->orderService->createOrder(
            supplier: $supplier,
            warehouse: $warehouse,
            itemsData: $items,
            currencyCode: (string) ($validated['currency_code'] ?? $defaultCurrency),
            expectedDate: $validated['expected_date'] ?? null,
            actor: $request->user(),
            notes: $validated['notes'] ?? null
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Orden de compra {$order->order_number} creada en borrador.",
                'order' => $this->serializeOrder($order),
            ], 201);
        }

        return back()->with('success', "Orden de compra {$order->order_number} creada en borrador.");
    }

    public function showOrder(Request $request, Company $company, int|string $order): JsonResponse
    {
        /** @var PurchaseOrder $record */
        $record = PurchaseOrder::with([
            'supplier',
            'warehouse',
            'user',
            'approver',
            'quote',
            'items.unitOfMeasure',
            'receipts.warehouse',
            'receipts.items.product',
        ])->findOrFail((int) $order);

        return response()->json([
            'status' => 'ok',
            'order' => $this->serializeOrder($record),
        ]);
    }

    public function approveOrder(Request $request, Company $company, int|string $order): JsonResponse|RedirectResponse
    {
        /** @var PurchaseOrder $record */
        $record = PurchaseOrder::findOrFail((int) $order);

        $approved = $this->orderService->approveOrder($record, $request->user());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Orden de compra {$approved->order_number} aprobada.",
                'order' => $this->serializeOrder($approved),
            ]);
        }

        return back()->with('success', "Orden de compra {$approved->order_number} aprobada.");
    }

    public function cancelOrder(Request $request, Company $company, int|string $order): JsonResponse|RedirectResponse
    {
        /** @var PurchaseOrder $record */
        $record = PurchaseOrder::findOrFail((int) $order);

        $cancelled = $this->orderService->cancelOrder($record);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Orden de compra {$cancelled->order_number} anulada.",
                'order' => $this->serializeOrder($cancelled),
            ]);
        }

        return back()->with('success', "Orden de compra {$cancelled->order_number} anulada.");
    }

    public function storeReceipt(StorePurchaseReceiptRequest $request, Company $company, int|string $order): JsonResponse|RedirectResponse
    {
        /** @var PurchaseOrder $record */
        $record = PurchaseOrder::findOrFail((int) $order);
        $validated = $request->validated();

        $warehouse = isset($validated['warehouse_id'])
            ? Warehouse::findOrFail((int) $validated['warehouse_id'])
            : null;

        /** @var list<array{purchase_order_item_id: int, received_quantity: float, unit_cost?: float|null}> $items */
        $items = array_values(array_map(fn (array $line): array => [
            'purchase_order_item_id' => (int) $line['purchase_order_item_id'],
            'received_quantity' => (float) $line['received_quantity'],
            'unit_cost' => isset($line['unit_cost']) && $line['unit_cost'] !== '' ? (float) $line['unit_cost'] : null,
        ], $validated['items']));

        $receipt = $this->receiptService->recordReceipt(
            order: $record,
            itemsData: $items,
            warehouse: $warehouse,
            supplierDocumentNumber: $validated['supplier_document_number'] ?? null,
            actor: $request->user(),
            notes: $validated['notes'] ?? null
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Recepción {$receipt->receipt_number} registrada e ingresada al inventario.",
                'receipt' => $receipt,
                'order_status' => $receipt->purchaseOrder->status->value,
            ], 201);
        }

        return back()->with('success', "Recepción {$receipt->receipt_number} registrada e ingresada al inventario.");
    }

    /**
     * @return array<string, mixed>
     */
    protected function serializeOrder(PurchaseOrder $order): array
    {
        $totalOrdered = (float) $order->items->sum(fn (PurchaseOrderItem $i) => (float) $i->ordered_quantity);
        $totalReceived = (float) $order->items->sum(fn (PurchaseOrderItem $i) => (float) $i->received_quantity);

        $receipts = [];
        if ($order->relationLoaded('receipts')) {
            $receipts = $order->receipts->map(fn (PurchaseReceipt $receipt): array => [
                'id' => $receipt->id,
                'receipt_number' => $receipt->receipt_number,
                'warehouse' => [
                    'id' => $receipt->warehouse->id,
                    'name' => $receipt->warehouse->name,
                    'code' => $receipt->warehouse->code,
                ],
                'supplier_document_number' => $receipt->supplier_document_number,
                'received_at' => $receipt->received_at->toIso8601String(),
                'total_units' => (float) $receipt->items->sum(fn (PurchaseReceiptItem $ri): float => (float) $ri->received_quantity),
                'notes' => $receipt->notes,
            ])->values()->all();
        }

        return [
            'id' => $order->id,
            'order_number' => $order->order_number,
            'source_quote_number' => $order->relationLoaded('quote') ? $order->quote?->quote_number : null,
            'supplier' => ['id' => $order->supplier->id, 'name' => $order->supplier->name],
            'warehouse' => ['id' => $order->warehouse->id, 'name' => $order->warehouse->name, 'code' => $order->warehouse->code],
            'currency_code' => $order->currency_code,
            'expected_date' => $order->expected_date?->toDateString(),
            'subtotal' => (float) $order->subtotal,
            'tax_amount' => (float) $order->tax_amount,
            'total_amount' => (float) $order->total_amount,
            'status' => $order->status->value,
            'status_label' => $order->status->label(),
            'can_receive' => $order->status->canReceive(),
            'total_ordered' => $totalOrdered,
            'total_received' => $totalReceived,
            'notes' => $order->notes,
            'creator' => $order->relationLoaded('user') && $order->user !== null ? [
                'id' => $order->user->id,
                'name' => $order->user->name,
            ] : null,
            'approver' => $order->relationLoaded('approver') && $order->approver !== null ? [
                'id' => $order->approver->id,
                'name' => $order->approver->name,
            ] : null,
            'approved_at' => $order->approved_at?->toIso8601String(),
            'created_at' => $order->created_at?->toIso8601String(),
            'items' => $order->items->map(fn (PurchaseOrderItem $item): array => [
                'id' => $item->id,
                'product_id' => $item->product_id,
                'product_sku' => $item->product_sku,
                'product_name' => $item->product_name,
                'unit_code' => $item->unitOfMeasure->code,
                'ordered_quantity' => (float) $item->ordered_quantity,
                'received_quantity' => (float) $item->received_quantity,
                'pending_quantity' => $item->pendingQuantity(),
                'unit_cost' => (float) $item->unit_cost,
                'total_amount' => (float) $item->total_amount,
            ])->values()->all(),
            'receipts' => $receipts,
        ];
    }
}
