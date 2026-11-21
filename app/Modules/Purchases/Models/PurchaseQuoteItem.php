<?php

namespace App\Modules\Purchases\Models;

use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\UnitOfMeasure;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $purchase_quote_id
 * @property int $product_id
 * @property int $unit_of_measure_id
 * @property string $product_sku
 * @property string $product_name
 * @property string $quantity
 * @property string $unit_cost
 * @property string $subtotal
 * @property string $tax_amount
 * @property string $total_amount
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read PurchaseQuote $purchaseQuote
 * @property-read Product $product
 * @property-read UnitOfMeasure $unitOfMeasure
 */
class PurchaseQuoteItem extends TenantModel
{
    /**
     * @var string
     */
    protected $table = 'purchase_quote_items';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'purchase_quote_id',
        'product_id',
        'unit_of_measure_id',
        'product_sku',
        'product_name',
        'quantity',
        'unit_cost',
        'subtotal',
        'tax_amount',
        'total_amount',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'purchase_quote_id' => 'integer',
            'product_id' => 'integer',
            'unit_of_measure_id' => 'integer',
            'quantity' => 'decimal:4',
            'unit_cost' => 'decimal:4',
            'subtotal' => 'decimal:4',
            'tax_amount' => 'decimal:4',
            'total_amount' => 'decimal:4',
        ];
    }

    /**
     * @return BelongsTo<PurchaseQuote, $this>
     */
    public function purchaseQuote(): BelongsTo
    {
        return $this->belongsTo(PurchaseQuote::class, 'purchase_quote_id');
    }

    /**
     * @return BelongsTo<Product, $this>
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id');
    }

    /**
     * @return BelongsTo<UnitOfMeasure, $this>
     */
    public function unitOfMeasure(): BelongsTo
    {
        return $this->belongsTo(UnitOfMeasure::class, 'unit_of_measure_id');
    }
}
