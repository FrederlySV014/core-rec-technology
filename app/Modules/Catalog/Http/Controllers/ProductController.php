<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Http\Requests\SetStatusRequest;
use App\Modules\Catalog\Http\Requests\StoreProductRequest;
use App\Modules\Catalog\Http\Requests\StoreProductVariantsRequest;
use App\Modules\Catalog\Http\Requests\UpdateProductRequest;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Services\ProductMediaService;
use App\Modules\Companies\Models\Company;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;

class ProductController extends Controller
{
    public function __construct(
        protected ProductMediaService $mediaService
    ) {}

    /**
     * Store a newly created simple product atomically, including optional images, presentations, and prices.
     */
    public function store(StoreProductRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $data = $request->validated();
        $prices = $request->input('prices');
        $presentations = $request->input('presentations');
        $uploadedFiles = $this->extractUploadedImages($request);
        $primaryImageIndex = (int) ($request->input('primary_image_index') ?? 0);
        unset($data['prices'], $data['presentations'], $data['images'], $data['primary_image_index']);

        /** @var list<string> $storedImagePaths */
        $storedImagePaths = [];

        try {
            $product = DB::connection('tenant')->transaction(function () use (
                $company,
                $data,
                $prices,
                $presentations,
                $uploadedFiles,
                $primaryImageIndex,
                &$storedImagePaths
            ): Product {
                $createdProduct = Product::create($data);

                if (is_array($prices)) {
                    foreach ($prices as $p) {
                        if (! empty($p['price_list_id']) && isset($p['unit_price'])) {
                            $createdProduct->prices()->create([
                                'price_list_id' => (int) $p['price_list_id'],
                                'min_quantity' => (float) ($p['min_quantity'] ?? 1.0),
                                'unit_price' => (float) $p['unit_price'],
                            ]);
                        }
                    }
                }

                if (is_array($presentations)) {
                    foreach ($presentations as $pres) {
                        if (! empty($pres['name']) && ! empty($pres['unit_of_measure_id']) && ! empty($pres['conversion_factor'])) {
                            $createdProduct->presentations()->create([
                                'name' => trim((string) $pres['name']),
                                'unit_of_measure_id' => (int) $pres['unit_of_measure_id'],
                                'conversion_factor' => (float) $pres['conversion_factor'],
                                'barcode' => ! empty($pres['barcode']) ? trim((string) $pres['barcode']) : null,
                                'unit_price' => isset($pres['unit_price']) && $pres['unit_price'] !== '' ? (float) $pres['unit_price'] : null,
                                'is_active' => isset($pres['is_active']) ? (bool) $pres['is_active'] : true,
                            ]);
                        }
                    }
                }

                if ($uploadedFiles !== []) {
                    $savedImages = $this->mediaService->storeMultipleImages(
                        $company,
                        $createdProduct,
                        $uploadedFiles,
                        $primaryImageIndex
                    );
                    foreach ($savedImages as $savedImage) {
                        $storedImagePaths[] = $savedImage->file_path;
                    }
                }

                return $createdProduct;
            });
        } catch (Throwable $e) {
            $this->mediaService->deleteStoredPaths($storedImagePaths);

            throw $e;
        }

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Producto registrado exitosamente.',
                'product' => $product->load(['category', 'brand', 'unitOfMeasure', 'prices.priceList', 'images', 'presentations.unitOfMeasure']),
            ], 201);
        }

        return back()->with('success', 'Producto registrado exitosamente.');
    }

    /**
     * Store a batch of multi-SKU product variants sharing category, brand, presentations, and cloned images.
     */
    public function storeVariantsBulk(StoreProductVariantsRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $data = $request->validated();
        $variantsInput = is_array($data['variants'] ?? null) ? $data['variants'] : [];
        $presentationsInput = is_array($data['presentations'] ?? null) ? $data['presentations'] : [];
        $sharedAttributes = is_array($data['shared_attributes'] ?? null) ? $data['shared_attributes'] : [];
        $uploadedFiles = $this->extractUploadedImages($request);
        $primaryImageIndex = (int) ($request->input('primary_image_index') ?? 0);

        $targetPriceListId = isset($data['price_list_id'])
            ? (int) $data['price_list_id']
            : PriceList::where('is_default', true)->where('is_active', true)->value('id');

        $variantGroup = ! empty($data['variant_group'])
            ? (string) $data['variant_group']
            : (string) $data['base_name'];

        /** @var list<string> $storedImagePaths */
        $storedImagePaths = [];

        try {
            /** @var list<Product> $createdVariants */
            $createdVariants = DB::connection('tenant')->transaction(function () use (
                $company,
                $data,
                $variantsInput,
                $presentationsInput,
                $sharedAttributes,
                $uploadedFiles,
                $primaryImageIndex,
                $targetPriceListId,
                $variantGroup,
                &$storedImagePaths
            ): array {
                $firstCreatedProduct = null;
                $createdProducts = [];

                foreach ($variantsInput as $variant) {
                    if (! is_array($variant)) {
                        continue;
                    }

                    $variantAttributes = is_array($variant['attributes'] ?? null) ? $variant['attributes'] : [];
                    $mergedAttributes = array_merge(
                        $sharedAttributes,
                        $variantAttributes,
                        ['grupo_variante' => $variantGroup]
                    );

                    $product = Product::create([
                        'sku' => (string) $variant['sku'],
                        'name' => (string) $variant['name'],
                        'item_type' => $data['item_type'] ?? 'standard',
                        'tax_classification' => $data['tax_classification'] ?? 'taxable_18',
                        'price_includes_tax' => $data['price_includes_tax'] ?? true,
                        'cost_price' => $variant['cost_price'] ?? null,
                        'description' => $data['description'] ?? null,
                        'barcode' => $variant['barcode'] ?? null,
                        'category_id' => $data['category_id'] ?? null,
                        'brand_id' => $data['brand_id'] ?? null,
                        'unit_of_measure_id' => (int) $data['unit_of_measure_id'],
                        'attributes' => $mergedAttributes,
                        'is_active' => true,
                    ]);

                    if ($targetPriceListId !== null && isset($variant['unit_price'])) {
                        $product->prices()->create([
                            'price_list_id' => (int) $targetPriceListId,
                            'min_quantity' => 1.0,
                            'unit_price' => (float) $variant['unit_price'],
                        ]);
                    }

                    foreach ($presentationsInput as $pres) {
                        if (! is_array($pres) || empty($pres['name']) || empty($pres['unit_of_measure_id']) || empty($pres['conversion_factor'])) {
                            continue;
                        }

                        $product->presentations()->create([
                            'name' => trim((string) $pres['name']),
                            'unit_of_measure_id' => (int) $pres['unit_of_measure_id'],
                            'conversion_factor' => (float) $pres['conversion_factor'],
                            'barcode' => null,
                            'unit_price' => isset($pres['unit_price']) && $pres['unit_price'] !== '' ? (float) $pres['unit_price'] : null,
                            'is_active' => isset($pres['is_active']) ? (bool) $pres['is_active'] : true,
                        ]);
                    }

                    if ($uploadedFiles !== []) {
                        if ($firstCreatedProduct === null) {
                            $savedImages = $this->mediaService->storeMultipleImages(
                                $company,
                                $product,
                                $uploadedFiles,
                                $primaryImageIndex
                            );
                            $firstCreatedProduct = $product;
                        } else {
                            $savedImages = $this->mediaService->cloneImagesToProduct(
                                $company,
                                $firstCreatedProduct,
                                $product
                            );
                        }

                        foreach ($savedImages as $savedImage) {
                            $storedImagePaths[] = $savedImage->file_path;
                        }
                    }

                    $createdProducts[] = $product;
                }

                return $createdProducts;
            });
        } catch (Throwable $e) {
            $this->mediaService->deleteStoredPaths($storedImagePaths);

            throw $e;
        }

        $count = count($createdVariants);

        if ($request->wantsJson()) {
            $loaded = collect($createdVariants)->map(
                fn (Product $p): Product => $p->load(['category', 'brand', 'unitOfMeasure', 'prices.priceList', 'images', 'presentations.unitOfMeasure'])
            )->all();

            return response()->json([
                'status' => 'ok',
                'message' => "Se crearon {$count} variantes exitosamente.",
                'created_count' => $count,
                'products' => $loaded,
            ], 201);
        }

        return back()->with('success', "Se crearon {$count} variantes exitosamente.");
    }

    /**
     * Extract uploaded image files safely as a sequential list.
     *
     * @return list<UploadedFile>
     */
    protected function extractUploadedImages(Request $request): array
    {
        $files = $request->file('images');
        if ($files instanceof UploadedFile) {
            return [$files];
        }
        if (! is_array($files)) {
            return [];
        }

        $result = [];
        foreach ($files as $file) {
            $result[] = $file;
        }

        return $result;
    }

    /**
     * Update an existing product atomically.
     */
    public function update(UpdateProductRequest $request, Company $company, int|string $product): JsonResponse|RedirectResponse
    {
        /** @var Product $prod */
        $prod = Product::findOrFail((int) $product);
        $data = $request->validated();
        $prices = $request->input('prices');
        $presentations = $request->input('presentations');
        unset($data['prices'], $data['presentations']);

        DB::connection('tenant')->transaction(function () use ($prod, $data, $prices, $presentations): void {
            $prod->update($data);

            if (is_array($prices)) {
                $prod->prices()->delete();
                foreach ($prices as $p) {
                    if (! empty($p['price_list_id']) && isset($p['unit_price'])) {
                        $prod->prices()->create([
                            'price_list_id' => (int) $p['price_list_id'],
                            'min_quantity' => (float) ($p['min_quantity'] ?? 1.0),
                            'unit_price' => (float) $p['unit_price'],
                        ]);
                    }
                }
            }

            if (is_array($presentations)) {
                $existingIds = [];
                foreach ($presentations as $pres) {
                    if (! empty($pres['name']) && ! empty($pres['unit_of_measure_id']) && ! empty($pres['conversion_factor'])) {
                        $presData = [
                            'name' => trim((string) $pres['name']),
                            'unit_of_measure_id' => (int) $pres['unit_of_measure_id'],
                            'conversion_factor' => (float) $pres['conversion_factor'],
                            'barcode' => ! empty($pres['barcode']) ? trim((string) $pres['barcode']) : null,
                            'unit_price' => isset($pres['unit_price']) && $pres['unit_price'] !== '' ? (float) $pres['unit_price'] : null,
                            'is_active' => isset($pres['is_active']) ? (bool) $pres['is_active'] : true,
                        ];

                        if (! empty($pres['id'])) {
                            $existing = $prod->presentations()->find((int) $pres['id']);
                            if ($existing) {
                                $existing->update($presData);
                                $existingIds[] = $existing->id;

                                continue;
                            }
                        }

                        $created = $prod->presentations()->create($presData);
                        $existingIds[] = $created->id;
                    }
                }
                $prod->presentations()->whereNotIn('id', $existingIds)->delete();
            }
        });

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Producto actualizado exitosamente.',
                'product' => $prod->fresh()->load(['category', 'brand', 'unitOfMeasure', 'prices.priceList', 'images', 'presentations.unitOfMeasure']),
            ]);
        }

        return back()->with('success', 'Producto actualizado exitosamente.');
    }

    /**
     * Set the active/inactive state of a product explicitly and idempotently.
     */
    public function setStatus(SetStatusRequest $request, Company $company, int|string $product): JsonResponse|RedirectResponse
    {
        /** @var Product $prod */
        $prod = Product::findOrFail((int) $product);
        $newStatus = $request->boolean('is_active');

        if ($prod->is_active !== $newStatus) {
            $prod->update(['is_active' => $newStatus]);
        }

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => $newStatus ? 'Producto activado exitosamente.' : 'Producto desactivado exitosamente.',
                'product' => $prod->fresh()->load(['category', 'unitOfMeasure']),
            ]);
        }

        return back()->with('success', $newStatus ? 'Producto activado exitosamente.' : 'Producto desactivado exitosamente.');
    }

    /**
     * Delete an existing product only when it has no operational history.
     */
    public function destroy(Company $company, int|string $product): JsonResponse|RedirectResponse
    {
        /** @var Product $prod */
        $prod = Product::findOrFail((int) $product);

        $blockingReason = $this->findOperationalReference($prod->id);
        if ($blockingReason !== null) {
            $msg = "No se puede eliminar el producto porque tiene {$blockingReason}. Desactívalo en su lugar para conservar la trazabilidad.";

            if (request()->wantsJson()) {
                return response()->json(['status' => 'error', 'message' => $msg], 422);
            }

            return back()->withErrors(['product' => $msg]);
        }

        /** @var list<string> $imagePaths */
        $imagePaths = $prod->images()->pluck('file_path')->all();

        DB::connection('tenant')->transaction(function () use ($prod): void {
            $prod->delete();
        });

        foreach ($imagePaths as $path) {
            if (Storage::disk('public')->exists($path)) {
                Storage::disk('public')->delete($path);
            }
        }

        if (request()->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Producto eliminado exitosamente.',
            ]);
        }

        return back()->with('success', 'Producto eliminado exitosamente.');
    }

    /**
     * Check whether a product is referenced by inventory, purchasing, sales, or electronic billing records.
     */
    protected function findOperationalReference(int $productId): ?string
    {
        $tenantDb = DB::connection('tenant');

        if ($tenantDb->table('product_stocks')->where('product_id', $productId)->where('current_quantity', '!=', 0)->exists()) {
            return 'existencias de stock registradas';
        }

        $tables = [
            'stock_movements' => 'movimientos en Kardex',
            'inventory_count_items' => 'conteos de inventario',
            'purchase_quote_items' => 'cotizaciones de compra',
            'purchase_order_items' => 'órdenes de compra',
            'purchase_receipt_items' => 'recepciones de mercadería',
            'sales_quote_items' => 'cotizaciones de venta',
            'sales_order_items' => 'órdenes de venta',
            'sales_note_items' => 'notas de crédito/débito',
            'electronic_document_items' => 'comprobantes electrónicos SUNAT',
        ];

        foreach ($tables as $table => $label) {
            if ($tenantDb->table($table)->where('product_id', $productId)->exists()) {
                return $label;
            }
        }

        return null;
    }
}
