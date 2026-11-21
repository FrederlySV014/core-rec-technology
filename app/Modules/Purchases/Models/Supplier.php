<?php

namespace App\Modules\Purchases\Models;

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
 * @property string|null $contact_name
 * @property int $payment_terms_days
 * @property bool $is_active
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Collection<int, PurchaseQuote> $quotes
 * @property-read Collection<int, PurchaseOrder> $orders
 */
class Supplier extends TenantModel
{
    /**
     * @var string
     */
    protected $table = 'suppliers';

    /**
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
        'contact_name',
        'payment_terms_days',
        'is_active',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'document_type' => DocumentType::class,
            'payment_terms_days' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    /**
     * @return HasMany<PurchaseQuote, $this>
     */
    public function quotes(): HasMany
    {
        return $this->hasMany(PurchaseQuote::class, 'supplier_id');
    }

    /**
     * @return HasMany<PurchaseOrder, $this>
     */
    public function orders(): HasMany
    {
        return $this->hasMany(PurchaseOrder::class, 'supplier_id');
    }

    /**
     * @param  Builder<Supplier>  $query
     * @return Builder<Supplier>
     */
    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }

    /**
     * @param  Builder<Supplier>  $query
     * @return Builder<Supplier>
     */
    public function scopeSearch(Builder $query, string $term): Builder
    {
        $like = '%'.strtolower($term).'%';

        return $query->where(function (Builder $q) use ($like) {
            $q->whereRaw('LOWER(name) LIKE ?', [$like])
                ->orWhereRaw('LOWER(COALESCE(trade_name, \'\')) LIKE ?', [$like])
                ->orWhereRaw('LOWER(COALESCE(document_number, \'\')) LIKE ?', [$like]);
        });
    }
}
