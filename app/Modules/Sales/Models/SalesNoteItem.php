<?php

namespace App\Modules\Sales\Models;

use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\UnitOfMeasure;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $sales_note_id
 * @property int $product_id
 * @property int $unit_of_measure_id
 * @property string $product_sku
 * @property string $product_name
 * @property string $tax_classification
 * @property string $quantity
 * @property string $unit_price
 * @property string $discount_percent
 * @property string $discount_amount
 * @property string $subtotal
 * @property string $tax_amount
 * @property string $total_amount
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read SalesNote $salesNote
 * @property-read Product $product
 * @property-read UnitOfMeasure $unitOfMeasure
 */
class SalesNoteItem extends TenantModel
{
    /**
     * @var string
     */
    protected $table = 'sales_note_items';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'sales_note_id',
        'product_id',
        'unit_of_measure_id',
        'product_sku',
        'product_name',
        'tax_classification',
        'quantity',
        'unit_price',
        'discount_percent',
        'discount_amount',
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
            'sales_note_id' => 'integer',
            'product_id' => 'integer',
            'unit_of_measure_id' => 'integer',
            'quantity' => 'decimal:4',
            'unit_price' => 'decimal:4',
            'discount_percent' => 'decimal:4',
            'discount_amount' => 'decimal:4',
            'subtotal' => 'decimal:4',
            'tax_amount' => 'decimal:4',
            'total_amount' => 'decimal:4',
        ];
    }

    /**
     * @return BelongsTo<SalesNote, $this>
     */
    public function salesNote(): BelongsTo
    {
        return $this->belongsTo(SalesNote::class, 'sales_note_id');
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
