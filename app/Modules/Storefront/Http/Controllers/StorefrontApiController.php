<?php

namespace App\Modules\Storefront\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Models\Product;
use App\Modules\Inventory\Models\ProductStock;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Storefront\Models\StorefrontApiKey;
use App\Modules\Storefront\Services\StorefrontOrderService;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StorefrontApiController extends Controller
{
    public function __construct(
        protected StorefrontOrderService $storefrontOrderService
    ) {}

    /**
     * List active catalog products with effective price and available stock.
     */
    public function products(Request $request): JsonResponse
    {
        /** @var StorefrontApiKey $apiKey */
        $apiKey = $request->attributes->get('storefront_key');

        $priceListId = $request->filled('price_list_id')
            ? (int) $request->input('price_list_id')
            : ($apiKey->default_price_list_id ?? PriceList::where('is_active', true)->orderByDesc('is_default')->value('id'));

        $warehouseId = $request->filled('warehouse_id')
            ? (int) $request->input('warehouse_id')
            : $apiKey->default_warehouse_id;

        $query = Product::query()
            ->where('is_active', true)
            ->with(['category', 'brand', 'unitOfMeasure', 'prices', 'stocks.warehouse', 'images'])
            ->orderBy('name');

        $search = $request->string('search')->trim()->toString();
        if ($search !== '') {
            $query->search($search);
        }

        if ($request->filled('category_id')) {
            $query->where('category_id', (int) $request->input('category_id'));
        }

        $products = $query->get()->map(function (Product $p) use ($priceListId, $warehouseId) {
            $effectivePrice = $p->getEffectivePrice($priceListId ? (int) $priceListId : null, 1.0);
            $whStock = $warehouseId !== null ? $p->stocks->firstWhere('warehouse_id', (int) $warehouseId) : null;
            $availableStock = $warehouseId !== null
                ? ($whStock !== null ? (float) $whStock->current_quantity : 0.0)
                : (float) $p->stocks->sum(fn (ProductStock $s) => (float) $s->current_quantity);

            return [
                'id' => $p->id,
                'sku' => $p->sku,
                'name' => $p->name,
                'description' => $p->description,
                'barcode' => $p->barcode,
                'category' => $p->category ? ['id' => $p->category->id, 'name' => $p->category->name] : null,
                'brand' => $p->brand ? ['id' => $p->brand->id, 'name' => $p->brand->name] : null,
                'unit_code' => $p->unitOfMeasure->code,
                'tax_classification' => $p->tax_classification->value,
                'price_includes_tax' => $p->price_includes_tax,
                'effective_price' => $effectivePrice,
                'available_stock' => $availableStock,
                'attributes' => $p->attributes,
            ];
        });

        if ($request->boolean('in_stock')) {
            $products = $products->filter(fn (array $item) => $item['available_stock'] > 0)->values();
        }

        return response()->json([
            'status' => 'ok',
            'count' => $products->count(),
            'data' => $products->values(),
        ]);
    }

    /**
     * Show detailed product info by SKU.
     */
    public function showProduct(Request $request, string $sku): JsonResponse
    {
        /** @var StorefrontApiKey $apiKey */
        $apiKey = $request->attributes->get('storefront_key');

        /** @var Product|null $product */
        $product = Product::where('sku', $sku)
            ->where('is_active', true)
            ->with(['category', 'brand', 'unitOfMeasure', 'prices', 'presentations', 'stocks.warehouse'])
            ->first();

        if (! $product) {
            return response()->json([
                'status' => 'error',
                'message' => "Producto con SKU '{$sku}' no encontrado.",
            ], 404);
        }

        $priceListId = $apiKey->default_price_list_id ?? PriceList::where('is_active', true)->orderByDesc('is_default')->value('id');

        return response()->json([
            'status' => 'ok',
            'data' => [
                'id' => $product->id,
                'sku' => $product->sku,
                'name' => $product->name,
                'description' => $product->description,
                'effective_price' => $product->getEffectivePrice($priceListId ? (int) $priceListId : null, 1.0),
                'stocks_by_warehouse' => $product->stocks->map(fn (ProductStock $s) => [
                    'warehouse_id' => $s->warehouse_id,
                    'warehouse_code' => $s->warehouse->code,
                    'warehouse_name' => $s->warehouse->name,
                    'available_quantity' => (float) $s->current_quantity,
                ])->values(),
            ],
        ]);
    }

    /**
     * Lightweight stock endpoint for real-time storefront synchronization.
     */
    public function stock(Request $request): JsonResponse
    {
        /** @var StorefrontApiKey $apiKey */
        $apiKey = $request->attributes->get('storefront_key');
        $warehouseId = $request->filled('warehouse_id')
            ? (int) $request->input('warehouse_id')
            : $apiKey->default_warehouse_id;

        $query = Product::where('is_active', true)->with('stocks');

        $skusParam = $request->string('skus')->trim()->toString();
        if ($skusParam !== '') {
            $skus = array_values(array_filter(array_map('trim', explode(',', $skusParam))));
            $query->whereIn('sku', $skus);
        }

        $data = $query->get()->map(function (Product $p) use ($warehouseId) {
            $whStock = $warehouseId !== null ? $p->stocks->firstWhere('warehouse_id', (int) $warehouseId) : null;
            $qty = $warehouseId !== null
                ? ($whStock !== null ? (float) $whStock->current_quantity : 0.0)
                : (float) $p->stocks->sum(fn (ProductStock $s) => (float) $s->current_quantity);

            return [
                'sku' => $p->sku,
                'available_stock' => $qty,
            ];
        })->values();

        return response()->json([
            'status' => 'ok',
            'data' => $data,
        ]);
    }

    /**
     * Receive and register an online order idempotently.
     */
    public function storeOrder(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'external_reference' => ['required', 'string', 'max:100'],
            'warehouse_id' => ['nullable', 'integer'],
            'price_list_id' => ['nullable', 'integer'],
            'payment_method' => ['nullable', 'string', 'max:50'],
            'notes' => ['nullable', 'string', 'max:500'],
            'customer' => ['required', 'array'],
            'customer.document_type' => ['nullable', 'string', 'max:20'],
            'customer.document_number' => ['nullable', 'string', 'max:25'],
            'customer.name' => ['required', 'string', 'max:255'],
            'customer.email' => ['nullable', 'email', 'max:255'],
            'customer.phone' => ['nullable', 'string', 'max:50'],
            'customer.address' => ['nullable', 'string', 'max:255'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.sku' => ['required', 'string', 'max:100'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_price' => ['nullable', 'numeric', 'gte:0'],
        ]);

        /** @var StorefrontApiKey $apiKey */
        $apiKey = $request->attributes->get('storefront_key');

        /** @var list<array{sku: string, quantity: float, unit_price?: float|null}> $items */
        $items = array_values(array_map(fn (array $line): array => [
            'sku' => (string) $line['sku'],
            'quantity' => (float) $line['quantity'],
            'unit_price' => isset($line['unit_price']) ? (float) $line['unit_price'] : null,
        ], $validated['items']));

        $result = $this->storefrontOrderService->ingestOrder($apiKey, [
            'external_reference' => (string) $validated['external_reference'],
            'warehouse_id' => isset($validated['warehouse_id']) ? (int) $validated['warehouse_id'] : null,
            'price_list_id' => isset($validated['price_list_id']) ? (int) $validated['price_list_id'] : null,
            'payment_method' => isset($validated['payment_method']) ? (string) $validated['payment_method'] : null,
            'notes' => isset($validated['notes']) ? (string) $validated['notes'] : null,
            'customer' => $validated['customer'],
            'items' => $items,
        ]);

        $order = $result['order'];

        return response()->json([
            'status' => 'ok',
            'idempotent_replay' => $result['idempotent_replay'],
            'data' => [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
                'external_reference' => $order->external_reference,
                'source_channel' => $order->source_channel,
                'status' => $order->status->value,
                'currency_code' => $order->currency_code,
                'subtotal' => (float) $order->subtotal,
                'tax_amount' => (float) $order->tax_amount,
                'total_amount' => (float) $order->total_amount,
                'stock_deducted' => $order->stock_deducted,
            ],
        ], $result['idempotent_replay'] ? 200 : 201);
    }

    /**
     * Query order status by external_reference.
     */
    public function showOrder(Request $request, string $externalReference): JsonResponse
    {
        /** @var SalesOrder|null $order */
        $order = SalesOrder::with(['customer', 'warehouse', 'items'])
            ->where('external_reference', $externalReference)
            ->first();

        if (! $order) {
            return response()->json([
                'status' => 'error',
                'message' => "Pedido online '{$externalReference}' no encontrado.",
            ], 404);
        }

        /** @var ElectronicDocument|null $electronicDoc */
        $electronicDoc = ElectronicDocument::where('sales_order_id', $order->id)
            ->orderByDesc('id')
            ->first();

        return response()->json([
            'status' => 'ok',
            'data' => [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
                'external_reference' => $order->external_reference,
                'status' => $order->status->value,
                'total_amount' => (float) $order->total_amount,
                'electronic_document' => $electronicDoc ? [
                    'full_number' => $electronicDoc->full_number,
                    'status' => $electronicDoc->status->value,
                ] : null,
            ],
        ]);
    }
}
