<?php

namespace App\Modules\Sales\Models;

use App\Models\User;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Sales\Enums\DiscountType;
use App\Modules\Sales\Enums\SalesQuoteStatus;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $quote_number
 * @property int|null $customer_id
 * @property int $warehouse_id
 * @property int|null $price_list_id
 * @property string $currency_code
 * @property Carbon|null $valid_until
 * @property DiscountType $discount_type
 * @property string $discount_value
 * @property string $discount_amount
 * @property string $subtotal
 * @property string $tax_amount
 * @property string $total_amount
 * @property SalesQuoteStatus $status
 * @property string|null $notes
 * @property int|null $user_id
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Customer|null $customer
 * @property-read Warehouse $warehouse
 * @property-read PriceList|null $priceList
 * @property-read Collection<int, SalesQuoteItem> $items
 * @property-read User|null $user
 */
class SalesQuote extends TenantModel
{
    /**
     * @var string
     */
    protected $table = 'sales_quotes';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'quote_number',
        'customer_id',
        'warehouse_id',
        'price_list_id',
        'currency_code',
        'valid_until',
        'discount_type',
        'discount_value',
        'discount_amount',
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
            'customer_id' => 'integer',
            'warehouse_id' => 'integer',
            'price_list_id' => 'integer',
            'valid_until' => 'date',
            'discount_type' => DiscountType::class,
            'discount_value' => 'decimal:4',
            'discount_amount' => 'decimal:4',
            'subtotal' => 'decimal:4',
            'tax_amount' => 'decimal:4',
            'total_amount' => 'decimal:4',
            'status' => SalesQuoteStatus::class,
            'user_id' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<Customer, $this>
     */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class, 'customer_id');
    }

    /**
     * @return BelongsTo<Warehouse, $this>
     */
    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class, 'warehouse_id');
    }

    /**
     * @return BelongsTo<PriceList, $this>
     */
    public function priceList(): BelongsTo
    {
        return $this->belongsTo(PriceList::class, 'price_list_id');
    }

    /**
     * @return HasMany<SalesQuoteItem, $this>
     */
    public function items(): HasMany
    {
        return $this->hasMany(SalesQuoteItem::class, 'sales_quote_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        $instance = new User;
        $instance->setConnection(config('database.default', 'central'));

        return $this->newBelongsTo(
            $instance->newQuery(),
            $this,
            'user_id',
            $instance->getKeyName(),
            'user'
        );
    }
}
