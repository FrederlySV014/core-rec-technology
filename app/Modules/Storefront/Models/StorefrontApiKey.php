<?php

namespace App\Modules\Storefront\Models;

use App\Modules\Companies\Models\Company;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $company_id
 * @property string $name
 * @property string $key_prefix
 * @property string $key_hash
 * @property int|null $default_warehouse_id
 * @property int|null $default_price_list_id
 * @property bool $is_active
 * @property Carbon|null $last_used_at
 * @property Carbon|null $expires_at
 * @property int|null $created_by
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Company $company
 */
class StorefrontApiKey extends Model
{
    /**
     * @var string
     */
    protected $table = 'storefront_api_keys';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'company_id',
        'name',
        'key_prefix',
        'key_hash',
        'default_warehouse_id',
        'default_price_list_id',
        'is_active',
        'last_used_at',
        'expires_at',
        'created_by',
    ];

    /**
     * @var list<string>
     */
    protected $hidden = [
        'key_hash',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'company_id' => 'integer',
            'default_warehouse_id' => 'integer',
            'default_price_list_id' => 'integer',
            'is_active' => 'boolean',
            'last_used_at' => 'datetime',
            'expires_at' => 'datetime',
            'created_by' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<Company, $this>
     */
    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'company_id');
    }

    public function isExpired(): bool
    {
        return $this->expires_at !== null && $this->expires_at->isPast();
    }
}
