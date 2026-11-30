<?php

namespace App\Modules\Purchases\Models;

use App\Models\User;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchases\Enums\PurchaseOrderStatus;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $order_number
 * @property int|null $purchase_quote_id
 * @property int $supplier_id
 * @property int $warehouse_id
 * @property string $currency_code
 * @property Carbon|null $expected_date
 * @property string $subtotal
 * @property string $tax_amount
 * @property string $total_amount
 * @property PurchaseOrderStatus $status
 * @property string|null $notes
 * @property int|null $user_id
 * @property int|null $approved_by
 * @property Carbon|null $approved_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read PurchaseQuote|null $quote
 * @property-read Supplier $supplier
 * @property-read Warehouse $warehouse
 * @property-read Collection<int, PurchaseOrderItem> $items
 * @property-read Collection<int, PurchaseReceipt> $receipts
 * @property-read User|null $user
 * @property-read User|null $approver
 */
class PurchaseOrder extends TenantModel
{
    /**
     * @var string
     */
    protected $table = 'purchase_orders';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'order_number',
        'purchase_quote_id',
        'supplier_id',
        'warehouse_id',
        'currency_code',
        'expected_date',
        'subtotal',
        'tax_amount',
        'total_amount',
        'status',
        'notes',
        'user_id',
        'approved_by',
        'approved_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'purchase_quote_id' => 'integer',
            'supplier_id' => 'integer',
            'warehouse_id' => 'integer',
            'expected_date' => 'date',
            'subtotal' => 'decimal:4',
            'tax_amount' => 'decimal:4',
            'total_amount' => 'decimal:4',
            'status' => PurchaseOrderStatus::class,
            'user_id' => 'integer',
            'approved_by' => 'integer',
            'approved_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<PurchaseQuote, $this>
     */
    public function quote(): BelongsTo
    {
        return $this->belongsTo(PurchaseQuote::class, 'purchase_quote_id');
    }

    /**
     * @return BelongsTo<Supplier, $this>
     */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class, 'supplier_id');
    }

    /**
     * @return BelongsTo<Warehouse, $this>
     */
    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class, 'warehouse_id');
    }

    /**
     * @return HasMany<PurchaseOrderItem, $this>
     */
    public function items(): HasMany
    {
        return $this->hasMany(PurchaseOrderItem::class, 'purchase_order_id');
    }

    /**
     * @return HasMany<PurchaseReceipt, $this>
     */
    public function receipts(): HasMany
    {
        return $this->hasMany(PurchaseReceipt::class, 'purchase_order_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }
}
