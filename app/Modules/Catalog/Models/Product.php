<?php

namespace App\Modules\Catalog\Models;

use App\Modules\Catalog\Enums\ItemType;
use App\Modules\Catalog\Enums\TaxClassification;
use App\Modules\Inventory\Models\ProductStock;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $sku
 * @property string $name
 * @property ItemType|null $item_type
 * @property TaxClassification|null $tax_classification
 * @property bool $price_includes_tax
 * @property string|null $cost_price
 * @property string|null $description
 * @property array<string, mixed>|null $attributes
 * @property string|null $barcode
 * @property int|null $category_id
 * @property int|null $brand_id
 * @property int $unit_of_measure_id
 * @property bool $is_active
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Category|null $category
 * @property-read Brand|null $brand
 * @property-read UnitOfMeasure $unitOfMeasure
 * @property-read Collection<int, ProductPrice> $prices
 * @property-read Collection<int, PriceList> $priceLists
 * @property-read Collection<int, ProductImage> $images
 * @property-read ProductImage|null $primaryImage
 * @property-read Collection<int, ProductPresentation> $presentations
 * @property-read string|null $primary_image_url
 */
class Product extends TenantModel
{
    /**
     * The table associated with the model.
     *
     * @var string
     */
    protected $table = 'products';

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'sku',
        'name',
        'item_type',
        'tax_classification',
        'price_includes_tax',
        'cost_price',
        'description',
        'attributes',
        'barcode',
        'category_id',
        'brand_id',
        'unit_of_measure_id',
        'is_active',
    ];

    /**
     * The model's default values for attributes.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'item_type' => 'standard',
        'tax_classification' => 'taxable_18',
        'price_includes_tax' => true,
        'is_active' => true,
    ];

    /**
     * The accessors to append to the model's array form.
     *
     * @var list<string>
     */
    protected $appends = [
        'primary_image_url',
        'total_stock',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'item_type' => ItemType::class,
            'tax_classification' => TaxClassification::class,
            'price_includes_tax' => 'boolean',
            'cost_price' => 'decimal:4',
            'attributes' => 'array',
            'category_id' => 'integer',
            'brand_id' => 'integer',
            'unit_of_measure_id' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    /**
     * Prices for this product across price lists and volume tiers.
     *
     * @return HasMany<ProductPrice, $this>
     */
    public function prices(): HasMany
    {
        return $this->hasMany(ProductPrice::class, 'product_id');
    }

    /**
     * Price lists that contain prices for this product.
     *
     * @return BelongsToMany<PriceList, $this>
     */
    public function priceLists(): BelongsToMany
    {
        return $this->belongsToMany(PriceList::class, 'product_prices', 'product_id', 'price_list_id')
            ->withPivot(['id', 'min_quantity', 'unit_price'])
            ->withTimestamps();
    }

    /**
     * Category the product belongs to (optional).
     *
     * @return BelongsTo<Category, $this>
     */
    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'category_id');
    }

    /**
     * Brand the product belongs to (optional).
     *
     * @return BelongsTo<Brand, $this>
     */
    public function brand(): BelongsTo
    {
        return $this->belongsTo(Brand::class, 'brand_id');
    }

    /**
     * Gallery images belonging to the product.
     *
     * @return HasMany<ProductImage, $this>
     */
    public function images(): HasMany
    {
        return $this->hasMany(ProductImage::class, 'product_id')
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    /**
     * The primary/cover image of the product.
     *
     * @return HasOne<ProductImage, $this>
     */
    public function primaryImage(): HasOne
    {
        return $this->hasOne(ProductImage::class, 'product_id')
            ->where('is_primary', true);
    }

    /**
     * Packaging and sales presentations of the product.
     *
     * @return HasMany<ProductPresentation, $this>
     */
    public function presentations(): HasMany
    {
        return $this->hasMany(ProductPresentation::class, 'product_id')
            ->orderBy('id');
    }

    /**
     * Primary image URL accessor.
     */
    public function getPrimaryImageUrlAttribute(): ?string
    {
        /** @var ProductImage|null $primary */
        $primary = $this->primaryImage ?? $this->images->first();

        return $primary?->url;
    }

    /**
     * Stocks recorded for this product across warehouses.
     *
     * @return HasMany<ProductStock, $this>
     */
    public function stocks(): HasMany
    {
        return $this->hasMany(ProductStock::class, 'product_id');
    }

    /**
     * Stock movements recorded in Kardex for this product.
     *
     * @return HasMany<StockMovement, $this>
     */
    public function stockMovements(): HasMany
    {
        return $this->hasMany(StockMovement::class, 'product_id')
            ->orderByDesc('created_at')
            ->orderByDesc('id');
    }

    /**
     * Total quantity in stock across all warehouses.
     */
    public function getTotalStockAttribute(): float
    {
        return (float) $this->stocks->sum(fn ($s) => (float) $s->current_quantity);
    }

    /**
     * Resolve the effective unit price for a given price list and quantity.
     */
    public function getEffectivePrice(?int $priceListId = null, float $quantity = 1.0): ?float
    {
        $query = $this->prices()->where('min_quantity', '<=', $quantity);

        if ($priceListId !== null) {
            $query->where('price_list_id', $priceListId);
        } else {
            // Find default price list
            $defaultList = PriceList::where('is_default', true)->first();
            if ($defaultList) {
                $query->where('price_list_id', $defaultList->id);
            }
        }

        /** @var ProductPrice|null $price */
        $price = $query->orderByDesc('min_quantity')->first();

        return $price ? (float) $price->unit_price : null;
    }

    /**
     * Calculate tax breakdown for a unit price based on SUNAT classification and price_includes_tax flag.
     *
     * @return array{subtotal: float, tax: float, total: float, tax_rate: float, classification: string}
     */
    public function calculateTaxBreakdown(float $unitPrice): array
    {
        $rate = $this->tax_classification->taxRate();

        if ($this->tax_classification === TaxClassification::Taxable18) {
            if ($this->price_includes_tax) {
                $subtotal = round($unitPrice / (1.0 + $rate), 4);
                $tax = round($unitPrice - $subtotal, 4);
                $total = $unitPrice;
            } else {
                $subtotal = $unitPrice;
                $tax = round($unitPrice * $rate, 4);
                $total = round($unitPrice + $tax, 4);
            }
        } else {
            // Exempt or Unaffected (No IGV)
            $subtotal = $unitPrice;
            $tax = 0.0;
            $total = $unitPrice;
        }

        return [
            'subtotal' => $subtotal,
            'tax' => $tax,
            'total' => $total,
            'tax_rate' => $rate,
            'classification' => $this->tax_classification->value,
        ];
    }

    /**
     * Unit of measure for the product (mandatory).
     *
     * @return BelongsTo<UnitOfMeasure, $this>
     */
    public function unitOfMeasure(): BelongsTo
    {
        return $this->belongsTo(UnitOfMeasure::class, 'unit_of_measure_id');
    }

    /**
     * Scope a query to only include active products.
     *
     * @param  Builder<Product>  $query
     * @return Builder<Product>
     */
    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }

    /**
     * Scope a query to filter by search term (SKU, name, barcode).
     *
     * @param  Builder<Product>  $query
     * @return Builder<Product>
     */
    public function scopeSearch(Builder $query, ?string $search): Builder
    {
        if (! $search) {
            return $query;
        }

        $term = '%'.trim($search).'%';

        return $query->where(function (Builder $q) use ($term) {
            $q->where('sku', 'ilike', $term)
                ->orWhere('name', 'ilike', $term)
                ->orWhere('barcode', 'ilike', $term)
                ->orWhereHas('presentations', function (Builder $p) use ($term) {
                    $p->where('barcode', 'ilike', $term)
                        ->orWhere('name', 'ilike', $term);
                })
                ->orWhereRaw('CAST(attributes AS TEXT) ILIKE ?', [$term]);
        });
    }
}
