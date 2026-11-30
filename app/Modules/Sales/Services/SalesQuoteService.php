<?php

namespace App\Modules\Sales\Services;

use App\Models\User;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Models\Product;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Sales\Enums\DiscountType;
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\Sales\Enums\SalesOrderStatus;
use App\Modules\Sales\Enums\SalesQuoteStatus;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Sales\Models\SalesQuote;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SalesQuoteService
{
    public function __construct(
        protected SalesCalculationService $calculationService,
        protected SalesOrderService $orderService
    ) {}

    /**
     * Create a sales quote without affecting inventory stock.
     *
     * @param  array<int, array{product_id: int, quantity: float, unit_price?: float|null, discount_percent?: float|null, discount_amount?: float|null}>  $itemsData
     *
     * @throws ValidationException
     */
    public function createQuote(
        Warehouse $warehouse,
        array $itemsData,
        ?Customer $customer = null,
        ?PriceList $priceList = null,
        ?string $validUntil = null,
        DiscountType $discountType = DiscountType::None,
        float $discountValue = 0.0,
        ?User $actor = null,
        ?string $notes = null,
        ?string $defaultCurrency = null
    ): SalesQuote {
        return DB::connection($warehouse->getConnectionName())->transaction(function () use (
            $warehouse,
            $itemsData,
            $customer,
            $priceList,
            $validUntil,
            $discountType,
            $discountValue,
            $actor,
            $notes,
            $defaultCurrency
        ) {
            $calculated = $this->calculationService->calculate(
                itemsData: $itemsData,
                priceList: $priceList,
                discountType: $discountType,
                discountValue: $discountValue
            );

            $nextId = (int) (SalesQuote::query()->orderByDesc('id')->lockForUpdate()->value('id') ?? 0) + 1;
            $quoteNumber = sprintf('COTV-%06d', $nextId);

            /** @var SalesQuote $quote */
            $quote = SalesQuote::create([
                'quote_number' => $quoteNumber,
                'customer_id' => $customer?->id,
                'warehouse_id' => $warehouse->id,
                'price_list_id' => $priceList?->id,
                'currency_code' => $priceList !== null ? $priceList->currency_code : ($defaultCurrency ?? 'PEN'),
                'valid_until' => $validUntil,
                'discount_type' => $calculated['discount_type'],
                'discount_value' => $calculated['discount_value'],
                'discount_amount' => $calculated['discount_amount'],
                'subtotal' => $calculated['subtotal'],
                'tax_amount' => $calculated['tax_amount'],
                'total_amount' => $calculated['total_amount'],
                'status' => SalesQuoteStatus::Sent,
                'notes' => $notes ? trim($notes) : null,
                'user_id' => $actor?->id,
            ]);

            foreach ($calculated['lines'] as $line) {
                /** @var Product $product */
                $product = $line['product'];
                $quote->items()->create([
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
            }

            return $quote->load(['customer', 'warehouse', 'priceList', 'items.unitOfMeasure']);
        });
    }

    /**
     * Convert a sales quote into a SalesOrder (Draft order or Completed sale).
     *
     * @throws ValidationException
     */
    public function convertToOrder(
        SalesQuote $quote,
        SalesOrderStatus $targetStatus = SalesOrderStatus::Draft,
        PaymentMethod $paymentMethod = PaymentMethod::Cash,
        ?User $actor = null
    ): SalesOrder {
        $expiredQuoteNumber = null;

        /** @var SalesOrder|null $order */
        $order = DB::connection($quote->getConnectionName())->transaction(function () use ($quote, $targetStatus, $paymentMethod, $actor, &$expiredQuoteNumber): ?SalesOrder {
            /** @var SalesQuote $lockedQuote */
            $lockedQuote = SalesQuote::with(['customer', 'warehouse', 'priceList', 'items.product'])
                ->where('id', $quote->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (in_array($lockedQuote->status, [SalesQuoteStatus::Converted, SalesQuoteStatus::Rejected, SalesQuoteStatus::Expired], true)) {
                throw ValidationException::withMessages([
                    'status' => "La cotización {$lockedQuote->quote_number} no puede convertirse en su estado actual ({$lockedQuote->status->label()}).",
                ]);
            }

            if ($lockedQuote->valid_until !== null && $lockedQuote->valid_until->lt(now()->startOfDay())) {
                $lockedQuote->update([
                    'status' => SalesQuoteStatus::Expired,
                ]);
                $expiredQuoteNumber = $lockedQuote->quote_number;

                return null;
            }

            if (! $lockedQuote->warehouse->is_active) {
                throw ValidationException::withMessages([
                    'warehouse_id' => 'La sede o almacén asociado a esta cotización se encuentra inactivo.',
                ]);
            }

            if ($lockedQuote->customer !== null && ! $lockedQuote->customer->is_active) {
                throw ValidationException::withMessages([
                    'customer_id' => 'El cliente asociado a esta cotización se encuentra inactivo.',
                ]);
            }

            foreach ($lockedQuote->items as $item) {
                if (! $item->product->is_active) {
                    throw ValidationException::withMessages([
                        'items' => "El producto {$item->product->name} ({$item->product->sku}) se encuentra inactivo y no puede convertirse.",
                    ]);
                }
            }

            $itemsData = array_values($lockedQuote->items->map(fn ($item): array => [
                'product_id' => $item->product_id,
                'quantity' => (float) $item->quantity,
                'unit_price' => (float) $item->unit_price,
                'discount_percent' => (float) $item->discount_percent,
                'discount_amount' => (float) $item->discount_amount,
            ])->all());

            $order = $this->orderService->createOrder(
                warehouse: $lockedQuote->warehouse,
                itemsData: $itemsData,
                customer: $lockedQuote->customer,
                priceList: $lockedQuote->priceList,
                paymentMethod: $paymentMethod,
                actor: $actor,
                notes: $lockedQuote->notes,
                discountType: $lockedQuote->discount_type,
                discountValue: (float) $lockedQuote->discount_value,
                initialStatus: $targetStatus,
                sourceQuote: $lockedQuote,
                defaultCurrency: $lockedQuote->currency_code
            );

            $lockedQuote->update([
                'status' => SalesQuoteStatus::Converted,
            ]);

            return $order;
        });

        if (! $order instanceof SalesOrder) {
            throw ValidationException::withMessages([
                'status' => "La cotización {$expiredQuoteNumber} está vencida y no puede convertirse en venta.",
            ]);
        }

        return $order;
    }

    /**
     * Reject an active sales quote so it can no longer be converted.
     *
     * @throws ValidationException
     */
    public function rejectQuote(SalesQuote $quote, ?User $actor = null): SalesQuote
    {
        return DB::connection($quote->getConnectionName())->transaction(function () use ($quote) {
            /** @var SalesQuote $lockedQuote */
            $lockedQuote = SalesQuote::with(['customer', 'warehouse', 'priceList', 'items.unitOfMeasure'])
                ->where('id', $quote->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($lockedQuote->status === SalesQuoteStatus::Converted) {
                throw ValidationException::withMessages([
                    'status' => "La cotización {$lockedQuote->quote_number} ya fue convertida en venta y no puede rechazarse.",
                ]);
            }

            if ($lockedQuote->status === SalesQuoteStatus::Rejected) {
                throw ValidationException::withMessages([
                    'status' => "La cotización {$lockedQuote->quote_number} ya se encuentra rechazada.",
                ]);
            }

            $lockedQuote->update([
                'status' => SalesQuoteStatus::Rejected,
            ]);

            return $lockedQuote->load(['customer', 'warehouse', 'priceList', 'items.unitOfMeasure']);
        });
    }
}
