<?php

namespace App\Modules\Sales\Models;

use App\Modules\Sales\Enums\DocumentType;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property DocumentType $document_type
 * @property string|null $document_number
 * @property string $name
 * @property string|null $trade_name
 * @property string|null $email
 * @property string|null $phone
 * @property string|null $address
 * @property bool $is_active
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Collection<int, SalesOrder> $salesOrders
 * @property-read Collection<int, SalesQuote> $salesQuotes
 * @property-read Collection<int, SalesNote> $salesNotes
 */
class Customer extends TenantModel
{
    /**
     * The table associated with the model.
     *
     * @var string
     */
    protected $table = 'customers';

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'document_type',
        'document_number',
        'name',
        'trade_name',
        'email',
        'phone',
        'address',
        'is_active',
    ];

    /**
     * The model's default values for attributes.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'document_type' => 'dni',
        'is_active' => true,
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'document_type' => DocumentType::class,
            'is_active' => 'boolean',
        ];
    }

    /**
     * Orders placed by this customer.
     *
     * @return HasMany<SalesOrder, $this>
     */
    public function salesOrders(): HasMany
    {
        return $this->hasMany(SalesOrder::class, 'customer_id');
    }

    /**
     * Sales quotes associated with this customer.
     *
     * @return HasMany<SalesQuote, $this>
     */
    public function salesQuotes(): HasMany
    {
        return $this->hasMany(SalesQuote::class, 'customer_id');
    }

    /**
     * Sales notes associated with this customer.
     *
     * @return HasMany<SalesNote, $this>
     */
    public function salesNotes(): HasMany
    {
        return $this->hasMany(SalesNote::class, 'customer_id');
    }

    /**
     * Scope to active customers.
     *
     * @param  Builder<Customer>  $query
     */
    public function scopeActive(Builder $query): void
    {
        $query->where('is_active', true);
    }
}
