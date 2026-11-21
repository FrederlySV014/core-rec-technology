<?php

namespace App\Modules\SunatBilling\Models;

use App\Modules\Catalog\Models\Product;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $electronic_document_id
 * @property int|null $product_id
 * @property string $product_sku
 * @property string $product_name
 * @property string $unit_code
 * @property string $tax_classification
 * @property string $quantity
 * @property string $unit_price
 * @property string $discount_amount
 * @property string $subtotal
 * @property string $tax_amount
 * @property string $total_amount
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read ElectronicDocument $electronicDocument
 * @property-read Product|null $product
 */
class ElectronicDocumentItem extends TenantModel
{
    /**
     * @var string
     */
    protected $table = 'electronic_document_items';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'electronic_document_id',
        'product_id',
        'product_sku',
        'product_name',
        'unit_code',
        'tax_classification',
        'quantity',
        'unit_price',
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
            'electronic_document_id' => 'integer',
            'product_id' => 'integer',
            'quantity' => 'decimal:4',
            'unit_price' => 'decimal:4',
            'discount_amount' => 'decimal:4',
            'subtotal' => 'decimal:4',
            'tax_amount' => 'decimal:4',
            'total_amount' => 'decimal:4',
        ];
    }

    /**
     * @return BelongsTo<ElectronicDocument, $this>
     */
    public function electronicDocument(): BelongsTo
    {
        return $this->belongsTo(ElectronicDocument::class, 'electronic_document_id');
    }

    /**
     * @return BelongsTo<Product, $this>
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id');
    }
}
