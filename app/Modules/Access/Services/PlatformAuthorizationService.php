<?php

namespace App\Modules\Access\Services;

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Identity\Enums\UserStatus;

class PlatformAuthorizationService
{
    /**
     * Determine whether the user is an active platform operator (holds any active platform role).
     */
    public function isOperator(User $user): bool
    {
        if ($user->status !== UserStatus::Active) {
            return false;
        }

        return $user->platformRoles()
            ->wherePivotNull('suspended_at')
            ->exists();
    }

    /**
     * Determine whether the user holds an active super_admin platform role.
     */
    public function isSuperAdmin(User $user): bool
    {
        if ($user->status !== UserStatus::Active) {
            return false;
        }

        return $user->platformRoles()
            ->wherePivotNull('suspended_at')
            ->where('slug', 'super_admin')
            ->exists();
    }

    /**
     * Determine whether the user has a specific platform permission.
     * Platform permissions are strictly scoped to PermissionScope::Platform.
     */
    public function can(User $user, string $permissionSlug): bool
    {
        if ($user->status !== UserStatus::Active) {
            return false;
        }

        return $user->platformRoles()
            ->wherePivotNull('suspended_at')
            ->whereHas('permissions', function ($query) use ($permissionSlug) {
                $query->where('slug', $permissionSlug)
                    ->where('scope', PermissionScope::Platform->value);
            })
            ->exists();
    }

    /**
     * Resolve all active platform permission slugs held by the user.
     *
     * @return list<string>
     */
    public function permissions(User $user): array
    {
        if ($user->status !== UserStatus::Active) {
            return [];
        }

        $roles = $user->platformRoles()
            ->wherePivotNull('suspended_at')
            ->with(['permissions' => fn ($query) => $query->where('scope', PermissionScope::Platform->value)])
            ->get();

        $slugs = [];
        foreach ($roles as $role) {
            foreach ($role->permissions as $permission) {
                $slugs[$permission->slug] = true;
            }
        }

        /** @var list<string> $result */
        $result = array_keys($slugs);

        return $result;
    }
}
