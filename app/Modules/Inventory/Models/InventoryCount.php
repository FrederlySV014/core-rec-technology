<?php

namespace App\Modules\Inventory\Models;

use App\Models\User;
use App\Modules\Inventory\Enums\InventoryCountStatus;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $count_number
 * @property int $warehouse_id
 * @property InventoryCountStatus $status
 * @property string|null $notes
 * @property int|null $user_id
 * @property int|null $completed_by
 * @property Carbon|null $completed_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Warehouse $warehouse
 * @property-read Collection<int, InventoryCountItem> $items
 * @property-read User|null $creator
 * @property-read User|null $completer
 */
class InventoryCount extends TenantModel
{
    /**
     * The table associated with the model.
     *
     * @var string
     */
    protected $table = 'inventory_counts';

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'count_number',
        'warehouse_id',
        'status',
        'notes',
        'user_id',
        'completed_by',
        'completed_at',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'warehouse_id' => 'integer',
            'status' => InventoryCountStatus::class,
            'user_id' => 'integer',
            'completed_by' => 'integer',
            'completed_at' => 'datetime',
        ];
    }

    /**
     * Warehouse being counted.
     *
     * @return BelongsTo<Warehouse, $this>
     */
    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class, 'warehouse_id');
    }

    /**
     * Count detail items.
     *
     * @return HasMany<InventoryCountItem, $this>
     */
    public function items(): HasMany
    {
        return $this->hasMany(InventoryCountItem::class, 'inventory_count_id');
    }

    /**
     * Central user who initiated the count.
     *
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /**
     * Central user who completed the count.
     *
     * @return BelongsTo<User, $this>
     */
    public function completer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'completed_by');
    }
}
