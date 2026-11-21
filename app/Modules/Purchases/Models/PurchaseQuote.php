<?php

namespace App\Modules\Purchases\Models;

use App\Models\User;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchases\Enums\PurchaseQuoteStatus;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $quote_number
 * @property int $supplier_id
 * @property int $warehouse_id
 * @property string $currency_code
 * @property Carbon|null $valid_until
 * @property string $subtotal
 * @property string $tax_amount
 * @property string $total_amount
 * @property PurchaseQuoteStatus $status
 * @property string|null $notes
 * @property int|null $user_id
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Supplier $supplier
 * @property-read Warehouse $warehouse
 * @property-read Collection<int, PurchaseQuoteItem> $items
 * @property-read User|null $user
 */
class PurchaseQuote extends TenantModel
{
    /**
     * @var string
     */
    protected $table = 'purchase_quotes';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'quote_number',
        'supplier_id',
        'warehouse_id',
        'currency_code',
        'valid_until',
        'subtotal',
        'tax_amount',
        'total_amount',
        'status',
        'notes',
        'user_id',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'supplier_id' => 'integer',
            'warehouse_id' => 'integer',
            'valid_until' => 'date',
            'subtotal' => 'decimal:4',
            'tax_amount' => 'decimal:4',
            'total_amount' => 'decimal:4',
            'status' => PurchaseQuoteStatus::class,
            'user_id' => 'integer',
        ];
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
     * @return HasMany<PurchaseQuoteItem, $this>
     */
    public function items(): HasMany
    {
        return $this->hasMany(PurchaseQuoteItem::class, 'purchase_quote_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
