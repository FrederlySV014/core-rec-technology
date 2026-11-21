<?php

namespace App\Modules\Catalog\Models;

use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $product_id
 * @property int $unit_of_measure_id
 * @property string $name
 * @property string|null $barcode
 * @property string $conversion_factor
 * @property string|null $unit_price
 * @property bool $is_active
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Product $product
 * @property-read UnitOfMeasure $unitOfMeasure
 */
class ProductPresentation extends TenantModel
{
    /**
     * The table associated with the model.
     *
     * @var string
     */
    protected $table = 'product_presentations';

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'product_id',
        'unit_of_measure_id',
        'name',
        'barcode',
        'conversion_factor',
        'unit_price',
        'is_active',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'product_id' => 'integer',
            'unit_of_measure_id' => 'integer',
            'conversion_factor' => 'decimal:4',
            'unit_price' => 'decimal:4',
            'is_active' => 'boolean',
        ];
    }

    /**
     * Relationship to the owning product.
     *
     * @return BelongsTo<Product, $this>
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id');
    }

    /**
     * Relationship to the unit of measure of this presentation.
     *
     * @return BelongsTo<UnitOfMeasure, $this>
     */
    public function unitOfMeasure(): BelongsTo
    {
        return $this->belongsTo(UnitOfMeasure::class, 'unit_of_measure_id');
    }

    /**
     * Scope a query to only include active presentations.
     *
     * @param  Builder<$this>  $query
     * @return Builder<$this>
     */
    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }

    /**
     * Calculate effective presentation price.
     */
    public function getEffectivePrice(?float $baseUnitPrice = null): ?float
    {
        if ($this->unit_price !== null) {
            return (float) $this->unit_price;
        }

        if ($baseUnitPrice !== null) {
            return round($baseUnitPrice * (float) $this->conversion_factor, 4);
        }

        return null;
    }
}
