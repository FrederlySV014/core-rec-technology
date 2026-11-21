<?php

namespace App\Modules\Purchases\Models;

use App\Modules\Catalog\Models\Product;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $purchase_receipt_id
 * @property int $purchase_order_item_id
 * @property int $product_id
 * @property string $received_quantity
 * @property string $unit_cost
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read PurchaseReceipt $purchaseReceipt
 * @property-read PurchaseOrderItem $purchaseOrderItem
 * @property-read Product $product
 */
class PurchaseReceiptItem extends TenantModel
{
    /**
     * @var string
     */
    protected $table = 'purchase_receipt_items';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'purchase_receipt_id',
        'purchase_order_item_id',
        'product_id',
        'received_quantity',
        'unit_cost',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'purchase_receipt_id' => 'integer',
            'purchase_order_item_id' => 'integer',
            'product_id' => 'integer',
            'received_quantity' => 'decimal:4',
            'unit_cost' => 'decimal:4',
        ];
    }

    /**
     * @return BelongsTo<PurchaseReceipt, $this>
     */
    public function purchaseReceipt(): BelongsTo
    {
        return $this->belongsTo(PurchaseReceipt::class, 'purchase_receipt_id');
    }

    /**
     * @return BelongsTo<PurchaseOrderItem, $this>
     */
    public function purchaseOrderItem(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrderItem::class, 'purchase_order_item_id');
    }

    /**
     * @return BelongsTo<Product, $this>
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id');
    }
}
