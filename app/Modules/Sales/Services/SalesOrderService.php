<?php

namespace App\Modules\Sales\Services;

use App\Models\User;
use App\Modules\Catalog\Enums\TaxClassification;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Models\Product;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\InventoryStockService;
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\Sales\Enums\SalesOrderStatus;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesOrder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SalesOrderService
{
    public function __construct(
        protected InventoryStockService $inventoryService
    ) {}

    /**
     * Create and finalize a sales order with atomic stock deduction and Kardex logging.
     *
     * @param  array<int, array{product_id: int, quantity: float, unit_price?: float|null}>  $itemsData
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
        ?string $notes = null
    ): SalesOrder {
        if (empty($itemsData)) {
            throw ValidationException::withMessages([
                'items' => 'La venta debe contener al menos un producto.',
            ]);
        }

        return DB::connection($warehouse->getConnectionName())->transaction(function () use (
            $warehouse,
            $itemsData,
            $customer,
            $priceList,
            $paymentMethod,
            $actor,
            $notes
        ) {
            // Generate next sequential order number
            $nextId = (int) (SalesOrder::max('id') ?? 0) + 1;
            $orderNumber = 'V-'.str_pad((string) $nextId, 6, '0', STR_PAD_LEFT);

            // Pre-calculate line items
            $preparedLines = [];
            $orderSubtotal = 0.0;
            $orderTax = 0.0;
            $orderTotal = 0.0;

            foreach ($itemsData as $idx => $line) {
                $productId = (int) $line['product_id'];
                $quantity = (float) $line['quantity'];

                if ($quantity <= 0) {
                    throw ValidationException::withMessages([
                        "items.{$idx}.quantity" => 'La cantidad debe ser mayor a 0.',
                    ]);
                }

                /** @var Product $product */
                $product = Product::with('unitOfMeasure')->findOrFail($productId);

                $unitPrice = isset($line['unit_price'])
                    ? (float) $line['unit_price']
                    : ($product->getEffectivePrice($priceList?->id, $quantity) ?? 0.0);

                if ($unitPrice < 0) {
                    throw ValidationException::withMessages([
                        "items.{$idx}.unit_price" => 'El precio unitario no puede ser negativo.',
                    ]);
                }

                $taxClassification = $product->tax_classification ?? TaxClassification::Taxable18;
                $priceIncludesTax = (bool) $product->price_includes_tax;

                if ($taxClassification === TaxClassification::Taxable18) {
                    if ($priceIncludesTax) {
                        $lineTotal = round($unitPrice * $quantity, 4);
                        $lineSubtotal = round($lineTotal / 1.18, 4);
                        $lineTax = round($lineTotal - $lineSubtotal, 4);
                    } else {
                        $lineSubtotal = round($unitPrice * $quantity, 4);
                        $lineTax = round($lineSubtotal * 0.18, 4);
                        $lineTotal = round($lineSubtotal + $lineTax, 4);
                    }
                } else {
                    $lineSubtotal = round($unitPrice * $quantity, 4);
                    $lineTax = 0.0;
                    $lineTotal = $lineSubtotal;
                }

                $orderSubtotal += $lineSubtotal;
                $orderTax += $lineTax;
                $orderTotal += $lineTotal;

                $preparedLines[] = [
                    'product' => $product,
                    'quantity' => $quantity,
                    'unit_price' => $unitPrice,
                    'subtotal' => $lineSubtotal,
                    'tax_amount' => $lineTax,
                    'total_amount' => $lineTotal,
                ];
            }

            // Create Sales Order
            /** @var SalesOrder $order */
            $order = SalesOrder::create([
                'order_number' => $orderNumber,
                'customer_id' => $customer?->id,
                'warehouse_id' => $warehouse->id,
                'price_list_id' => $priceList?->id,
                'currency_code' => $priceList ? $priceList->currency_code : 'PEN',
                'subtotal' => round($orderSubtotal, 4),
                'tax_amount' => round($orderTax, 4),
                'total_amount' => round($orderTotal, 4),
                'payment_method' => $paymentMethod,
                'status' => SalesOrderStatus::Completed,
                'notes' => $notes ? trim($notes) : null,
                'user_id' => $actor?->id,
            ]);

            // Create Line Items and Record Stock Movement
            foreach ($preparedLines as $item) {
                /** @var Product $product */
                $product = $item['product'];
                $quantity = $item['quantity'];

                $order->items()->create([
                    'product_id' => $product->id,
                    'unit_of_measure_id' => $product->unit_of_measure_id,
                    'product_sku' => $product->sku,
                    'product_name' => $product->name,
                    'quantity' => $quantity,
                    'unit_price' => $item['unit_price'],
                    'subtotal' => $item['subtotal'],
                    'tax_amount' => $item['tax_amount'],
                    'total_amount' => $item['total_amount'],
                ]);

                // Record atomic Kardex deduction
                $this->inventoryService->recordMovement(
                    product: $product,
                    warehouse: $warehouse,
                    type: StockMovementType::Sale,
                    quantity: $quantity,
                    actor: $actor,
                    unitCost: $product->cost_price !== null ? (float) $product->cost_price : null,
                    notes: "Venta #{$order->order_number}".($customer ? " - {$customer->name}" : ''),
                    referenceType: 'sales_order',
                    referenceId: $order->id
                );
            }

            return $order->fresh(['customer', 'warehouse', 'priceList', 'items.product', 'items.unitOfMeasure']);
        });
    }
}
