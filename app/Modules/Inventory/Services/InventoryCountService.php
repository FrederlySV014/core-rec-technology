<?php

namespace App\Modules\Inventory\Services;

use App\Models\User;
use App\Modules\Catalog\Enums\ItemType;
use App\Modules\Catalog\Models\Product;
use App\Modules\Inventory\Enums\InventoryCountStatus;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\InventoryCount;
use App\Modules\Inventory\Models\InventoryCountItem;
use App\Modules\Inventory\Models\ProductStock;
use App\Modules\Inventory\Models\Warehouse;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InventoryCountService
{
    public function __construct(
        protected InventoryStockService $stockService
    ) {}

    /**
     * Start a new physical inventory count session for a warehouse.
     *
     * @param  list<int>|null  $productIds
     *
     * @throws ValidationException
     */
    public function startCount(
        Warehouse $warehouse,
        ?User $actor = null,
        ?array $productIds = null,
        ?string $notes = null
    ): InventoryCount {
        if (! $warehouse->is_active) {
            throw ValidationException::withMessages([
                'warehouse_id' => 'No se puede iniciar un conteo físico en un almacén inactivo.',
            ]);
        }

        return DB::connection('tenant')->transaction(function () use ($warehouse, $actor, $productIds, $notes) {
            $productsQuery = Product::query()
                ->where('is_active', true)
                ->where('item_type', ItemType::Standard->value)
                ->orderBy('name');

            if ($productIds !== null && count($productIds) > 0) {
                $productsQuery->whereIn('id', $productIds);
            }

            /** @var Collection<int, Product> $products */
            $products = $productsQuery->get();

            if ($products->isEmpty()) {
                throw ValidationException::withMessages([
                    'product_ids' => 'No existen productos físicos activos para incluir en el conteo.',
                ]);
            }

            $countNumber = $this->generateNextCountNumber();

            /** @var InventoryCount $count */
            $count = InventoryCount::create([
                'count_number' => $countNumber,
                'warehouse_id' => $warehouse->id,
                'status' => InventoryCountStatus::InProgress,
                'notes' => $notes,
                'user_id' => $actor?->id,
            ]);

            $stocksByProduct = ProductStock::where('warehouse_id', $warehouse->id)
                ->whereIn('product_id', $products->pluck('id')->all())
                ->pluck('current_quantity', 'product_id');

            foreach ($products as $product) {
                $systemQty = (float) ($stocksByProduct[$product->id] ?? 0.0);

                InventoryCountItem::create([
                    'inventory_count_id' => $count->id,
                    'product_id' => $product->id,
                    'system_quantity' => $systemQty,
                    'counted_quantity' => null,
                    'difference' => null,
                ]);
            }

            return $count->load(['warehouse', 'creator', 'completer', 'items.product.unitOfMeasure']);
        });
    }

    /**
     * Save counted quantities on an in-progress physical count session.
     *
     * @param  list<array{product_id: int, counted_quantity: float, notes?: string|null}>  $itemsData
     *
     * @throws ValidationException
     */
    public function updateCountItems(InventoryCount $count, array $itemsData): InventoryCount
    {
        if ($count->status !== InventoryCountStatus::InProgress) {
            throw ValidationException::withMessages([
                'status' => 'Solo se pueden registrar cantidades en conteos físicos en progreso.',
            ]);
        }

        return DB::connection('tenant')->transaction(function () use ($count, $itemsData) {
            /** @var InventoryCount $lockedCount */
            $lockedCount = InventoryCount::where('id', $count->id)->lockForUpdate()->firstOrFail();

            if ($lockedCount->status !== InventoryCountStatus::InProgress) {
                throw ValidationException::withMessages([
                    'status' => 'El conteo físico ya no se encuentra en progreso.',
                ]);
            }

            $existingItems = $lockedCount->items()->get()->keyBy('product_id');

            foreach ($itemsData as $entry) {
                $productId = (int) $entry['product_id'];
                /** @var InventoryCountItem|null $item */
                $item = $existingItems->get($productId);

                if (! $item) {
                    throw ValidationException::withMessages([
                        'items' => "El producto ID {$productId} no forma parte de este conteo físico.",
                    ]);
                }

                $counted = (float) $entry['counted_quantity'];
                $systemQty = (float) $item->system_quantity;
                $diff = $counted - $systemQty;

                $item->update([
                    'counted_quantity' => $counted,
                    'difference' => $diff,
                    'notes' => $entry['notes'] ?? $item->notes,
                ]);
            }

            return $lockedCount->load(['warehouse', 'creator', 'completer', 'items.product.unitOfMeasure']);
        });
    }

    /**
     * Reconcile and complete a physical count session, recording CountIn/CountOut movements for discrepancies.
     *
     * @throws ValidationException
     */
    public function completeCount(InventoryCount $count, ?User $actor = null): InventoryCount
    {
        return DB::connection('tenant')->transaction(function () use ($count, $actor) {
            /** @var InventoryCount $lockedCount */
            $lockedCount = InventoryCount::with(['warehouse', 'items.product'])
                ->where('id', $count->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($lockedCount->status !== InventoryCountStatus::InProgress) {
                throw ValidationException::withMessages([
                    'status' => 'Solo se pueden completar conteos físicos que estén en progreso.',
                ]);
            }

            $uncounted = $lockedCount->items->filter(fn (InventoryCountItem $item) => $item->counted_quantity === null);
            if ($uncounted->isNotEmpty()) {
                throw ValidationException::withMessages([
                    'items' => 'Debe registrar la cantidad física contada para todos los productos antes de cerrar el conteo.',
                ]);
            }

            $epsilon = 0.0001;
            $warehouse = $lockedCount->warehouse;

            foreach ($lockedCount->items as $item) {
                /** @var ProductStock|null $currentStock */
                $currentStock = ProductStock::where('product_id', $item->product_id)
                    ->where('warehouse_id', $warehouse->id)
                    ->lockForUpdate()
                    ->first();

                $liveSystemQty = $currentStock !== null ? (float) $currentStock->current_quantity : 0.0;
                $countedQty = (float) $item->counted_quantity;
                $diff = $countedQty - $liveSystemQty;

                $item->update([
                    'system_quantity' => $liveSystemQty,
                    'difference' => $diff,
                ]);

                if (abs($diff) > $epsilon) {
                    $movementType = $diff > 0 ? StockMovementType::CountIn : StockMovementType::CountOut;
                    $note = trim("Conciliación conteo físico {$lockedCount->count_number}".($item->notes ? " — {$item->notes}" : ''));

                    $this->stockService->recordMovement(
                        product: $item->product,
                        warehouse: $warehouse,
                        type: $movementType,
                        quantity: abs($diff),
                        actor: $actor,
                        notes: $note,
                        referenceType: 'inventory_count',
                        referenceId: $lockedCount->id
                    );
                }
            }

            $lockedCount->update([
                'status' => InventoryCountStatus::Completed,
                'completed_by' => $actor?->id,
                'completed_at' => now(),
            ]);

            return $lockedCount->load(['warehouse', 'creator', 'completer', 'items.product.unitOfMeasure']);
        });
    }

    /**
     * Cancel an in-progress physical count without affecting stock balances.
     *
     * @throws ValidationException
     */
    public function cancelCount(InventoryCount $count): InventoryCount
    {
        return DB::connection('tenant')->transaction(function () use ($count) {
            /** @var InventoryCount $lockedCount */
            $lockedCount = InventoryCount::where('id', $count->id)->lockForUpdate()->firstOrFail();

            if ($lockedCount->status !== InventoryCountStatus::InProgress) {
                throw ValidationException::withMessages([
                    'status' => 'Solo se pueden anular conteos físicos en progreso.',
                ]);
            }

            $lockedCount->update([
                'status' => InventoryCountStatus::Cancelled,
            ]);

            return $lockedCount->load(['warehouse', 'creator', 'completer', 'items.product.unitOfMeasure']);
        });
    }

    /**
     * Generate next sequential count number (CF-000001).
     */
    protected function generateNextCountNumber(): string
    {
        $lastId = (int) (InventoryCount::query()->orderByDesc('id')->lockForUpdate()->value('id') ?? 0);

        return sprintf('CF-%06d', $lastId + 1);
    }
}
