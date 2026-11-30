<?php

namespace App\Modules\Access\Services;

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Models\PlatformRole;
use App\Modules\Audit\Models\CentralAuditLog;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PlatformRoleService
{
    public function __construct(
        protected PlatformAuthorizationService $platformAuth,
    ) {}

    /**
     * Create a new custom platform role strictly scoped to central permissions.
     *
     * @param  list<int>  $permissionIds
     *
     * @throws ValidationException
     */
    public function createRole(
        string $name,
        string $slug,
        ?string $description,
        array $permissionIds,
        User $actor,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): PlatformRole {
        $this->assertActorIsSuperAdmin($actor);

        $normalizedSlug = strtolower(trim($slug));
        if (in_array($normalizedSlug, PlatformRole::SYSTEM_SLUGS, true)) {
            throw ValidationException::withMessages([
                'slug' => 'El identificador ingresado está reservado para roles base del sistema.',
            ]);
        }

        $duplicate = PlatformRole::query()
            ->whereRaw('LOWER(slug) = ?', [$normalizedSlug])
            ->exists();

        if ($duplicate) {
            throw ValidationException::withMessages([
                'slug' => "Ya existe un rol de plataforma con el identificador [{$normalizedSlug}].",
            ]);
        }

        $validPermissionIds = $this->resolveValidPlatformPermissionIds($permissionIds);
        $context = $this->resolveAuditContext($ipAddress, $userAgent);

        return DB::connection('central')->transaction(function () use ($name, $normalizedSlug, $description, $validPermissionIds, $actor, $context): PlatformRole {
            $role = PlatformRole::create([
                'name' => $name,
                'slug' => $normalizedSlug,
                'description' => $description !== '' ? $description : null,
            ]);

            $role->permissions()->sync($validPermissionIds);

            CentralAuditLog::create([
                'user_id' => $actor->id,
                'action' => 'platform.role.created',
                'auditable_type' => $role->getMorphClass(),
                'auditable_id' => (string) $role->id,
                'ip_address' => $context['ip_address'],
                'user_agent' => $context['user_agent'],
                'old_values' => null,
                'new_values' => [
                    'name' => $role->name,
                    'slug' => $role->slug,
                    'permission_ids' => $validPermissionIds,
                ],
                'created_at' => now(),
            ]);

            return $role;
        });
    }

    /**
     * Update an existing mutable platform role and its central permissions.
     *
     * @param  list<int>  $permissionIds
     *
     * @throws ValidationException
     */
    public function updateRole(
        PlatformRole $role,
        string $name,
        ?string $description,
        array $permissionIds,
        User $actor,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): PlatformRole {
        $this->assertActorIsSuperAdmin($actor);

        if ($role->isImmutable()) {
            throw ValidationException::withMessages([
                'role' => 'El rol Superadministrador es inmutable y no puede ser modificado.',
            ]);
        }

        $validPermissionIds = $this->resolveValidPlatformPermissionIds($permissionIds);
        $context = $this->resolveAuditContext($ipAddress, $userAgent);

        return DB::connection('central')->transaction(function () use ($role, $name, $description, $validPermissionIds, $actor, $context): PlatformRole {
            /** @var PlatformRole $lockedRole */
            $lockedRole = PlatformRole::where('id', $role->id)->lockForUpdate()->firstOrFail();

            $oldPermissionIds = $lockedRole->permissions()->pluck('permissions.id')->all();
            $oldValues = [
                'name' => $lockedRole->name,
                'description' => $lockedRole->description,
                'permission_ids' => $oldPermissionIds,
            ];

            $lockedRole->update([
                'name' => $name,
                'description' => $description !== '' ? $description : null,
            ]);

            $lockedRole->permissions()->sync($validPermissionIds);

            CentralAuditLog::create([
                'user_id' => $actor->id,
                'action' => 'platform.role.updated',
                'auditable_type' => $lockedRole->getMorphClass(),
                'auditable_id' => (string) $lockedRole->id,
                'ip_address' => $context['ip_address'],
                'user_agent' => $context['user_agent'],
                'old_values' => $oldValues,
                'new_values' => [
                    'name' => $lockedRole->name,
                    'description' => $lockedRole->description,
                    'permission_ids' => $validPermissionIds,
                ],
                'created_at' => now(),
            ]);

            return $lockedRole;
        });
    }

    /**
     * Delete a custom platform role that is neither a system role nor assigned to any operators.
     *
     * @throws ValidationException
     */
    public function deleteRole(
        PlatformRole $role,
        User $actor,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): void {
        $this->assertActorIsSuperAdmin($actor);

        if ($role->isSystem()) {
            throw ValidationException::withMessages([
                'role' => 'Los roles base del sistema no pueden ser eliminados.',
            ]);
        }

        $context = $this->resolveAuditContext($ipAddress, $userAgent);

        DB::connection('central')->transaction(function () use ($role, $actor, $context): void {
            /** @var PlatformRole $lockedRole */
            $lockedRole = PlatformRole::where('id', $role->id)->lockForUpdate()->firstOrFail();

            if ($lockedRole->users()->exists()) {
                throw ValidationException::withMessages([
                    'role' => 'No se puede eliminar un rol asignado a operadores activos o suspendidos. Reasigne primero sus roles.',
                ]);
            }

            $oldValues = [
                'name' => $lockedRole->name,
                'slug' => $lockedRole->slug,
                'permission_ids' => $lockedRole->permissions()->pluck('permissions.id')->all(),
            ];

            $roleId = (string) $lockedRole->id;
            $morphClass = $lockedRole->getMorphClass();

            $lockedRole->permissions()->detach();
            $lockedRole->delete();

            CentralAuditLog::create([
                'user_id' => $actor->id,
                'action' => 'platform.role.deleted',
                'auditable_type' => $morphClass,
                'auditable_id' => $roleId,
                'ip_address' => $context['ip_address'],
                'user_agent' => $context['user_agent'],
                'old_values' => $oldValues,
                'new_values' => null,
                'created_at' => now(),
            ]);
        });
    }

    /**
     * Only an active super_admin can mutate the platform RBAC catalog.
     *
     * @throws ValidationException
     */
    protected function assertActorIsSuperAdmin(User $actor): void
    {
        if (! $this->platformAuth->isSuperAdmin($actor)) {
            throw ValidationException::withMessages([
                'role' => 'Solo un Superadministrador puede administrar el catálogo de roles del Core Administrativo.',
            ]);
        }
    }

    /**
     * Filter permission IDs strictly to PermissionScope::Platform.
     *
     * @param  list<int>  $permissionIds
     * @return list<int>
     *
     * @throws ValidationException
     */
    protected function resolveValidPlatformPermissionIds(array $permissionIds): array
    {
        /** @var list<int> $validIds */
        $validIds = Permission::query()
            ->where('scope', PermissionScope::Platform->value)
            ->whereIn('id', $permissionIds)
            ->pluck('id')
            ->map(fn (mixed $id): int => (int) $id)
            ->values()
            ->all();

        if ($validIds === []) {
            throw ValidationException::withMessages([
                'permission_ids' => 'Debe seleccionar al menos un permiso válido con alcance de Plataforma.',
            ]);
        }

        return $validIds;
    }

    /**
     * Resolve audit metadata from explicit arguments or the active HTTP request.
     *
     * @return array{ip_address: string|null, user_agent: string|null}
     */
    protected function resolveAuditContext(?string $ipAddress, ?string $userAgent): array
    {
        $request = request();
        $resolvedIp = $ipAddress ?? $request->ip();
        $resolvedAgent = $userAgent ?? $request->userAgent();

        return [
            'ip_address' => is_string($resolvedIp) && $resolvedIp !== '' ? substr($resolvedIp, 0, 45) : null,
            'user_agent' => is_string($resolvedAgent) && $resolvedAgent !== '' ? substr($resolvedAgent, 0, 500) : null,
        ];
    }
}
