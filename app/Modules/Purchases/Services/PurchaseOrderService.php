<?php

namespace App\Modules\Purchases\Services;

use App\Models\User;
use App\Modules\Catalog\Enums\TaxClassification;
use App\Modules\Catalog\Models\Product;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchases\Enums\PurchaseOrderStatus;
use App\Modules\Purchases\Models\PurchaseOrder;
use App\Modules\Purchases\Models\PurchaseOrderItem;
use App\Modules\Purchases\Models\PurchaseQuote;
use App\Modules\Purchases\Models\Supplier;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PurchaseOrderService
{
    /**
     * Create a draft purchase order without altering inventory stock.
     *
     * @param  list<array{product_id: int, quantity: float, unit_cost: float}>  $itemsData
     *
     * @throws ValidationException
     */
    public function createOrder(
        Supplier $supplier,
        Warehouse $warehouse,
        array $itemsData,
        string $currencyCode = 'PEN',
        ?string $expectedDate = null,
        ?User $actor = null,
        ?string $notes = null,
        ?PurchaseQuote $sourceQuote = null
    ): PurchaseOrder {
        if (empty($itemsData)) {
            throw ValidationException::withMessages([
                'items' => 'La orden de compra debe incluir al menos un producto.',
            ]);
        }

        return DB::connection($warehouse->getConnectionName())->transaction(function () use (
            $supplier,
            $warehouse,
            $itemsData,
            $currencyCode,
            $expectedDate,
            $actor,
            $notes,
            $sourceQuote
        ) {
            $nextId = (int) (PurchaseOrder::query()->orderByDesc('id')->lockForUpdate()->value('id') ?? 0) + 1;
            $orderNumber = sprintf('OC-%06d', $nextId);

            $prepared = [];
            $subtotal = 0.0;
            $taxAmount = 0.0;
            $totalAmount = 0.0;

            foreach ($itemsData as $idx => $line) {
                $qty = (float) $line['quantity'];
                $unitCost = (float) $line['unit_cost'];

                if ($qty <= 0) {
                    throw ValidationException::withMessages([
                        "items.{$idx}.quantity" => 'La cantidad ordenada debe ser mayor a cero.',
                    ]);
                }

                /** @var Product $product */
                $product = Product::with('unitOfMeasure')->findOrFail((int) $line['product_id']);
                $taxClass = $product->tax_classification ?? TaxClassification::Taxable18;

                $lineSubtotal = round($unitCost * $qty, 4);
                $lineTax = $taxClass === TaxClassification::Taxable18 ? round($lineSubtotal * 0.18, 4) : 0.0;
                $lineTotal = round($lineSubtotal + $lineTax, 4);

                $subtotal += $lineSubtotal;
                $taxAmount += $lineTax;
                $totalAmount += $lineTotal;

                $prepared[] = [
                    'product' => $product,
                    'quantity' => $qty,
                    'unit_cost' => $unitCost,
                    'subtotal' => $lineSubtotal,
                    'tax_amount' => $lineTax,
                    'total_amount' => $lineTotal,
                ];
            }

            /** @var PurchaseOrder $order */
            $order = PurchaseOrder::create([
                'order_number' => $orderNumber,
                'purchase_quote_id' => $sourceQuote?->id,
                'supplier_id' => $supplier->id,
                'warehouse_id' => $warehouse->id,
                'currency_code' => $currencyCode,
                'expected_date' => $expectedDate,
                'subtotal' => round($subtotal, 4),
                'tax_amount' => round($taxAmount, 4),
                'total_amount' => round($totalAmount, 4),
                'status' => PurchaseOrderStatus::Draft,
                'notes' => $notes ? trim($notes) : null,
                'user_id' => $actor?->id,
            ]);

            foreach ($prepared as $line) {
                /** @var Product $product */
                $product = $line['product'];
                $order->items()->create([
                    'product_id' => $product->id,
                    'unit_of_measure_id' => $product->unit_of_measure_id,
                    'product_sku' => $product->sku,
                    'product_name' => $product->name,
                    'ordered_quantity' => $line['quantity'],
                    'received_quantity' => 0.0000,
                    'unit_cost' => $line['unit_cost'],
                    'subtotal' => $line['subtotal'],
                    'tax_amount' => $line['tax_amount'],
                    'total_amount' => $line['total_amount'],
                ]);
            }

            return $order->load(['supplier', 'warehouse', 'items.unitOfMeasure']);
        });
    }

    /**
     * Approve a draft purchase order so it becomes eligible for goods receipt.
     * Approval itself never modifies inventory stock.
     *
     * @throws ValidationException
     */
    public function approveOrder(PurchaseOrder $order, ?User $actor = null): PurchaseOrder
    {
        return DB::connection($order->getConnectionName())->transaction(function () use ($order, $actor) {
            /** @var PurchaseOrder $locked */
            $locked = PurchaseOrder::where('id', $order->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== PurchaseOrderStatus::Draft) {
                throw ValidationException::withMessages([
                    'status' => 'Solo se pueden aprobar órdenes de compra en estado Borrador.',
                ]);
            }

            $locked->update([
                'status' => PurchaseOrderStatus::Approved,
                'approved_by' => $actor?->id,
                'approved_at' => now(),
            ]);

            return $locked->load(['supplier', 'warehouse', 'items.unitOfMeasure']);
        });
    }

    /**
     * Cancel a purchase order if no goods have been received yet.
     *
     * @throws ValidationException
     */
    public function cancelOrder(PurchaseOrder $order): PurchaseOrder
    {
        return DB::connection($order->getConnectionName())->transaction(function () use ($order) {
            /** @var PurchaseOrder $locked */
            $locked = PurchaseOrder::with('items')->where('id', $order->id)->lockForUpdate()->firstOrFail();

            if ($locked->status === PurchaseOrderStatus::Cancelled) {
                throw ValidationException::withMessages([
                    'status' => 'La orden de compra ya se encuentra anulada.',
                ]);
            }

            $hasReceivedItems = $locked->items->contains(
                fn (PurchaseOrderItem $item) => (float) $item->received_quantity > 0.0
            );

            if ($hasReceivedItems || in_array($locked->status, [PurchaseOrderStatus::PartiallyReceived, PurchaseOrderStatus::Received], true)) {
                throw ValidationException::withMessages([
                    'status' => 'No se puede anular una orden de compra que ya tiene mercadería recibida en inventario.',
                ]);
            }

            $locked->update([
                'status' => PurchaseOrderStatus::Cancelled,
            ]);

            return $locked->load(['supplier', 'warehouse', 'items.unitOfMeasure']);
        });
    }
}
