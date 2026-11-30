<?php

namespace App\Modules\Storefront\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductImage;
use App\Modules\Catalog\Models\ProductPresentation;
use App\Modules\Catalog\Models\ProductPrice;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Inventory\Models\ProductStock;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Sales\Models\SalesOrderItem;
use App\Modules\Storefront\Models\StorefrontApiKey;
use App\Modules\Storefront\Services\StorefrontOrderService;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class StorefrontApiController extends Controller
{
    public function __construct(
        protected StorefrontOrderService $storefrontOrderService
    ) {}

    /**
     * List active catalog products with effective price, images, presentations, and available stock.
     */
    public function products(Request $request): JsonResponse
    {
        /** @var StorefrontApiKey $apiKey */
        $apiKey = $request->attributes->get('storefront_key');

        $priceList = $this->resolvePriceList($request, $apiKey);
        $priceListId = $priceList?->id;
        $currencyCode = $this->resolveCurrencyCode($request, $priceList);

        $warehouseId = $request->filled('warehouse_id')
            ? (int) $request->input('warehouse_id')
            : $apiKey->default_warehouse_id;

        $query = Product::query()
            ->where('is_active', true)
            ->with([
                'category',
                'brand',
                'unitOfMeasure',
                'prices',
                'stocks.warehouse',
                'images',
                'primaryImage',
                'presentations' => fn ($q) => $q->where('is_active', true)->with('unitOfMeasure'),
            ])
            ->orderBy('name');

        $search = $request->string('search')->trim()->toString();
        if ($search !== '') {
            $query->search($search);
        }

        if ($request->filled('category_id')) {
            $query->where('category_id', (int) $request->input('category_id'));
        }

        if ($request->filled('brand_id')) {
            $query->where('brand_id', (int) $request->input('brand_id'));
        }

        if ($request->filled('item_type')) {
            $query->where('item_type', $request->string('item_type')->trim()->toString());
        }

        if ($request->filled('updated_since')) {
            $since = Carbon::parse($request->string('updated_since')->trim()->toString());
            $query->where('updated_at', '>=', $since);
        }

        $products = $query->get()->map(function (Product $p) use ($priceListId, $warehouseId, $currencyCode): array {
            $effectivePrice = $this->resolveEffectivePriceInMemory($p, $priceListId, 1.0);
            $isPhysical = $p->item_type === null || $p->item_type->isPhysical();
            $whStock = $warehouseId !== null ? $p->stocks->firstWhere('warehouse_id', (int) $warehouseId) : null;
            $availableStock = $warehouseId !== null
                ? ($whStock !== null ? (float) $whStock->current_quantity : 0.0)
                : (float) $p->stocks->sum(fn (ProductStock $s): float => (float) $s->current_quantity);

            $images = $this->formatProductImages($p);

            return [
                'id' => $p->id,
                'sku' => $p->sku,
                'name' => $p->name,
                'description' => $p->description,
                'barcode' => $p->barcode,
                'item_type' => $p->item_type ? $p->item_type->value : 'standard',
                'is_physical' => $isPhysical,
                'primary_image_url' => $images[0]['url'] ?? null,
                'images' => $images,
                'category' => $p->category ? [
                    'id' => $p->category->id,
                    'name' => $p->category->name,
                    'parent_id' => $p->category->parent_id,
                ] : null,
                'brand' => $p->brand ? [
                    'id' => $p->brand->id,
                    'name' => $p->brand->name,
                    'slug' => $p->brand->slug,
                ] : null,
                'unit_code' => $p->unitOfMeasure->code,
                'tax_classification' => $p->tax_classification ? $p->tax_classification->value : 'taxable_18',
                'price_includes_tax' => $p->price_includes_tax,
                'currency_code' => $currencyCode,
                'effective_price' => $effectivePrice,
                'available_stock' => $availableStock,
                'attributes' => $p->attributes,
                'presentations' => $this->formatPresentations($p),
                'updated_at' => $p->updated_at?->toIso8601String(),
            ];
        });

        if ($request->boolean('in_stock')) {
            $products = $products->filter(
                fn (array $item): bool => ! $item['is_physical'] || $item['available_stock'] > 0
            )->values();
        }

        if ($request->filled('per_page')) {
            $perPage = min(100, max(1, (int) $request->input('per_page')));
            $page = max(1, (int) $request->input('page', 1));
            $total = $products->count();
            $lastPage = max(1, (int) ceil($total / $perPage));
            $sliced = $products->forPage($page, $perPage)->values();

            return response()->json([
                'status' => 'ok',
                'count' => $sliced->count(),
                'meta' => [
                    'current_page' => $page,
                    'per_page' => $perPage,
                    'total' => $total,
                    'last_page' => $lastPage,
                ],
                'data' => $sliced,
            ]);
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
            ->with([
                'category',
                'brand',
                'unitOfMeasure',
                'prices',
                'presentations' => fn ($q) => $q->where('is_active', true)->with('unitOfMeasure'),
                'stocks.warehouse',
                'images',
                'primaryImage',
            ])
            ->first();

        if (! $product) {
            return response()->json([
                'status' => 'error',
                'message' => "Producto con SKU '{$sku}' no encontrado.",
            ], 404);
        }

        $priceList = $this->resolvePriceList($request, $apiKey);
        $priceListId = $priceList?->id;
        $currencyCode = $this->resolveCurrencyCode($request, $priceList);

        $warehouseId = $request->filled('warehouse_id')
            ? (int) $request->input('warehouse_id')
            : $apiKey->default_warehouse_id;
        $whStock = $warehouseId !== null ? $product->stocks->firstWhere('warehouse_id', (int) $warehouseId) : null;
        $availableStock = $warehouseId !== null
            ? ($whStock !== null ? (float) $whStock->current_quantity : 0.0)
            : (float) $product->stocks->sum(fn (ProductStock $s): float => (float) $s->current_quantity);

        $images = $this->formatProductImages($product);

        return response()->json([
            'status' => 'ok',
            'data' => [
                'id' => $product->id,
                'sku' => $product->sku,
                'name' => $product->name,
                'description' => $product->description,
                'barcode' => $product->barcode,
                'item_type' => $product->item_type ? $product->item_type->value : 'standard',
                'is_physical' => $product->item_type === null || $product->item_type->isPhysical(),
                'primary_image_url' => $images[0]['url'] ?? null,
                'images' => $images,
                'category' => $product->category ? [
                    'id' => $product->category->id,
                    'name' => $product->category->name,
                    'parent_id' => $product->category->parent_id,
                ] : null,
                'brand' => $product->brand ? [
                    'id' => $product->brand->id,
                    'name' => $product->brand->name,
                    'slug' => $product->brand->slug,
                ] : null,
                'unit_code' => $product->unitOfMeasure->code,
                'tax_classification' => $product->tax_classification ? $product->tax_classification->value : 'taxable_18',
                'price_includes_tax' => $product->price_includes_tax,
                'currency_code' => $currencyCode,
                'effective_price' => $this->resolveEffectivePriceInMemory($product, $priceListId, 1.0),
                'available_stock' => $availableStock,
                'attributes' => $product->attributes,
                'presentations' => $this->formatPresentations($product),
                'stocks_by_warehouse' => $product->stocks->map(fn (ProductStock $s): array => [
                    'warehouse_id' => $s->warehouse_id,
                    'warehouse_code' => $s->warehouse->code,
                    'warehouse_name' => $s->warehouse->name,
                    'available_quantity' => (float) $s->current_quantity,
                ])->values(),
                'updated_at' => $product->updated_at?->toIso8601String(),
            ],
        ]);
    }

    /**
     * List hierarchical active category tree for storefront navigation.
     */
    public function categories(): JsonResponse
    {
        $categories = Category::where('is_active', true)
            ->withCount([
                'products as active_products_count' => fn ($q) => $q->where('is_active', true),
            ])
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        $tree = $this->buildCategoryTree($categories, null);

        return response()->json([
            'status' => 'ok',
            'count' => $categories->count(),
            'data' => $tree,
        ]);
    }

    /**
     * List active commercial brands for storefront filtering.
     */
    public function brands(): JsonResponse
    {
        $brands = Brand::where('is_active', true)
            ->withCount([
                'products as active_products_count' => fn ($q) => $q->where('is_active', true),
            ])
            ->orderBy('name')
            ->get()
            ->map(fn (Brand $b): array => [
                'id' => $b->id,
                'name' => $b->name,
                'slug' => $b->slug,
                'description' => $b->description,
                'website' => $b->website,
                'products_count' => (int) ($b->getAttribute('active_products_count') ?? 0),
            ])
            ->values();

        return response()->json([
            'status' => 'ok',
            'count' => $brands->count(),
            'data' => $brands,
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

        $data = $query->get()->map(function (Product $p) use ($warehouseId): array {
            $whStock = $warehouseId !== null ? $p->stocks->firstWhere('warehouse_id', (int) $warehouseId) : null;
            $qty = $warehouseId !== null
                ? ($whStock !== null ? (float) $whStock->current_quantity : 0.0)
                : (float) $p->stocks->sum(fn (ProductStock $s): float => (float) $s->current_quantity);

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
                'source_channel' => $order->source_channel,
                'status' => $order->status->value,
                'currency_code' => $order->currency_code,
                'subtotal' => (float) $order->subtotal,
                'tax_amount' => (float) $order->tax_amount,
                'total_amount' => (float) $order->total_amount,
                'created_at' => $order->created_at?->toIso8601String(),
                'customer' => $order->customer ? [
                    'document_type' => $order->customer->document_type->value,
                    'document_number' => $order->customer->document_number,
                    'name' => $order->customer->name,
                    'email' => $order->customer->email,
                ] : null,
                'warehouse' => [
                    'id' => $order->warehouse->id,
                    'code' => $order->warehouse->code,
                    'name' => $order->warehouse->name,
                ],
                'items' => $order->items->map(fn (SalesOrderItem $item): array => [
                    'sku' => $item->product_sku,
                    'name' => $item->product_name,
                    'quantity' => (float) $item->quantity,
                    'unit_price' => (float) $item->unit_price,
                    'total_amount' => (float) $item->total_amount,
                ])->values(),
                'electronic_document' => $electronicDoc ? [
                    'full_number' => $electronicDoc->full_number,
                    'document_type' => $electronicDoc->document_type->value,
                    'status' => $electronicDoc->status->value,
                    'issued_at' => $electronicDoc->issued_at?->toIso8601String(),
                ] : null,
            ],
        ]);
    }

    protected function resolvePriceList(Request $request, StorefrontApiKey $apiKey): ?PriceList
    {
        $requestedId = $request->filled('price_list_id')
            ? (int) $request->input('price_list_id')
            : $apiKey->default_price_list_id;

        if ($requestedId !== null) {
            /** @var PriceList|null $found */
            $found = PriceList::where('id', $requestedId)->where('is_active', true)->first();
            if ($found !== null) {
                return $found;
            }
        }

        /** @var PriceList|null $defaultList */
        $defaultList = PriceList::where('is_active', true)->orderByDesc('is_default')->first();

        return $defaultList;
    }

    protected function resolveCurrencyCode(Request $request, ?PriceList $priceList): string
    {
        if ($priceList !== null) {
            return $priceList->currency_code;
        }

        /** @var Company|null $company */
        $company = $request->attributes->get('storefront_company');
        if ($company instanceof Company) {
            return CountryFiscalRegistry::currencyForCountry($company->country_code)['code'];
        }

        return 'PEN';
    }

    protected function resolveEffectivePriceInMemory(Product $product, ?int $priceListId, float $quantity = 1.0): ?float
    {
        $matches = $product->prices->filter(
            fn (ProductPrice $pr): bool => (float) $pr->min_quantity <= $quantity
        );

        if ($priceListId !== null) {
            $matches = $matches->filter(
                fn (ProductPrice $pr): bool => $pr->price_list_id === $priceListId
            );
        }

        /** @var ProductPrice|null $best */
        $best = $matches->sortByDesc('min_quantity')->first();

        return $best !== null ? (float) $best->unit_price : null;
    }

    /**
     * @return list<array{id: int, url: string, alt_text: string|null, is_primary: bool, sort_order: int}>
     */
    protected function formatProductImages(Product $product): array
    {
        return array_values($product->images
            ->sortByDesc('is_primary')
            ->map(function (ProductImage $img): array {
                $rawUrl = $img->url;
                $absoluteUrl = str_starts_with($rawUrl, 'http://') || str_starts_with($rawUrl, 'https://')
                    ? $rawUrl
                    : url($rawUrl);

                return [
                    'id' => $img->id,
                    'url' => $absoluteUrl,
                    'alt_text' => $img->alt_text,
                    'is_primary' => $img->is_primary,
                    'sort_order' => $img->sort_order,
                ];
            })->all());
    }

    /**
     * @return list<array{id: int, name: string, unit_code: string, conversion_factor: float, barcode: string|null, unit_price: float|null}>
     */
    protected function formatPresentations(Product $product): array
    {
        return array_values($product->presentations->map(fn (ProductPresentation $pres): array => [
            'id' => $pres->id,
            'name' => $pres->name,
            'unit_code' => $pres->unitOfMeasure->code,
            'conversion_factor' => (float) $pres->conversion_factor,
            'barcode' => $pres->barcode,
            'unit_price' => $pres->unit_price !== null ? (float) $pres->unit_price : null,
        ])->all());
    }

    /**
     * @param  Collection<int, Category>  $categories
     * @return list<array<string, mixed>>
     */
    protected function buildCategoryTree(Collection $categories, ?int $parentId): array
    {
        return array_values($categories
            ->where('parent_id', $parentId)
            ->map(fn (Category $cat): array => [
                'id' => $cat->id,
                'parent_id' => $cat->parent_id,
                'name' => $cat->name,
                'description' => $cat->description,
                'sort_order' => $cat->sort_order,
                'products_count' => (int) ($cat->getAttribute('active_products_count') ?? 0),
                'children' => $this->buildCategoryTree($categories, $cat->id),
            ])->all());
    }
}
