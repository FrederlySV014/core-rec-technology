<?php

namespace App\Modules\Access\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

/**
 * @property int $id
 * @property string $name
 * @property string $slug
 * @property string|null $description
 * @property PlatformUserRole $pivot
 * @property-read int|null $users_count
 * @property-read Collection<int, Permission> $permissions
 */
class PlatformRole extends Model
{
    /**
     * Slugs of core platform roles that cannot be modified or deleted.
     *
     * @var list<string>
     */
    public const IMMUTABLE_SLUGS = ['super_admin'];

    /**
     * Slugs of built-in system platform roles seeded by the application.
     *
     * @var list<string>
     */
    public const SYSTEM_SLUGS = [
        'super_admin',
        'support_agent',
        'sales_operator',
        'finance_analyst',
        'platform_auditor',
    ];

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
        'slug',
        'description',
    ];

    /**
     * Permissions granted to this platform role.
     *
     * @return BelongsToMany<Permission, $this>
     */
    public function permissions(): BelongsToMany
    {
        return $this->belongsToMany(Permission::class, 'platform_role_permissions');
    }

    /**
     * Platform operators assigned this role.
     *
     * @return BelongsToMany<User, $this, PlatformUserRole>
     */
    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'platform_user_roles')
            ->using(PlatformUserRole::class)
            ->withPivot(['assigned_at', 'suspended_at']);
    }

    /**
     * Determine whether this role is a built-in system role.
     */
    public function isSystem(): bool
    {
        return in_array($this->slug, self::SYSTEM_SLUGS, true);
    }

    /**
     * Determine whether this role is strictly immutable (e.g. super_admin).
     */
    public function isImmutable(): bool
    {
        return in_array($this->slug, self::IMMUTABLE_SLUGS, true);
    }
}
