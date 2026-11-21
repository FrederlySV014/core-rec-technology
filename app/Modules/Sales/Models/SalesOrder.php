<?php

namespace App\Modules\Sales\Models;

use App\Models\User;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\Sales\Enums\SalesOrderStatus;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $order_number
 * @property int|null $customer_id
 * @property int $warehouse_id
 * @property int|null $price_list_id
 * @property string $currency_code
 * @property string $subtotal
 * @property string $tax_amount
 * @property string $total_amount
 * @property PaymentMethod $payment_method
 * @property SalesOrderStatus $status
 * @property string|null $notes
 * @property int|null $user_id
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Customer|null $customer
 * @property-read Warehouse $warehouse
 * @property-read PriceList|null $priceList
 * @property-read Collection<int, SalesOrderItem> $items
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
        'customer_id',
        'warehouse_id',
        'price_list_id',
        'currency_code',
        'subtotal',
        'tax_amount',
        'total_amount',
        'payment_method',
        'status',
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
        'payment_method' => 'cash',
        'status' => 'completed',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'customer_id' => 'integer',
            'warehouse_id' => 'integer',
            'price_list_id' => 'integer',
            'user_id' => 'integer',
            'subtotal' => 'decimal:4',
            'tax_amount' => 'decimal:4',
            'total_amount' => 'decimal:4',
            'payment_method' => PaymentMethod::class,
            'status' => SalesOrderStatus::class,
        ];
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
