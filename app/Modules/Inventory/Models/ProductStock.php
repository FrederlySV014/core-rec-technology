<?php

namespace App\Modules\Inventory\Models;

use App\Modules\Catalog\Models\Product;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $product_id
 * @property int $warehouse_id
 * @property string $current_quantity
 * @property string $min_quantity
 * @property string|null $max_quantity
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Product $product
 * @property-read Warehouse $warehouse
 */
class ProductStock extends TenantModel
{
    /**
     * The table associated with the model.
     *
     * @var string
     */
    protected $table = 'product_stocks';

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'product_id',
        'warehouse_id',
        'current_quantity',
        'min_quantity',
        'max_quantity',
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
            'warehouse_id' => 'integer',
            'current_quantity' => 'decimal:4',
            'min_quantity' => 'decimal:4',
            'max_quantity' => 'decimal:4',
        ];
    }

    /**
     * Product this stock record belongs to.
     *
     * @return BelongsTo<Product, $this>
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id');
    }

    /**
     * Warehouse where this stock is stored.
     *
     * @return BelongsTo<Warehouse, $this>
     */
    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class, 'warehouse_id');
    }

    /**
     * Determine if stock is critically low based on minimum threshold.
     */
    public function isLowStock(): bool
    {
        $min = (float) $this->min_quantity;
        $current = (float) $this->current_quantity;

        return $min > 0 && $current <= $min;
    }

    /**
     * Determine if stock is completely depleted.
     */
    public function isOutOfStock(): bool
    {
        return (float) $this->current_quantity <= 0;
    }

    /**
     * Determine if stock exceeds the configured maximum threshold.
     */
    public function isOverStock(): bool
    {
        if ($this->max_quantity === null) {
            return false;
        }

        $max = (float) $this->max_quantity;
        $current = (float) $this->current_quantity;

        return $max > 0 && $current > $max;
    }

    /**
     * Get the current alert severity level if any threshold is breached.
     */
    public function alertLevel(): ?string
    {
        if ($this->isOutOfStock()) {
            return 'out_of_stock';
        }

        if ($this->isLowStock()) {
            return 'low_stock';
        }

        if ($this->isOverStock()) {
            return 'over_stock';
        }

        return null;
    }
}
