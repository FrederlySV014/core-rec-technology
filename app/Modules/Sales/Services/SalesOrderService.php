<?php

namespace App\Modules\Sales\Services;

use App\Models\User;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Models\Product;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\InventoryStockService;
use App\Modules\Sales\Enums\DiscountType;
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\Sales\Enums\SalesOrderStatus;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Sales\Models\SalesOrderItem;
use App\Modules\Sales\Models\SalesQuote;
use App\Modules\SunatBilling\Enums\ElectronicDocumentStatus;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SalesOrderService
{
    public function __construct(
        protected InventoryStockService $inventoryService,
        protected SalesCalculationService $calculationService
    ) {}

    /**
     * Create a sales order (POS direct sale in Completed status, or Draft order without stock deduction).
     *
     * @param  array<int, array{product_id: int, quantity: float, unit_price?: float|null, discount_percent?: float|null, discount_amount?: float|null}>  $itemsData
     *
     * @throws ValidationException
     */
    public function createOrder(
        Warehouse $warehouse,
        array $itemsData,
        ?Customer $customer = null,
        ?PriceList $priceList = null,
        PaymentMethod $paymentMethod = PaymentMethod::Cash,
        ?User $actor = null,
        ?string $notes = null,
        DiscountType $discountType = DiscountType::None,
        float $discountValue = 0.0,
        SalesOrderStatus $initialStatus = SalesOrderStatus::Completed,
        ?SalesQuote $sourceQuote = null,
        ?string $defaultCurrency = null
    ): SalesOrder {
        if (! in_array($initialStatus, [SalesOrderStatus::Draft, SalesOrderStatus::Confirmed, SalesOrderStatus::Completed], true)) {
            throw ValidationException::withMessages([
                'status' => 'Estado inicial inválido para crear un pedido o venta.',
            ]);
        }

        return DB::connection($warehouse->getConnectionName())->transaction(function () use (
            $warehouse,
            $itemsData,
            $customer,
            $priceList,
            $paymentMethod,
            $actor,
            $notes,
            $discountType,
            $discountValue,
            $initialStatus,
            $sourceQuote,
            $defaultCurrency
        ) {
            $calculated = $this->calculationService->calculate(
                itemsData: $itemsData,
                priceList: $priceList,
                discountType: $discountType,
                discountValue: $discountValue
            );

            $nextId = (int) (SalesOrder::query()->orderByDesc('id')->lockForUpdate()->value('id') ?? 0) + 1;
            $orderNumber = 'V-'.str_pad((string) $nextId, 6, '0', STR_PAD_LEFT);

            $shouldDeductStock = in_array($initialStatus, [SalesOrderStatus::Confirmed, SalesOrderStatus::Completed], true);

            /** @var SalesOrder $order */
            $order = SalesOrder::create([
                'order_number' => $orderNumber,
                'sales_quote_id' => $sourceQuote?->id,
                'customer_id' => $customer?->id,
                'warehouse_id' => $warehouse->id,
                'price_list_id' => $priceList?->id,
                'currency_code' => $priceList !== null ? $priceList->currency_code : ($defaultCurrency ?? 'PEN'),
                'discount_type' => $calculated['discount_type'],
                'discount_value' => $calculated['discount_value'],
                'discount_amount' => $calculated['discount_amount'],
                'subtotal' => $calculated['subtotal'],
                'tax_amount' => $calculated['tax_amount'],
                'total_amount' => $calculated['total_amount'],
                'payment_method' => $paymentMethod,
                'status' => $initialStatus,
                'stock_deducted' => $shouldDeductStock,
                'confirmed_at' => $shouldDeductStock ? now() : null,
                'notes' => $notes ? trim($notes) : null,
                'user_id' => $actor?->id,
            ]);

            foreach ($calculated['lines'] as $item) {
                /** @var Product $product */
                $product = $item['product'];

                $order->items()->create([
                    'product_id' => $product->id,
                    'unit_of_measure_id' => $product->unit_of_measure_id,
                    'product_sku' => $product->sku,
                    'product_name' => $product->name,
                    'tax_classification' => $item['tax_classification'],
                    'quantity' => $item['quantity'],
                    'unit_price' => $item['unit_price'],
                    'discount_percent' => $item['discount_percent'],
                    'discount_amount' => $item['discount_amount'],
                    'subtotal' => $item['subtotal'],
                    'tax_amount' => $item['tax_amount'],
                    'total_amount' => $item['total_amount'],
                ]);
            }

            if ($shouldDeductStock) {
                $this->deductOrderStock($order->load(['items.product', 'warehouse', 'customer']), $actor);
            }

            /** @var SalesOrder $fresh */
            $fresh = $order->fresh(['customer', 'warehouse', 'priceList', 'items.product', 'items.unitOfMeasure']);

            return $fresh;
        });
    }

    /**
     * Confirm a Draft order, atomically validating and deducting stock.
     *
     * @throws ValidationException
     */
    public function confirmOrder(SalesOrder $order, ?User $actor = null): SalesOrder
    {
        return DB::connection($order->getConnectionName())->transaction(function () use ($order, $actor) {
            /** @var SalesOrder $locked */
            $locked = SalesOrder::with(['items.product', 'warehouse', 'customer'])
                ->where('id', $order->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status !== SalesOrderStatus::Draft) {
                throw ValidationException::withMessages([
                    'status' => 'Solo se pueden confirmar pedidos en estado Borrador.',
                ]);
            }

            if (! $locked->stock_deducted) {
                $this->deductOrderStock($locked, $actor);
            }

            $locked->update([
                'status' => SalesOrderStatus::Confirmed,
                'stock_deducted' => true,
                'confirmed_at' => now(),
            ]);

            return $locked->load(['customer', 'warehouse', 'priceList', 'items.unitOfMeasure']);
        });
    }

    /**
     * Complete a Draft or Confirmed order, deducting stock ONLY if not already deducted.
     *
     * @throws ValidationException
     */
    public function completeOrder(SalesOrder $order, ?User $actor = null): SalesOrder
    {
        return DB::connection($order->getConnectionName())->transaction(function () use ($order, $actor) {
            /** @var SalesOrder $locked */
            $locked = SalesOrder::with(['items.product', 'warehouse', 'customer'])
                ->where('id', $order->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! in_array($locked->status, [SalesOrderStatus::Draft, SalesOrderStatus::Confirmed], true)) {
                throw ValidationException::withMessages([
                    'status' => 'Solo se pueden completar pedidos en estado Borrador o Confirmado.',
                ]);
            }

            if (! $locked->stock_deducted) {
                $this->deductOrderStock($locked, $actor);
            }

            $locked->update([
                'status' => SalesOrderStatus::Completed,
                'stock_deducted' => true,
                'confirmed_at' => $locked->confirmed_at ?? now(),
            ]);

            return $locked->load(['customer', 'warehouse', 'priceList', 'items.unitOfMeasure']);
        });
    }

    /**
     * Cancel an order/sale; if stock was previously deducted, atomically revert stock via ReturnIn.
     *
     * @throws ValidationException
     */
    public function cancelOrder(SalesOrder $order, ?User $actor = null, ?string $reason = null): SalesOrder
    {
        return DB::connection($order->getConnectionName())->transaction(function () use ($order, $actor, $reason) {
            /** @var SalesOrder $locked */
            $locked = SalesOrder::with(['items.product', 'warehouse', 'customer'])
                ->where('id', $order->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status === SalesOrderStatus::Cancelled) {
                throw ValidationException::withMessages([
                    'status' => 'La venta o pedido ya se encuentra anulado.',
                ]);
            }

            $hasActiveDocument = ElectronicDocument::query()
                ->where('sales_order_id', $locked->id)
                ->whereNotIn('status', [
                    ElectronicDocumentStatus::Rejected->value,
                    ElectronicDocumentStatus::Voided->value,
                ])
                ->lockForUpdate()
                ->exists();

            if ($hasActiveDocument) {
                throw ValidationException::withMessages([
                    'status' => 'No se puede anular una venta con comprobante electrónico vigente. Emita primero una nota de crédito o comunicación de baja en Facturación.',
                ]);
            }

            if ($locked->stock_deducted) {
                foreach ($locked->items as $item) {
                    /** @var SalesOrderItem $item */
                    if ($item->product->item_type !== null && ! $item->product->item_type->isPhysical()) {
                        continue;
                    }

                    $this->inventoryService->recordMovement(
                        product: $item->product,
                        warehouse: $locked->warehouse,
                        type: StockMovementType::ReturnIn,
                        quantity: (float) $item->quantity,
                        actor: $actor,
                        unitCost: $item->product->cost_price !== null ? (float) $item->product->cost_price : null,
                        notes: trim("Reversión por anulación de {$locked->order_number}".($reason ? " — {$reason}" : '')),
                        referenceType: 'sales_order_cancellation',
                        referenceId: $locked->id
                    );
                }
            }

            $locked->update([
                'status' => SalesOrderStatus::Cancelled,
                'stock_deducted' => false,
                'cancelled_at' => now(),
                'cancelled_by' => $actor?->id,
                'cancellation_reason' => $reason ? trim($reason) : null,
            ]);

            return $locked->load(['customer', 'warehouse', 'priceList', 'items.unitOfMeasure']);
        });
    }

    /**
     * Record atomic Kardex deduction for all physical items in a sales order.
     */
    protected function deductOrderStock(SalesOrder $order, ?User $actor): void
    {
        foreach ($order->items as $item) {
            /** @var SalesOrderItem $item */
            if ($item->product->item_type !== null && ! $item->product->item_type->isPhysical()) {
                continue;
            }

            $this->inventoryService->recordMovement(
                product: $item->product,
                warehouse: $order->warehouse,
                type: StockMovementType::Sale,
                quantity: (float) $item->quantity,
                actor: $actor,
                unitCost: $item->product->cost_price !== null ? (float) $item->product->cost_price : null,
                notes: "Venta #{$order->order_number}".($order->customer ? " - {$order->customer->name}" : ''),
                referenceType: 'sales_order',
                referenceId: $order->id
            );
        }
    }
}
