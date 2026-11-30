<?php

namespace App\Modules\Sales\Models;

use App\Models\User;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Sales\Enums\DiscountType;
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\Sales\Enums\SalesNoteStatus;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $note_number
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
 * @property SalesNoteStatus $status
 * @property bool $stock_deducted
 * @property Carbon|null $formalized_at
 * @property Carbon|null $cancelled_at
 * @property int|null $cancelled_by
 * @property string|null $cancellation_reason
 * @property string|null $notes
 * @property int|null $user_id
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Customer|null $customer
 * @property-read Warehouse $warehouse
 * @property-read PriceList|null $priceList
 * @property-read Collection<int, SalesNoteItem> $items
 * @property-read Collection<int, ElectronicDocument> $electronicDocuments
 * @property-read User|null $user
 */
class SalesNote extends TenantModel
{
    /**
     * @var string
     */
    protected $table = 'sales_notes';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'note_number',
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
        'stock_deducted',
        'formalized_at',
        'cancelled_at',
        'cancelled_by',
        'cancellation_reason',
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
            'discount_type' => DiscountType::class,
            'discount_value' => 'decimal:4',
            'discount_amount' => 'decimal:4',
            'subtotal' => 'decimal:4',
            'tax_amount' => 'decimal:4',
            'total_amount' => 'decimal:4',
            'payment_method' => PaymentMethod::class,
            'status' => SalesNoteStatus::class,
            'stock_deducted' => 'boolean',
            'formalized_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'cancelled_by' => 'integer',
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
     * @return HasMany<SalesNoteItem, $this>
     */
    public function items(): HasMany
    {
        return $this->hasMany(SalesNoteItem::class, 'sales_note_id');
    }

    /**
     * Electronic fiscal documents formalized from this sales note.
     *
     * @return HasMany<ElectronicDocument, $this>
     */
    public function electronicDocuments(): HasMany
    {
        return $this->hasMany(ElectronicDocument::class, 'sales_note_id');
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
