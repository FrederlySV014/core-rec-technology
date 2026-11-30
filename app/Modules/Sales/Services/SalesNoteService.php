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
use App\Modules\Sales\Enums\SalesNoteStatus;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesNote;
use App\Modules\Sales\Models\SalesNoteItem;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SalesNoteService
{
    public function __construct(
        protected InventoryStockService $inventoryService,
        protected SalesCalculationService $calculationService
    ) {}

    /**
     * Issue a non-tax Sales Note (NV-XXXXXX) and atomically deduct warehouse stock.
     *
     * @param  array<int, array{product_id: int, quantity: float, unit_price?: float|null, discount_percent?: float|null, discount_amount?: float|null}>  $itemsData
     *
     * @throws ValidationException
     */
    public function createNote(
        Warehouse $warehouse,
        array $itemsData,
        ?Customer $customer = null,
        ?PriceList $priceList = null,
        PaymentMethod $paymentMethod = PaymentMethod::Cash,
        ?User $actor = null,
        ?string $notes = null,
        DiscountType $discountType = DiscountType::None,
        float $discountValue = 0.0,
        ?string $defaultCurrency = null
    ): SalesNote {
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
            $defaultCurrency
        ) {
            $calculated = $this->calculationService->calculate(
                itemsData: $itemsData,
                priceList: $priceList,
                discountType: $discountType,
                discountValue: $discountValue
            );

            $nextId = (int) (SalesNote::query()->orderByDesc('id')->lockForUpdate()->value('id') ?? 0) + 1;
            $noteNumber = sprintf('NV-%06d', $nextId);

            /** @var SalesNote $note */
            $note = SalesNote::create([
                'note_number' => $noteNumber,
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
                'status' => SalesNoteStatus::Issued,
                'stock_deducted' => true,
                'notes' => $notes ? trim($notes) : null,
                'user_id' => $actor?->id,
            ]);

            foreach ($calculated['lines'] as $line) {
                /** @var Product $product */
                $product = $line['product'];
                $note->items()->create([
                    'product_id' => $product->id,
                    'unit_of_measure_id' => $product->unit_of_measure_id,
                    'product_sku' => $product->sku,
                    'product_name' => $product->name,
                    'tax_classification' => $line['tax_classification'],
                    'quantity' => $line['quantity'],
                    'unit_price' => $line['unit_price'],
                    'discount_percent' => $line['discount_percent'],
                    'discount_amount' => $line['discount_amount'],
                    'subtotal' => $line['subtotal'],
                    'tax_amount' => $line['tax_amount'],
                    'total_amount' => $line['total_amount'],
                ]);

                if ($product->item_type === null || $product->item_type->isPhysical()) {
                    $this->inventoryService->recordMovement(
                        product: $product,
                        warehouse: $warehouse,
                        type: StockMovementType::Sale,
                        quantity: $line['quantity'],
                        actor: $actor,
                        unitCost: $product->cost_price !== null ? (float) $product->cost_price : null,
                        notes: "Nota de Venta {$note->note_number}".($customer ? " - {$customer->name}" : ''),
                        referenceType: 'sales_note',
                        referenceId: $note->id
                    );
                }
            }

            return $note->load(['customer', 'warehouse', 'priceList', 'items.unitOfMeasure']);
        });
    }

    /**
     * Cancel an Issued Sales Note and atomically revert stock via ReturnIn.
     * Formalized notes cannot be cancelled directly (must use Credit Note / Void).
     *
     * @throws ValidationException
     */
    public function cancelNote(SalesNote $note, ?User $actor = null, ?string $reason = null): SalesNote
    {
        return DB::connection($note->getConnectionName())->transaction(function () use ($note, $actor, $reason) {
            /** @var SalesNote $locked */
            $locked = SalesNote::with(['items.product', 'warehouse'])
                ->where('id', $note->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status === SalesNoteStatus::Formalized) {
                throw ValidationException::withMessages([
                    'status' => "La nota de venta {$locked->note_number} ya fue formalizada con comprobante electrónico. Debe emitir una Nota de Crédito o Comunicación de Baja.",
                ]);
            }

            if ($locked->status === SalesNoteStatus::Cancelled) {
                throw ValidationException::withMessages([
                    'status' => 'La nota de venta ya se encuentra anulada.',
                ]);
            }

            if ($locked->stock_deducted) {
                foreach ($locked->items as $item) {
                    /** @var SalesNoteItem $item */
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
                        notes: trim("Reversión por anulación de {$locked->note_number}".($reason ? " — {$reason}" : '')),
                        referenceType: 'sales_note_cancellation',
                        referenceId: $locked->id
                    );
                }
            }

            $locked->update([
                'status' => SalesNoteStatus::Cancelled,
                'stock_deducted' => false,
                'cancelled_at' => now(),
                'cancelled_by' => $actor?->id,
                'cancellation_reason' => $reason ? trim($reason) : null,
            ]);

            return $locked->load(['customer', 'warehouse', 'items.unitOfMeasure']);
        });
    }
}
