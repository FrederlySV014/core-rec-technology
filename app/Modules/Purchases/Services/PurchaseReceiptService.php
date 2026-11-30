<?php

namespace App\Modules\Purchases\Services;

use App\Models\User;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\InventoryStockService;
use App\Modules\Purchases\Enums\PurchaseOrderStatus;
use App\Modules\Purchases\Models\PurchaseOrder;
use App\Modules\Purchases\Models\PurchaseOrderItem;
use App\Modules\Purchases\Models\PurchaseReceipt;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PurchaseReceiptService
{
    public function __construct(
        protected InventoryStockService $inventoryService
    ) {}

    /**
     * Record a partial or full goods receipt for an approved purchase order.
     * Strictly guarantees that ONLY received quantities generate inventory inflows and Kardex records.
     *
     * @param  list<array{purchase_order_item_id: int, received_quantity: float, unit_cost?: float|null}>  $itemsData
     *
     * @throws ValidationException
     */
    public function recordReceipt(
        PurchaseOrder $order,
        array $itemsData,
        ?Warehouse $warehouse = null,
        ?string $supplierDocumentNumber = null,
        ?User $actor = null,
        ?string $notes = null
    ): PurchaseReceipt {
        if (empty($itemsData)) {
            throw ValidationException::withMessages([
                'items' => 'Debe especificar al menos un producto recibido.',
            ]);
        }

        return DB::connection($order->getConnectionName())->transaction(function () use (
            $order,
            $itemsData,
            $warehouse,
            $supplierDocumentNumber,
            $actor,
            $notes
        ) {
            /** @var PurchaseOrder $lockedOrder */
            $lockedOrder = PurchaseOrder::with(['warehouse', 'supplier', 'items.product'])
                ->where('id', $order->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $lockedOrder->status->canReceive()) {
                throw ValidationException::withMessages([
                    'status' => "La orden de compra {$lockedOrder->order_number} debe estar Aprobada o en Recepción Parcial para recibir mercadería (estado actual: {$lockedOrder->status->label()}).",
                ]);
            }

            $targetWarehouse = $warehouse ?? $lockedOrder->warehouse;
            if (! $targetWarehouse->is_active) {
                throw ValidationException::withMessages([
                    'warehouse_id' => 'El almacén de recepción seleccionado se encuentra inactivo.',
                ]);
            }

            $orderItemsById = $lockedOrder->items->keyBy('id');
            $epsilon = 0.0001;

            // Validate every incoming receipt line before creating any records
            $validatedLines = [];
            $seenItemIds = [];
            foreach ($itemsData as $idx => $entry) {
                $itemId = (int) $entry['purchase_order_item_id'];
                $qtyToReceive = (float) $entry['received_quantity'];

                if (in_array($itemId, $seenItemIds, true)) {
                    throw ValidationException::withMessages([
                        "items.{$idx}.purchase_order_item_id" => 'No se puede repetir la misma línea de orden de compra dentro de una misma recepción.',
                    ]);
                }
                $seenItemIds[] = $itemId;

                /** @var PurchaseOrderItem|null $orderItem */
                $orderItem = $orderItemsById->get($itemId);
                if (! $orderItem) {
                    throw ValidationException::withMessages([
                        "items.{$idx}.purchase_order_item_id" => "La línea ID {$itemId} no pertenece a la orden de compra {$lockedOrder->order_number}.",
                    ]);
                }

                if ($qtyToReceive <= 0) {
                    throw ValidationException::withMessages([
                        "items.{$idx}.received_quantity" => 'La cantidad recibida debe ser mayor a cero.',
                    ]);
                }

                $pending = $orderItem->pendingQuantity();
                if ($qtyToReceive > ($pending + $epsilon)) {
                    throw ValidationException::withMessages([
                        "items.{$idx}.received_quantity" => "La cantidad recibida ({$qtyToReceive}) supera el saldo pendiente ({$pending}) para '{$orderItem->product_name}'.",
                    ]);
                }

                $unitCost = isset($entry['unit_cost'])
                    ? (float) $entry['unit_cost']
                    : (float) $orderItem->unit_cost;

                $validatedLines[] = [
                    'order_item' => $orderItem,
                    'received_quantity' => $qtyToReceive,
                    'unit_cost' => $unitCost,
                ];
            }

            $nextId = (int) (PurchaseReceipt::query()->orderByDesc('id')->lockForUpdate()->value('id') ?? 0) + 1;
            $receiptNumber = sprintf('REC-%06d', $nextId);

            /** @var PurchaseReceipt $receipt */
            $receipt = PurchaseReceipt::create([
                'receipt_number' => $receiptNumber,
                'purchase_order_id' => $lockedOrder->id,
                'warehouse_id' => $targetWarehouse->id,
                'supplier_document_number' => $supplierDocumentNumber ? trim($supplierDocumentNumber) : null,
                'received_at' => now(),
                'notes' => $notes ? trim($notes) : null,
                'user_id' => $actor?->id,
            ]);

            foreach ($validatedLines as $line) {
                /** @var PurchaseOrderItem $orderItem */
                $orderItem = $line['order_item'];
                $receivedQty = $line['received_quantity'];
                $unitCost = $line['unit_cost'];

                $receipt->items()->create([
                    'purchase_order_item_id' => $orderItem->id,
                    'product_id' => $orderItem->product_id,
                    'received_quantity' => $receivedQty,
                    'unit_cost' => $unitCost,
                ]);

                // Update cumulative received_quantity on the order line
                $newReceivedTotal = round((float) $orderItem->received_quantity + $receivedQty, 4);
                $orderItem->update([
                    'received_quantity' => $newReceivedTotal,
                ]);

                // Update product reference cost price if positive unit cost received
                if ($unitCost > 0) {
                    $orderItem->product->update([
                        'cost_price' => $unitCost,
                    ]);
                }

                // Atomically record inventory inflow ONLY for physical products and received quantity
                $isPhysicalProduct = $orderItem->product->item_type === null || $orderItem->product->item_type->isPhysical();

                if ($isPhysicalProduct) {
                    $noteText = "Recepción {$receipt->receipt_number} (OC {$lockedOrder->order_number})";
                    if ($supplierDocumentNumber) {
                        $noteText .= " — Doc: {$supplierDocumentNumber}";
                    }

                    $this->inventoryService->recordMovement(
                        product: $orderItem->product,
                        warehouse: $targetWarehouse,
                        type: StockMovementType::Purchase,
                        quantity: $receivedQty,
                        actor: $actor,
                        unitCost: $unitCost,
                        notes: $noteText,
                        referenceType: 'purchase_receipt',
                        referenceId: $receipt->id
                    );
                }
            }

            // Re-evaluate PurchaseOrder status based on all order items
            $lockedOrder->load('items');
            $allFulfilled = $lockedOrder->items->every(
                fn (PurchaseOrderItem $item) => $item->pendingQuantity() <= $epsilon
            );

            $lockedOrder->update([
                'status' => $allFulfilled
                    ? PurchaseOrderStatus::Received
                    : PurchaseOrderStatus::PartiallyReceived,
            ]);

            return $receipt->load(['purchaseOrder.supplier', 'warehouse', 'items.product']);
        });
    }
}
