<?php

namespace App\Modules\Licensing\Models;

use App\Modules\Licensing\Enums\BillingCycle;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property int $id
 * @property string $name
 * @property string $code
 * @property string|null $description
 * @property BillingCycle $billing_cycle
 * @property string $currency_code
 * @property numeric-string|float $price
 * @property int $default_max_users
 * @property int $default_max_branches
 * @property int $default_grace_days
 * @property bool $is_active
 * @property-read Collection<int, Module> $modules
 * @property-read Collection<int, License> $licenses
 */
class SubscriptionPlan extends Model
{
    /**
     * The database connection that should be used by the model.
     *
     * @var string
     */
    protected $connection = 'central';

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'code',
        'description',
        'billing_cycle',
        'currency_code',
        'price',
        'default_max_users',
        'default_max_branches',
        'default_grace_days',
        'is_active',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'billing_cycle' => BillingCycle::class,
            'price' => 'decimal:2',
            'default_max_users' => 'integer',
            'default_max_branches' => 'integer',
            'default_grace_days' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    /**
     * Modules included by default in this subscription plan.
     *
     * @return BelongsToMany<Module, $this>
     */
    public function modules(): BelongsToMany
    {
        return $this->belongsToMany(
            Module::class,
            'subscription_plan_modules',
            'subscription_plan_id',
            'module_id'
        );
    }

    /**
     * Licenses contracted under this subscription plan.
     *
     * @return HasMany<License, $this>
     */
    public function licenses(): HasMany
    {
        return $this->hasMany(License::class, 'subscription_plan_id');
    }

    /**
     * Calculate the normalized Monthly Recurring Revenue (MRR) equivalent for this plan.
     */
    public function mrrEquivalent(): float
    {
        $price = (float) $this->price;

        return match ($this->billing_cycle) {
            BillingCycle::Annual => round($price / 12, 2),
            BillingCycle::OneTime => 0.0,
            default => round($price, 2),
        };
    }
}
