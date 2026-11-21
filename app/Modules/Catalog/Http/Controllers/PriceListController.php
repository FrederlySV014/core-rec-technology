<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Http\Requests\SetStatusRequest;
use App\Modules\Catalog\Http\Requests\StorePriceListRequest;
use App\Modules\Catalog\Http\Requests\UpdatePriceListRequest;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Companies\Models\Company;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;

class PriceListController extends Controller
{
    /**
     * Store a newly created price list.
     */
    public function store(StorePriceListRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $data = $request->validated();
        $isDefault = $request->boolean('is_default');

        $priceList = PriceList::create($data);

        if ($isDefault || PriceList::count() === 1) {
            $priceList->markAsDefault();
        }

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Lista de precios registrada exitosamente.',
                'price_list' => $priceList->fresh(),
            ], 201);
        }

        return back()->with('success', 'Lista de precios registrada exitosamente.');
    }

    /**
     * Update an existing price list.
     */
    public function update(UpdatePriceListRequest $request, Company $company, int|string $priceList): JsonResponse|RedirectResponse
    {
        /** @var PriceList $list */
        $list = PriceList::findOrFail((int) $priceList);
        $data = $request->validated();
        $isDefault = $request->boolean('is_default');

        $list->update($data);

        if ($isDefault && ! $list->is_default) {
            $list->markAsDefault();
        }

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Lista de precios actualizada exitosamente.',
                'price_list' => $list->fresh(),
            ]);
        }

        return back()->with('success', 'Lista de precios actualizada exitosamente.');
    }

    /**
     * Set the active/inactive state of a price list.
     */
    public function setStatus(SetStatusRequest $request, Company $company, int|string $priceList): JsonResponse|RedirectResponse
    {
        /** @var PriceList $list */
        $list = PriceList::findOrFail((int) $priceList);
        $newStatus = $request->boolean('is_active');

        if (! $newStatus && $list->is_default) {
            if ($request->wantsJson()) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'No se puede desactivar la lista de precios por defecto. Asigne otra lista como predeterminada primero.',
                ], 422);
            }

            return back()->withErrors(['price_list' => 'No se puede desactivar la lista de precios por defecto.']);
        }

        if ($list->is_active !== $newStatus) {
            $list->update(['is_active' => $newStatus]);
        }

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => $newStatus ? 'Lista de precios activada exitosamente.' : 'Lista de precios desactivada exitosamente.',
                'price_list' => $list->fresh(),
            ]);
        }

        return back()->with('success', $newStatus ? 'Lista de precios activada exitosamente.' : 'Lista de precios desactivada exitosamente.');
    }

    /**
     * Mark a price list as the default list for the company.
     */
    public function setDefault(Company $company, int|string $priceList): JsonResponse|RedirectResponse
    {
        /** @var PriceList $list */
        $list = PriceList::findOrFail((int) $priceList);
        $list->markAsDefault();

        if (request()->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "La lista \"{$list->name}\" ahora es la lista de precios por defecto.",
                'price_list' => $list->fresh(),
            ]);
        }

        return back()->with('success', "La lista \"{$list->name}\" ahora es la lista de precios por defecto.");
    }

    /**
     * Delete an existing price list if not default.
     */
    public function destroy(Company $company, int|string $priceList): JsonResponse|RedirectResponse
    {
        /** @var PriceList $list */
        $list = PriceList::withCount('prices')->findOrFail((int) $priceList);

        if ($list->is_default) {
            $msg = 'No se puede eliminar la lista de precios predeterminada de la empresa.';
            if (request()->wantsJson()) {
                return response()->json(['status' => 'error', 'message' => $msg], 422);
            }

            return back()->withErrors(['price_list' => $msg]);
        }

        if ($list->prices_count > 0) {
            $msg = "No se puede eliminar la lista porque contiene {$list->prices_count} precio(s) asignado(s).";
            if (request()->wantsJson()) {
                return response()->json(['status' => 'error', 'message' => $msg], 422);
            }

            return back()->withErrors(['price_list' => $msg]);
        }

        $list->delete();

        if (request()->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Lista de precios eliminada exitosamente.',
            ]);
        }

        return back()->with('success', 'Lista de precios eliminada exitosamente.');
    }
}
