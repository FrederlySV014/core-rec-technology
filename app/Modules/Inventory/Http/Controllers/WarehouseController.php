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
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

class WarehouseController extends Controller
{
    /**
     * Store a newly created warehouse.
     */
    public function store(StoreWarehouseRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $data = $request->validated();

        /** @var Warehouse $warehouse */
        $warehouse = DB::connection('tenant')->transaction(function () use ($data): Warehouse {
            $isFirst = Warehouse::count() === 0;

            if ($isFirst || ! empty($data['is_default'])) {
                $data['is_default'] = true;
                $data['is_active'] = true;
            }

            $created = Warehouse::create($data);

            if ($created->is_default) {
                $created->markAsDefault();
            }

            return $created;
        });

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

        if ($wh->is_default && array_key_exists('is_active', $data) && ! (bool) $data['is_active']) {
            throw ValidationException::withMessages([
                'is_active' => 'No se puede desactivar el almacén principal por defecto de la empresa.',
            ]);
        }

        if ($wh->is_default && array_key_exists('is_default', $data) && ! (bool) $data['is_default']) {
            throw ValidationException::withMessages([
                'is_default' => 'Debe designar otro almacén como principal antes de quitar la marca predeterminada a este almacén.',
            ]);
        }

        DB::connection('tenant')->transaction(function () use ($wh, $data): void {
            $wh->update($data);

            if (! empty($data['is_default'])) {
                $wh->markAsDefault();
            }
        });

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
     * Delete a warehouse if it has no stock, Kardex history, or operational references and is not default.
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

        if ($wh->stocks()->where('current_quantity', '!=', 0)->exists()) {
            throw ValidationException::withMessages([
                'warehouse' => 'No se puede eliminar un almacén que cuenta con existencias físicas registradas.',
            ]);
        }

        if ($wh->movements()->exists()) {
            throw ValidationException::withMessages([
                'warehouse' => 'No se puede eliminar un almacén que cuenta con historial de movimientos en el Kardex. Puede desactivarlo en su lugar.',
            ]);
        }

        $operationalRef = $this->findOperationalReference($wh);
        if ($operationalRef !== null) {
            throw ValidationException::withMessages([
                'warehouse' => "No se puede eliminar este almacén porque está referenciado en {$operationalRef}. Puede desactivarlo en su lugar.",
            ]);
        }

        DB::connection('tenant')->transaction(function () use ($wh): void {
            $wh->delete();
        });

        if (request()->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Almacén eliminado exitosamente.',
            ]);
        }

        return back()->with('success', 'Almacén eliminado exitosamente.');
    }

    /**
     * Find any operational tenant table referencing the warehouse.
     */
    protected function findOperationalReference(Warehouse $warehouse): ?string
    {
        /** @var array<string, string> $tables */
        $tables = [
            'inventory_counts' => 'conteos físicos',
            'purchase_quotes' => 'cotizaciones de compra',
            'purchase_orders' => 'órdenes de compra',
            'purchase_receipts' => 'recepciones de compra',
            'sales_orders' => 'pedidos o ventas',
            'sales_quotes' => 'cotizaciones de venta',
            'sales_notes' => 'notas de venta',
        ];

        $schema = Schema::connection('tenant');
        $connection = DB::connection('tenant');

        foreach ($tables as $table => $label) {
            if ($schema->hasTable($table) && $connection->table($table)->where('warehouse_id', $warehouse->id)->exists()) {
                return $label;
            }
        }

        return null;
    }
}
