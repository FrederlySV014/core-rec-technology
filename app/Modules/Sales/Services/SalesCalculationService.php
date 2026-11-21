<?php

namespace App\Modules\Sales\Services;

use App\Modules\Catalog\Enums\TaxClassification;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Models\Product;
use App\Modules\Sales\Enums\DiscountType;
use Illuminate\Validation\ValidationException;

class SalesCalculationService
{
    /**
     * Calculate line items, line discounts, prorated global discounts, and SUNAT tax breakdown.
     *
     * @param  array<int, array{product_id: int, quantity: float, unit_price?: float|null, discount_percent?: float|null, discount_amount?: float|null}>  $itemsData
     * @return array{
     *     lines: list<array{
     *         product: Product,
     *         tax_classification: string,
     *         quantity: float,
     *         unit_price: float,
     *         discount_percent: float,
     *         discount_amount: float,
     *         subtotal: float,
     *         tax_amount: float,
     *         total_amount: float
     *     }>,
     *     discount_type: DiscountType,
     *     discount_value: float,
     *     discount_amount: float,
     *     subtotal: float,
     *     tax_amount: float,
     *     total_amount: float
     * }
     *
     * @throws ValidationException
     */
    public function calculate(
        array $itemsData,
        ?PriceList $priceList = null,
        DiscountType $discountType = DiscountType::None,
        float $discountValue = 0.0
    ): array {
        if (empty($itemsData)) {
            throw ValidationException::withMessages([
                'items' => 'El documento debe contener al menos un producto.',
            ]);
        }

        if ($discountValue < 0) {
            throw ValidationException::withMessages([
                'discount_value' => 'El descuento global no puede ser negativo.',
            ]);
        }

        if ($discountType === DiscountType::Percentage && $discountValue > 100) {
            throw ValidationException::withMessages([
                'discount_value' => 'El porcentaje de descuento global no puede superar el 100%.',
            ]);
        }

        $preGlobalLines = [];
        $sumNetLineTotal = 0.0;

        foreach (array_values($itemsData) as $idx => $line) {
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

            $grossLine = round($unitPrice * $quantity, 4);
            $lineDiscPct = isset($line['discount_percent']) ? (float) $line['discount_percent'] : 0.0;
            $lineDiscAmt = isset($line['discount_amount']) ? (float) $line['discount_amount'] : 0.0;

            if ($lineDiscPct < 0 || $lineDiscPct > 100) {
                throw ValidationException::withMessages([
                    "items.{$idx}.discount_percent" => 'El descuento porcentual debe estar entre 0 y 100.',
                ]);
            }

            if ($lineDiscAmt < 0) {
                throw ValidationException::withMessages([
                    "items.{$idx}.discount_amount" => 'El descuento de línea no puede ser negativo.',
                ]);
            }

            if ($lineDiscPct > 0) {
                $lineDiscAmt = round($grossLine * ($lineDiscPct / 100.0), 4);
            } elseif ($lineDiscAmt > $grossLine) {
                throw ValidationException::withMessages([
                    "items.{$idx}.discount_amount" => 'El descuento de línea no puede superar el importe del ítem.',
                ]);
            }

            $netLineBase = max(0.0, round($grossLine - $lineDiscAmt, 4));
            $sumNetLineTotal += $netLineBase;

            $preGlobalLines[] = [
                'product' => $product,
                'quantity' => $quantity,
                'unit_price' => $unitPrice,
                'discount_percent' => round($lineDiscPct, 4),
                'line_discount_amount' => $lineDiscAmt,
                'net_line_base' => $netLineBase,
            ];
        }

        // Compute global discount amount
        $globalDiscountAmount = 0.0;
        if ($discountType === DiscountType::Percentage && $discountValue > 0) {
            $globalDiscountAmount = round($sumNetLineTotal * ($discountValue / 100.0), 4);
        } elseif ($discountType === DiscountType::Fixed && $discountValue > 0) {
            if ($discountValue > ($sumNetLineTotal + 0.0001)) {
                throw ValidationException::withMessages([
                    'discount_value' => 'El descuento global fijo no puede superar el importe total de los productos.',
                ]);
            }
            $globalDiscountAmount = round($discountValue, 4);
        }

        $finalLines = [];
        $docSubtotal = 0.0;
        $docTax = 0.0;
        $docTotal = 0.0;
        $totalDiscountAll = 0.0;

        foreach ($preGlobalLines as $entry) {
            /** @var Product $product */
            $product = $entry['product'];
            $netLineBase = $entry['net_line_base'];

            // Prorate global discount proportionally across lines
            $proratedGlobal = $sumNetLineTotal > 0 && $globalDiscountAmount > 0
                ? round($globalDiscountAmount * ($netLineBase / $sumNetLineTotal), 4)
                : 0.0;

            $effectiveAmount = max(0.0, round($netLineBase - $proratedGlobal, 4));
            $lineTotalDiscount = round($entry['line_discount_amount'] + $proratedGlobal, 4);
            $totalDiscountAll += $lineTotalDiscount;

            $taxClassification = $product->tax_classification ?? TaxClassification::Taxable18;
            $priceIncludesTax = (bool) $product->price_includes_tax;

            if ($taxClassification === TaxClassification::Taxable18) {
                if ($priceIncludesTax) {
                    $lineTotal = $effectiveAmount;
                    $lineSubtotal = round($lineTotal / 1.18, 4);
                    $lineTax = round($lineTotal - $lineSubtotal, 4);
                } else {
                    $lineSubtotal = $effectiveAmount;
                    $lineTax = round($lineSubtotal * 0.18, 4);
                    $lineTotal = round($lineSubtotal + $lineTax, 4);
                }
            } else {
                $lineSubtotal = $effectiveAmount;
                $lineTax = 0.0;
                $lineTotal = $lineSubtotal;
            }

            $docSubtotal += $lineSubtotal;
            $docTax += $lineTax;
            $docTotal += $lineTotal;

            $finalLines[] = [
                'product' => $product,
                'tax_classification' => $taxClassification->value,
                'quantity' => $entry['quantity'],
                'unit_price' => $entry['unit_price'],
                'discount_percent' => $entry['discount_percent'],
                'discount_amount' => $entry['line_discount_amount'],
                'subtotal' => $lineSubtotal,
                'tax_amount' => $lineTax,
                'total_amount' => $lineTotal,
            ];
        }

        return [
            'lines' => $finalLines,
            'discount_type' => $discountType,
            'discount_value' => round($discountValue, 4),
            'discount_amount' => round($totalDiscountAll, 4),
            'subtotal' => round($docSubtotal, 4),
            'tax_amount' => round($docTax, 4),
            'total_amount' => round($docTotal, 4),
        ];
    }
}
