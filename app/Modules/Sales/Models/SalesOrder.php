<?php

namespace App\Modules\Sales\Models;

use App\Models\User;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Sales\Enums\DiscountType;
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\Sales\Enums\SalesOrderStatus;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $order_number
 * @property int|null $sales_quote_id
 * @property int|null $customer_id
 * @property int $warehouse_id
 * @property int|null $price_list_id
 * @property string $currency_code
 * @property DiscountType $discount_type
 * @property string $discount_value
 * @property string $discount_amount
 * @property string $subtotal
 * @property string $tax_amount
 * @property string $total_amount
 * @property PaymentMethod $payment_method
 * @property SalesOrderStatus $status
 * @property string $source_channel
 * @property string|null $external_reference
 * @property bool $stock_deducted
 * @property Carbon|null $confirmed_at
 * @property Carbon|null $cancelled_at
 * @property int|null $cancelled_by
 * @property string|null $cancellation_reason
 * @property string|null $notes
 * @property int|null $user_id
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read SalesQuote|null $quote
 * @property-read Customer|null $customer
 * @property-read Warehouse $warehouse
 * @property-read PriceList|null $priceList
 * @property-read Collection<int, SalesOrderItem> $items
 * @property-read Collection<int, ElectronicDocument> $electronicDocuments
 * @property-read User|null $user
 */
class SalesOrder extends TenantModel
{
    /**
     * The table associated with the model.
     *
     * @var string
     */
    protected $table = 'sales_orders';

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'order_number',
        'sales_quote_id',
        'customer_id',
        'warehouse_id',
        'price_list_id',
        'currency_code',
        'discount_type',
        'discount_value',
        'discount_amount',
        'subtotal',
        'tax_amount',
        'total_amount',
        'payment_method',
        'status',
        'source_channel',
        'external_reference',
        'stock_deducted',
        'confirmed_at',
        'cancelled_at',
        'cancelled_by',
        'cancellation_reason',
        'notes',
        'user_id',
    ];

    /**
     * The model's default values for attributes.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'currency_code' => 'PEN',
        'discount_type' => 'none',
        'discount_value' => 0,
        'discount_amount' => 0,
        'payment_method' => 'cash',
        'status' => 'completed',
        'stock_deducted' => true,
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'sales_quote_id' => 'integer',
            'customer_id' => 'integer',
            'warehouse_id' => 'integer',
            'price_list_id' => 'integer',
            'user_id' => 'integer',
            'cancelled_by' => 'integer',
            'discount_type' => DiscountType::class,
            'discount_value' => 'decimal:4',
            'discount_amount' => 'decimal:4',
            'subtotal' => 'decimal:4',
            'tax_amount' => 'decimal:4',
            'total_amount' => 'decimal:4',
            'payment_method' => PaymentMethod::class,
            'status' => SalesOrderStatus::class,
            'stock_deducted' => 'boolean',
            'confirmed_at' => 'datetime',
            'cancelled_at' => 'datetime',
        ];
    }

    /**
     * Source sales quote if converted.
     *
     * @return BelongsTo<SalesQuote, $this>
     */
    public function quote(): BelongsTo
    {
        return $this->belongsTo(SalesQuote::class, 'sales_quote_id');
    }

    /**
     * Customer who made the purchase (nullable for generic retail customer).
     *
     * @return BelongsTo<Customer, $this>
     */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class, 'customer_id');
    }

    /**
     * Warehouse from which physical items were dispatched.
     *
     * @return BelongsTo<Warehouse, $this>
     */
    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class, 'warehouse_id');
    }

    /**
     * Optional price list applied to order.
     *
     * @return BelongsTo<PriceList, $this>
     */
    public function priceList(): BelongsTo
    {
        return $this->belongsTo(PriceList::class, 'price_list_id');
    }

    /**
     * Ordered item lines.
     *
     * @return HasMany<SalesOrderItem, $this>
     */
    public function items(): HasMany
    {
        return $this->hasMany(SalesOrderItem::class, 'sales_order_id');
    }

    /**
     * Electronic fiscal documents issued from this order.
     *
     * @return HasMany<ElectronicDocument, $this>
     */
    public function electronicDocuments(): HasMany
    {
        return $this->hasMany(ElectronicDocument::class, 'sales_order_id');
    }

    /**
     * Central user (seller/cashier) who processed the transaction.
     *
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
