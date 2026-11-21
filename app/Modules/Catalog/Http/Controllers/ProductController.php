<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Http\Requests\SetStatusRequest;
use App\Modules\Catalog\Http\Requests\StoreProductRequest;
use App\Modules\Catalog\Http\Requests\UpdateProductRequest;
use App\Modules\Catalog\Models\Product;
use App\Modules\Companies\Models\Company;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Storage;

class ProductController extends Controller
{
    /**
     * Store a newly created simple product.
     */
    public function store(StoreProductRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $data = $request->validated();
        $prices = $request->input('prices');
        $presentations = $request->input('presentations');
        unset($data['prices'], $data['presentations']);

        $product = Product::create($data);

        if (is_array($prices)) {
            foreach ($prices as $p) {
                if (! empty($p['price_list_id']) && isset($p['unit_price'])) {
                    $product->prices()->create([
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
                    $product->presentations()->create([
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
     * Update an existing product.
     */
    public function update(UpdateProductRequest $request, Company $company, int|string $product): JsonResponse|RedirectResponse
    {
        /** @var Product $prod */
        $prod = Product::findOrFail((int) $product);
        $data = $request->validated();
        $prices = $request->input('prices');
        $presentations = $request->input('presentations');
        unset($data['prices'], $data['presentations']);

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
     * Delete an existing product.
     */
    public function destroy(Company $company, int|string $product): JsonResponse|RedirectResponse
    {
        /** @var Product $prod */
        $prod = Product::findOrFail((int) $product);

        // Remove disk images
        foreach ($prod->images as $img) {
            if (Storage::disk('public')->exists($img->file_path)) {
                Storage::disk('public')->delete($img->file_path);
            }
        }

        $prod->delete();

        if (request()->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Producto eliminado exitosamente.',
            ]);
        }

        return back()->with('success', 'Producto eliminado exitosamente.');
    }
}
