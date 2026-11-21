<?php

namespace App\Modules\Purchases\Models;

use App\Models\User;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $receipt_number
 * @property int $purchase_order_id
 * @property int $warehouse_id
 * @property string|null $supplier_document_number
 * @property Carbon $received_at
 * @property string|null $notes
 * @property int|null $user_id
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read PurchaseOrder $purchaseOrder
 * @property-read Warehouse $warehouse
 * @property-read Collection<int, PurchaseReceiptItem> $items
 * @property-read User|null $user
 */
class PurchaseReceipt extends TenantModel
{
    /**
     * @var string
     */
    protected $table = 'purchase_receipts';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'receipt_number',
        'purchase_order_id',
        'warehouse_id',
        'supplier_document_number',
        'received_at',
        'notes',
        'user_id',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'purchase_order_id' => 'integer',
            'warehouse_id' => 'integer',
            'received_at' => 'datetime',
            'user_id' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<PurchaseOrder, $this>
     */
    public function purchaseOrder(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class, 'purchase_order_id');
    }

    /**
     * @return BelongsTo<Warehouse, $this>
     */
    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class, 'warehouse_id');
    }

    /**
     * @return HasMany<PurchaseReceiptItem, $this>
     */
    public function items(): HasMany
    {
        return $this->hasMany(PurchaseReceiptItem::class, 'purchase_receipt_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
