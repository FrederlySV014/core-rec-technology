<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Http\Requests\SetStatusRequest;
use App\Modules\Catalog\Http\Requests\StoreBrandRequest;
use App\Modules\Catalog\Http\Requests\UpdateBrandRequest;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Companies\Models\Company;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;

class BrandController extends Controller
{
    /**
     * Store a newly created brand.
     */
    public function store(StoreBrandRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $brand = Brand::create($request->validated());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Marca registrada exitosamente.',
                'brand' => $brand,
            ], 201);
        }

        return back()->with('success', 'Marca registrada exitosamente.');
    }

    /**
     * Update an existing brand.
     */
    public function update(UpdateBrandRequest $request, Company $company, int|string $brand): JsonResponse|RedirectResponse
    {
        /** @var Brand $brandModel */
        $brandModel = Brand::findOrFail((int) $brand);
        $brandModel->update($request->validated());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Marca actualizada exitosamente.',
                'brand' => $brandModel->fresh(),
            ]);
        }

        return back()->with('success', 'Marca actualizada exitosamente.');
    }

    /**
     * Set the active/inactive state of a brand explicitly and idempotently.
     */
    public function setStatus(SetStatusRequest $request, Company $company, int|string $brand): JsonResponse|RedirectResponse
    {
        /** @var Brand $brandModel */
        $brandModel = Brand::findOrFail((int) $brand);
        $newStatus = $request->boolean('is_active');

        if ($brandModel->is_active !== $newStatus) {
            $brandModel->update(['is_active' => $newStatus]);
        }

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => $newStatus ? 'Marca activada exitosamente.' : 'Marca desactivada exitosamente.',
                'brand' => $brandModel->fresh(),
            ]);
        }

        return back()->with('success', $newStatus ? 'Marca activada exitosamente.' : 'Marca desactivada exitosamente.');
    }

    /**
     * Delete an existing brand if it has no associated products.
     */
    public function destroy(Company $company, int|string $brand): JsonResponse|RedirectResponse
    {
        /** @var Brand $brandModel */
        $brandModel = Brand::withCount('products')->findOrFail((int) $brand);

        if ($brandModel->products_count > 0) {
            if (request()->wantsJson()) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'No se puede eliminar la marca porque tiene '.$brandModel->products_count.' producto(s) asociado(s).',
                ], 422);
            }

            return back()->withErrors(['brand' => 'No se puede eliminar la marca porque tiene '.$brandModel->products_count.' producto(s) asociado(s).']);
        }

        $brandModel->delete();

        if (request()->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Marca eliminada exitosamente.',
            ]);
        }

        return back()->with('success', 'Marca eliminada exitosamente.');
    }
}
