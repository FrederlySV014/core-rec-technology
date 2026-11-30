<?php

namespace App\Modules\Inventory\Services;

use App\Models\User;
use App\Modules\Catalog\Enums\ItemType;
use App\Modules\Catalog\Models\Product;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\ProductStock;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Models\Warehouse;
use Illuminate\Database\Eloquent\Collection;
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

        return DB::connection('tenant')->transaction(function () use (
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
        if (! $product->item_type->isPhysical()) {
            throw ValidationException::withMessages([
                'product_id' => 'Los servicios intangibles no gestionan transferencias de stock físico.',
            ]);
        }

        if ($sourceWarehouse->id === $destinationWarehouse->id) {
            throw ValidationException::withMessages([
                'destination_warehouse_id' => 'El almacén de destino debe ser diferente al almacén de origen.',
            ]);
        }

        return DB::connection('tenant')->transaction(function () use (
            $product,
            $sourceWarehouse,
            $destinationWarehouse,
            $quantity,
            $actor,
            $notes
        ) {
            $orderedWarehouseIds = [$sourceWarehouse->id, $destinationWarehouse->id];
            sort($orderedWarehouseIds);

            foreach ($orderedWarehouseIds as $warehouseId) {
                $stock = ProductStock::firstOrCreate(
                    [
                        'product_id' => $product->id,
                        'warehouse_id' => $warehouseId,
                    ],
                    [
                        'current_quantity' => 0.0000,
                        'min_quantity' => 0.0000,
                    ]
                );

                ProductStock::where('id', $stock->id)->lockForUpdate()->firstOrFail();
            }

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
     * Record a customer return (ReturnIn) or supplier return (ReturnOut) atomically.
     *
     * @throws ValidationException
     */
    public function recordReturn(
        Product $product,
        Warehouse $warehouse,
        StockMovementType $type,
        float $quantity,
        ?User $actor = null,
        ?float $unitCost = null,
        ?string $notes = null,
        ?int $referenceId = null
    ): StockMovement {
        if (! in_array($type, [StockMovementType::ReturnIn, StockMovementType::ReturnOut], true)) {
            throw ValidationException::withMessages([
                'type' => 'El tipo de movimiento debe corresponder a una devolución válida.',
            ]);
        }

        $referenceType = $type === StockMovementType::ReturnIn ? 'customer_return' : 'supplier_return';

        return $this->recordMovement(
            product: $product,
            warehouse: $warehouse,
            type: $type,
            quantity: $quantity,
            actor: $actor,
            unitCost: $unitCost,
            notes: $notes,
            referenceType: $referenceType,
            referenceId: $referenceId
        );
    }

    /**
     * Verify mathematical consistency between StockMovement Kardex history and ProductStock balances.
     *
     * Checks two invariants per (product_id, warehouse_id) pair:
     * 1. Chronological chain integrity: previous_quantity == running_balance and new_quantity == previous_quantity +/- quantity.
     * 2. Balance reconciliation: final Kardex running balance == product_stocks.current_quantity.
     *
     * @return array{
     *     is_consistent: bool,
     *     checked_pairs: int,
     *     checked_movements: int,
     *     discrepancies: list<array{
     *         product_id: int,
     *         warehouse_id: int,
     *         issue: string,
     *         expected_quantity: float,
     *         recorded_quantity: float,
     *         movement_id: int|null
     *     }>
     * }
     */
    public function verifyConsistency(?Product $product = null, ?Warehouse $warehouse = null): array
    {
        $epsilon = 0.0001;

        $stocksQuery = ProductStock::query();
        $movementsQuery = StockMovement::query()->orderBy('created_at')->orderBy('id');

        if ($product !== null) {
            $stocksQuery->where('product_id', $product->id);
            $movementsQuery->where('product_id', $product->id);
        }

        if ($warehouse !== null) {
            $stocksQuery->where('warehouse_id', $warehouse->id);
            $movementsQuery->where('warehouse_id', $warehouse->id);
        }

        /** @var Collection<int, ProductStock> $stocks */
        $stocks = $stocksQuery->get();
        /** @var Collection<int, StockMovement> $movements */
        $movements = $movementsQuery->get();

        $stocksByPair = [];
        foreach ($stocks as $stock) {
            $key = "{$stock->product_id}:{$stock->warehouse_id}";
            $stocksByPair[$key] = $stock;
        }

        $movementsByPair = [];
        foreach ($movements as $movement) {
            $key = "{$movement->product_id}:{$movement->warehouse_id}";
            $movementsByPair[$key][] = $movement;
        }

        $allKeys = array_values(array_unique(array_merge(array_keys($stocksByPair), array_keys($movementsByPair))));
        $discrepancies = [];

        foreach ($allKeys as $key) {
            [$prodIdStr, $whIdStr] = explode(':', $key);
            $prodId = (int) $prodIdStr;
            $whId = (int) $whIdStr;

            $pairMovements = $movementsByPair[$key] ?? [];
            $runningBalance = 0.0;

            foreach ($pairMovements as $movement) {
                $prev = (float) $movement->previous_quantity;
                $qty = (float) $movement->quantity;
                $recordedNew = (float) $movement->new_quantity;

                if (abs($prev - $runningBalance) > $epsilon) {
                    $discrepancies[] = [
                        'product_id' => $prodId,
                        'warehouse_id' => $whId,
                        'issue' => 'chain_previous_mismatch',
                        'expected_quantity' => round($runningBalance, 4),
                        'recorded_quantity' => round($prev, 4),
                        'movement_id' => $movement->id,
                    ];
                }

                $expectedNew = $movement->type->isSubtraction()
                    ? $prev - $qty
                    : $prev + $qty;

                if (abs($recordedNew - $expectedNew) > $epsilon) {
                    $discrepancies[] = [
                        'product_id' => $prodId,
                        'warehouse_id' => $whId,
                        'issue' => 'movement_math_mismatch',
                        'expected_quantity' => round($expectedNew, 4),
                        'recorded_quantity' => round($recordedNew, 4),
                        'movement_id' => $movement->id,
                    ];
                }

                $runningBalance = $expectedNew;
            }

            $stockRecord = $stocksByPair[$key] ?? null;
            $recordedStock = $stockRecord !== null ? (float) $stockRecord->current_quantity : 0.0;

            if (abs($recordedStock - $runningBalance) > $epsilon) {
                $discrepancies[] = [
                    'product_id' => $prodId,
                    'warehouse_id' => $whId,
                    'issue' => 'stock_balance_mismatch',
                    'expected_quantity' => round($runningBalance, 4),
                    'recorded_quantity' => round($recordedStock, 4),
                    'movement_id' => null,
                ];
            }
        }

        return [
            'is_consistent' => count($discrepancies) === 0,
            'checked_pairs' => count($allKeys),
            'checked_movements' => $movements->count(),
            'discrepancies' => $discrepancies,
        ];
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
        if (! $product->item_type->isPhysical()) {
            throw ValidationException::withMessages([
                'product_id' => 'Los servicios intangibles no admiten umbrales de stock físico.',
            ]);
        }

        if ($minQuantity < 0) {
            throw ValidationException::withMessages([
                'min_quantity' => 'El stock mínimo no puede ser negativo.',
            ]);
        }

        if ($maxQuantity !== null && $maxQuantity > 0 && $maxQuantity < $minQuantity) {
            throw ValidationException::withMessages([
                'max_quantity' => 'El stock máximo debe ser mayor o igual al stock mínimo.',
            ]);
        }

        return DB::connection('tenant')->transaction(function () use ($product, $warehouse, $minQuantity, $maxQuantity): ProductStock {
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

            $lockedStock = ProductStock::where('id', $stock->id)->lockForUpdate()->firstOrFail();
            $lockedStock->update([
                'min_quantity' => $minQuantity,
                'max_quantity' => $maxQuantity,
            ]);

            return $lockedStock;
        });
    }
}
