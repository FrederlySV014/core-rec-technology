<?php

namespace App\Modules\Inventory\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Http\Requests\SetStatusRequest;
use App\Modules\Companies\Models\Company;
use App\Modules\Inventory\Http\Requests\StoreWarehouseRequest;
use App\Modules\Inventory\Http\Requests\UpdateWarehouseRequest;
use App\Modules\Inventory\Models\Warehouse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Validation\ValidationException;

class WarehouseController extends Controller
{
    /**
     * Store a newly created warehouse.
     */
    public function store(StoreWarehouseRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $data = $request->validated();
        $isFirst = Warehouse::count() === 0;

        if ($isFirst || ! empty($data['is_default'])) {
            $data['is_default'] = true;
            $data['is_active'] = true;
        }

        $warehouse = Warehouse::create($data);

        if ($warehouse->is_default) {
            $warehouse->markAsDefault();
        }

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Almacén registrado exitosamente.',
                'warehouse' => $warehouse->fresh(),
            ], 201);
        }

        return back()->with('success', 'Almacén registrado exitosamente.');
    }

    /**
     * Update an existing warehouse.
     */
    public function update(UpdateWarehouseRequest $request, Company $company, int|string $warehouse): JsonResponse|RedirectResponse
    {
        /** @var Warehouse $wh */
        $wh = Warehouse::findOrFail((int) $warehouse);
        $data = $request->validated();

        $wh->update($data);

        if (! empty($data['is_default'])) {
            $wh->markAsDefault();
        }

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Almacén actualizado exitosamente.',
                'warehouse' => $wh->fresh(),
            ]);
        }

        return back()->with('success', 'Almacén actualizado exitosamente.');
    }

    /**
     * Set active/inactive state of a warehouse.
     */
    public function setStatus(SetStatusRequest $request, Company $company, int|string $warehouse): JsonResponse|RedirectResponse
    {
        /** @var Warehouse $wh */
        $wh = Warehouse::findOrFail((int) $warehouse);
        $newStatus = $request->boolean('is_active');

        if ($wh->is_default && ! $newStatus) {
            throw ValidationException::withMessages([
                'is_active' => 'No se puede desactivar el almacén principal por defecto de la empresa.',
            ]);
        }

        if ($wh->is_active !== $newStatus) {
            $wh->update(['is_active' => $newStatus]);
        }

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => $newStatus ? 'Almacén activado exitosamente.' : 'Almacén desactivado exitosamente.',
                'warehouse' => $wh->fresh(),
            ]);
        }

        return back()->with('success', $newStatus ? 'Almacén activado exitosamente.' : 'Almacén desactivado exitosamente.');
    }

    /**
     * Mark a warehouse as the default warehouse.
     */
    public function setDefault(Company $company, int|string $warehouse): JsonResponse|RedirectResponse
    {
        /** @var Warehouse $wh */
        $wh = Warehouse::findOrFail((int) $warehouse);
        $wh->markAsDefault();

        if (request()->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Almacén '{$wh->name}' establecido como principal.",
                'warehouse' => $wh->fresh(),
            ]);
        }

        return back()->with('success', "Almacén '{$wh->name}' establecido como principal.");
    }

    /**
     * Delete a warehouse if it has no stock or is not default.
     */
    public function destroy(Company $company, int|string $warehouse): JsonResponse|RedirectResponse
    {
        /** @var Warehouse $wh */
        $wh = Warehouse::findOrFail((int) $warehouse);

        if ($wh->is_default) {
            throw ValidationException::withMessages([
                'warehouse' => 'No se puede eliminar el almacén principal por defecto de la empresa.',
            ]);
        }

        $hasStock = $wh->stocks()->where('current_quantity', '>', 0)->exists();
        if ($hasStock) {
            throw ValidationException::withMessages([
                'warehouse' => 'No se puede eliminar un almacén que cuenta con existencias físicas registradas.',
            ]);
        }

        $wh->delete();

        if (request()->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Almacén eliminado exitosamente.',
            ]);
        }

        return back()->with('success', 'Almacén eliminado exitosamente.');
    }
}
