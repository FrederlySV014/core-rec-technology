<?php

namespace App\Modules\Inventory\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Companies\Models\Company;
use App\Modules\Inventory\Http\Requests\StoreInventoryCountRequest;
use App\Modules\Inventory\Http\Requests\UpdateInventoryCountItemsRequest;
use App\Modules\Inventory\Models\InventoryCount;
use App\Modules\Inventory\Models\InventoryCountItem;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\InventoryCountService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class InventoryCountController extends Controller
{
    public function __construct(
        protected InventoryCountService $countService
    ) {}

    /**
     * Show detail of a physical inventory count and its items.
     */
    public function show(Request $request, Company $company, int|string $count): JsonResponse
    {
        /** @var InventoryCount $inventoryCount */
        $inventoryCount = InventoryCount::with(['warehouse', 'creator', 'completer', 'items.product.unitOfMeasure'])
            ->findOrFail((int) $count);

        return response()->json([
            'status' => 'ok',
            'count' => $this->serializeCount($inventoryCount),
        ]);
    }

    /**
     * Start a new physical inventory count session.
     */
    public function store(StoreInventoryCountRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $validated = $request->validated();

        /** @var Warehouse $warehouse */
        $warehouse = Warehouse::findOrFail((int) $validated['warehouse_id']);

        /** @var list<int>|null $productIds */
        $productIds = isset($validated['product_ids'])
            ? array_values(array_map(fn ($id): int => (int) $id, $validated['product_ids']))
            : null;

        $count = $this->countService->startCount(
            warehouse: $warehouse,
            actor: $request->user(),
            productIds: $productIds,
            notes: $validated['notes'] ?? null
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Conteo físico {$count->count_number} iniciado exitosamente.",
                'count' => $this->serializeCount($count),
            ], 201);
        }

        return back()->with('success', "Conteo físico {$count->count_number} iniciado exitosamente.");
    }

    /**
     * Save physical counted quantities for items in an in-progress count.
     */
    public function updateItems(UpdateInventoryCountItemsRequest $request, Company $company, int|string $count): JsonResponse|RedirectResponse
    {
        /** @var InventoryCount $inventoryCount */
        $inventoryCount = InventoryCount::findOrFail((int) $count);
        $validated = $request->validated();

        /** @var list<array{product_id: int, counted_quantity: float, notes?: string|null}> $items */
        $items = array_values(array_map(fn (array $item): array => [
            'product_id' => (int) $item['product_id'],
            'counted_quantity' => (float) $item['counted_quantity'],
            'notes' => $item['notes'] ?? null,
        ], $validated['items']));

        $updated = $this->countService->updateCountItems($inventoryCount, $items);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Cantidades contadas guardadas exitosamente.',
                'count' => $this->serializeCount($updated),
            ]);
        }

        return back()->with('success', 'Cantidades contadas guardadas exitosamente.');
    }

    /**
     * Reconcile and complete a physical count session.
     */
    public function complete(Request $request, Company $company, int|string $count): JsonResponse|RedirectResponse
    {
        /** @var InventoryCount $inventoryCount */
        $inventoryCount = InventoryCount::findOrFail((int) $count);

        $completed = $this->countService->completeCount($inventoryCount, $request->user());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Conteo físico {$completed->count_number} conciliado y cerrado exitosamente.",
                'count' => $this->serializeCount($completed),
            ]);
        }

        return back()->with('success', "Conteo físico {$completed->count_number} conciliado y cerrado exitosamente.");
    }

    /**
     * Cancel an in-progress physical count session.
     */
    public function cancel(Request $request, Company $company, int|string $count): JsonResponse|RedirectResponse
    {
        /** @var InventoryCount $inventoryCount */
        $inventoryCount = InventoryCount::findOrFail((int) $count);

        $cancelled = $this->countService->cancelCount($inventoryCount);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Conteo físico {$cancelled->count_number} anulado.",
                'count' => $this->serializeCount($cancelled),
            ]);
        }

        return back()->with('success', "Conteo físico {$cancelled->count_number} anulado.");
    }

    /**
     * Serialize an InventoryCount with its items.
     *
     * @return array<string, mixed>
     */
    protected function serializeCount(InventoryCount $count): array
    {
        return [
            'id' => $count->id,
            'count_number' => $count->count_number,
            'warehouse' => [
                'id' => $count->warehouse->id,
                'name' => $count->warehouse->name,
                'code' => $count->warehouse->code,
            ],
            'status' => $count->status->value,
            'status_label' => $count->status->label(),
            'notes' => $count->notes,
            'creator' => $count->creator ? [
                'id' => $count->creator->id,
                'name' => $count->creator->name,
            ] : null,
            'completer' => $count->completer ? [
                'id' => $count->completer->id,
                'name' => $count->completer->name,
            ] : null,
            'completed_at' => $count->completed_at?->toIso8601String(),
            'created_at' => $count->created_at?->toIso8601String(),
            'items' => $count->items->map(fn (InventoryCountItem $item) => [
                'id' => $item->id,
                'product_id' => $item->product_id,
                'product_sku' => $item->product->sku,
                'product_name' => $item->product->name,
                'unit_code' => $item->product->unitOfMeasure->code,
                'system_quantity' => (float) $item->system_quantity,
                'counted_quantity' => $item->counted_quantity !== null ? (float) $item->counted_quantity : null,
                'difference' => $item->difference !== null ? (float) $item->difference : null,
                'notes' => $item->notes,
            ])->values()->all(),
        ];
    }
}
