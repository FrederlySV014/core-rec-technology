<?php

namespace App\Modules\Inventory\Services;

use App\Models\User;
use App\Modules\Catalog\Enums\ItemType;
use App\Modules\Catalog\Models\Product;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\ProductStock;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Models\Warehouse;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InventoryStockService
{
    /**
     * Record a stock movement atomically and adjust current warehouse inventory.
     *
     * @throws ValidationException
     */
    public function recordMovement(
        Product $product,
        Warehouse $warehouse,
        StockMovementType $type,
        float $quantity,
        ?User $actor = null,
        ?float $unitCost = null,
        ?string $notes = null,
        ?string $referenceType = null,
        ?int $referenceId = null
    ): StockMovement {
        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                'quantity' => 'La cantidad para el movimiento debe ser mayor a cero.',
            ]);
        }

        return DB::transaction(function () use (
            $product,
            $warehouse,
            $type,
            $quantity,
            $actor,
            $unitCost,
            $notes,
            $referenceType,
            $referenceId
        ) {
            /** @var ProductStock $stock */
            $stock = ProductStock::firstOrCreate(
                [
                    'product_id' => $product->id,
                    'warehouse_id' => $warehouse->id,
                ],
                [
                    'current_quantity' => 0.0000,
                    'min_quantity' => 0.0000,
                ]
            );

            // Re-fetch with row lock for update
            $lockedStock = ProductStock::where('id', $stock->id)->lockForUpdate()->firstOrFail();
            $prevQty = (float) $lockedStock->current_quantity;

            if ($type->isSubtraction()) {
                $isPhysical = $product->item_type instanceof ItemType ? $product->item_type->isPhysical() : true;
                if ($isPhysical && ($prevQty - $quantity) < 0) {
                    throw ValidationException::withMessages([
                        'quantity' => "Existencias insuficientes en el almacén '{$warehouse->name}'. Stock actual: {$prevQty}, solicitado: {$quantity}.",
                    ]);
                }
                $newQty = $prevQty - $quantity;
            } else {
                $newQty = $prevQty + $quantity;
            }

            $lockedStock->update([
                'current_quantity' => $newQty,
            ]);

            $cost = $unitCost ?? ($product->cost_price !== null ? (float) $product->cost_price : null);

            return StockMovement::create([
                'product_id' => $product->id,
                'warehouse_id' => $warehouse->id,
                'user_id' => $actor?->id,
                'type' => $type,
                'quantity' => $quantity,
                'previous_quantity' => $prevQty,
                'new_quantity' => $newQty,
                'unit_cost' => $cost,
                'reference_type' => $referenceType,
                'reference_id' => $referenceId,
                'notes' => $notes,
            ]);
        });
    }

    /**
     * Transfer stock between two warehouses of the same tenant company.
     *
     * @return array{out: StockMovement, in: StockMovement}
     *
     * @throws ValidationException
     */
    public function transfer(
        Product $product,
        Warehouse $sourceWarehouse,
        Warehouse $destinationWarehouse,
        float $quantity,
        ?User $actor = null,
        ?string $notes = null
    ): array {
        if ($sourceWarehouse->id === $destinationWarehouse->id) {
            throw ValidationException::withMessages([
                'destination_warehouse_id' => 'El almacén de destino debe ser diferente al almacén de origen.',
            ]);
        }

        return DB::transaction(function () use (
            $product,
            $sourceWarehouse,
            $destinationWarehouse,
            $quantity,
            $actor,
            $notes
        ) {
            $transferNoteOut = "Transferencia hacia almacén '{$destinationWarehouse->name}'. ".($notes ?: '');
            $outMovement = $this->recordMovement(
                product: $product,
                warehouse: $sourceWarehouse,
                type: StockMovementType::TransferOut,
                quantity: $quantity,
                actor: $actor,
                notes: trim($transferNoteOut),
                referenceType: 'warehouse_transfer',
                referenceId: $destinationWarehouse->id
            );

            $transferNoteIn = "Transferencia recibida desde almacén '{$sourceWarehouse->name}'. ".($notes ?: '');
            $inMovement = $this->recordMovement(
                product: $product,
                warehouse: $destinationWarehouse,
                type: StockMovementType::TransferIn,
                quantity: $quantity,
                actor: $actor,
                notes: trim($transferNoteIn),
                referenceType: 'warehouse_transfer',
                referenceId: $sourceWarehouse->id
            );

            return [
                'out' => $outMovement,
                'in' => $inMovement,
            ];
        });
    }

    /**
     * Set min/max quantity thresholds for a product in a warehouse.
     */
    public function setThresholds(
        Product $product,
        Warehouse $warehouse,
        float $minQuantity,
        ?float $maxQuantity = null
    ): ProductStock {
        /** @var ProductStock $stock */
        $stock = ProductStock::firstOrCreate(
            [
                'product_id' => $product->id,
                'warehouse_id' => $warehouse->id,
            ],
            [
                'current_quantity' => 0.0000,
            ]
        );

        $stock->update([
            'min_quantity' => $minQuantity,
            'max_quantity' => $maxQuantity,
        ]);

        return $stock;
    }
}
