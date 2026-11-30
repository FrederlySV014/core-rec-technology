<?php

namespace App\Modules\Purchases\Services;

use App\Models\User;
use App\Modules\Catalog\Enums\TaxClassification;
use App\Modules\Catalog\Models\Product;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchases\Enums\PurchaseQuoteStatus;
use App\Modules\Purchases\Models\PurchaseOrder;
use App\Modules\Purchases\Models\PurchaseQuote;
use App\Modules\Purchases\Models\Supplier;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PurchaseQuoteService
{
    public function __construct(
        protected PurchaseOrderService $orderService
    ) {}

    /**
     * Create a purchase quote without affecting inventory stock.
     *
     * @param  list<array{product_id: int, quantity: float, unit_cost: float}>  $itemsData
     *
     * @throws ValidationException
     */
    public function createQuote(
        Supplier $supplier,
        Warehouse $warehouse,
        array $itemsData,
        string $currencyCode = 'PEN',
        ?string $validUntil = null,
        ?User $actor = null,
        ?string $notes = null
    ): PurchaseQuote {
        if (empty($itemsData)) {
            throw ValidationException::withMessages([
                'items' => 'La cotización de compra debe incluir al menos un producto.',
            ]);
        }

        return DB::connection($warehouse->getConnectionName())->transaction(function () use (
            $supplier,
            $warehouse,
            $itemsData,
            $currencyCode,
            $validUntil,
            $actor,
            $notes
        ) {
            $nextId = (int) (PurchaseQuote::query()->orderByDesc('id')->lockForUpdate()->value('id') ?? 0) + 1;
            $quoteNumber = sprintf('COTC-%06d', $nextId);

            $prepared = [];
            $subtotal = 0.0;
            $taxAmount = 0.0;
            $totalAmount = 0.0;

            foreach ($itemsData as $idx => $line) {
                $qty = (float) $line['quantity'];
                $unitCost = (float) $line['unit_cost'];

                if ($qty <= 0) {
                    throw ValidationException::withMessages([
                        "items.{$idx}.quantity" => 'La cantidad debe ser mayor a cero.',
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

            /** @var PurchaseQuote $quote */
            $quote = PurchaseQuote::create([
                'quote_number' => $quoteNumber,
                'supplier_id' => $supplier->id,
                'warehouse_id' => $warehouse->id,
                'currency_code' => $currencyCode,
                'valid_until' => $validUntil,
                'subtotal' => round($subtotal, 4),
                'tax_amount' => round($taxAmount, 4),
                'total_amount' => round($totalAmount, 4),
                'status' => PurchaseQuoteStatus::Sent,
                'notes' => $notes ? trim($notes) : null,
                'user_id' => $actor?->id,
            ]);

            foreach ($prepared as $line) {
                /** @var Product $product */
                $product = $line['product'];
                $quote->items()->create([
                    'product_id' => $product->id,
                    'unit_of_measure_id' => $product->unit_of_measure_id,
                    'product_sku' => $product->sku,
                    'product_name' => $product->name,
                    'quantity' => $line['quantity'],
                    'unit_cost' => $line['unit_cost'],
                    'subtotal' => $line['subtotal'],
                    'tax_amount' => $line['tax_amount'],
                    'total_amount' => $line['total_amount'],
                ]);
            }

            return $quote->load(['supplier', 'warehouse', 'items.unitOfMeasure']);
        });
    }

    /**
     * Convert a purchase quote into a draft PurchaseOrder (still without affecting stock).
     *
     * @throws ValidationException
     */
    public function convertToOrder(PurchaseQuote $quote, ?User $actor = null, ?string $expectedDate = null): PurchaseOrder
    {
        return DB::connection($quote->getConnectionName())->transaction(function () use ($quote, $actor, $expectedDate) {
            /** @var PurchaseQuote $lockedQuote */
            $lockedQuote = PurchaseQuote::with(['supplier', 'warehouse', 'items'])
                ->where('id', $quote->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (in_array($lockedQuote->status, [PurchaseQuoteStatus::Converted, PurchaseQuoteStatus::Rejected, PurchaseQuoteStatus::Expired], true)) {
                throw ValidationException::withMessages([
                    'status' => "La cotización {$lockedQuote->quote_number} no puede convertirse en su estado actual ({$lockedQuote->status->label()}).",
                ]);
            }

            if ($lockedQuote->valid_until !== null && $lockedQuote->valid_until->lt(now()->startOfDay())) {
                throw ValidationException::withMessages([
                    'status' => "La cotización {$lockedQuote->quote_number} se encuentra vencida (válida hasta {$lockedQuote->valid_until->toDateString()}).",
                ]);
            }

            if (! $lockedQuote->supplier->is_active) {
                throw ValidationException::withMessages([
                    'supplier_id' => 'El proveedor de esta cotización se encuentra inactivo.',
                ]);
            }

            if (! $lockedQuote->warehouse->is_active) {
                throw ValidationException::withMessages([
                    'warehouse_id' => 'El almacén destino de esta cotización se encuentra inactivo.',
                ]);
            }

            $itemsData = array_values($lockedQuote->items->map(fn ($item): array => [
                'product_id' => $item->product_id,
                'quantity' => (float) $item->quantity,
                'unit_cost' => (float) $item->unit_cost,
            ])->all());

            $order = $this->orderService->createOrder(
                supplier: $lockedQuote->supplier,
                warehouse: $lockedQuote->warehouse,
                itemsData: $itemsData,
                currencyCode: $lockedQuote->currency_code,
                expectedDate: $expectedDate,
                actor: $actor,
                notes: $lockedQuote->notes,
                sourceQuote: $lockedQuote
            );

            $lockedQuote->update([
                'status' => PurchaseQuoteStatus::Converted,
            ]);

            return $order;
        });
    }

    /**
     * Reject an active purchase quote.
     *
     * @throws ValidationException
     */
    public function rejectQuote(PurchaseQuote $quote): PurchaseQuote
    {
        return DB::connection($quote->getConnectionName())->transaction(function () use ($quote) {
            /** @var PurchaseQuote $lockedQuote */
            $lockedQuote = PurchaseQuote::where('id', $quote->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! in_array($lockedQuote->status, [PurchaseQuoteStatus::Draft, PurchaseQuoteStatus::Sent, PurchaseQuoteStatus::Accepted], true)) {
                throw ValidationException::withMessages([
                    'status' => "La cotización {$lockedQuote->quote_number} no puede rechazarse en su estado actual ({$lockedQuote->status->label()}).",
                ]);
            }

            $lockedQuote->update([
                'status' => PurchaseQuoteStatus::Rejected,
            ]);

            return $lockedQuote->load(['supplier', 'warehouse', 'items.unitOfMeasure']);
        });
    }
}
