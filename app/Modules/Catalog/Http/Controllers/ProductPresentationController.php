<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductPresentation;
use App\Modules\Catalog\Models\UnitOfMeasure;
use App\Modules\Companies\Models\Company;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ProductPresentationController extends Controller
{
    /**
     * Store a new packaging presentation for a product.
     */
    public function store(Request $request, Company $company, int|string $product): JsonResponse|RedirectResponse
    {
        /** @var Product $prod */
        $prod = Product::findOrFail((int) $product);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'unit_of_measure_id' => ['required', 'integer', Rule::exists(UnitOfMeasure::class, 'id')],
            'conversion_factor' => ['required', 'numeric', 'min:0.0001'],
            'barcode' => ['nullable', 'string', 'max:100'],
            'unit_price' => ['nullable', 'numeric', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $presentation = $prod->presentations()->create($validated);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Presentación registrada exitosamente.',
                'presentation' => $presentation->load('unitOfMeasure'),
            ], 201);
        }

        return back()->with('success', 'Presentación registrada exitosamente.');
    }

    /**
     * Update an existing packaging presentation.
     */
    public function update(Request $request, Company $company, int|string $product, int|string $presentation): JsonResponse|RedirectResponse
    {
        /** @var Product $prod */
        $prod = Product::findOrFail((int) $product);

        /** @var ProductPresentation $pres */
        $pres = $prod->presentations()->findOrFail((int) $presentation);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'unit_of_measure_id' => ['required', 'integer', Rule::exists(UnitOfMeasure::class, 'id')],
            'conversion_factor' => ['required', 'numeric', 'min:0.0001'],
            'barcode' => ['nullable', 'string', 'max:100'],
            'unit_price' => ['nullable', 'numeric', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $pres->update($validated);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Presentación actualizada exitosamente.',
                'presentation' => $pres->fresh()->load('unitOfMeasure'),
            ]);
        }

        return back()->with('success', 'Presentación actualizada exitosamente.');
    }

    /**
     * Delete an existing presentation.
     */
    public function destroy(Request $request, Company $company, int|string $product, int|string $presentation): JsonResponse|RedirectResponse
    {
        /** @var Product $prod */
        $prod = Product::findOrFail((int) $product);

        /** @var ProductPresentation $pres */
        $pres = $prod->presentations()->findOrFail((int) $presentation);

        $pres->delete();

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Presentación eliminada exitosamente.',
            ]);
        }

        return back()->with('success', 'Presentación eliminada exitosamente.');
    }
}
