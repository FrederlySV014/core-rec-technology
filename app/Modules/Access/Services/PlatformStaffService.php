<?php

namespace App\Modules\Access\Services;

use App\Models\User;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Models\PlatformRole;
use App\Modules\Access\Notifications\PlatformOperatorOnboardingNotification;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Identity\Enums\UserStatus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PlatformStaffService
{
    public function __construct(
        protected PlatformAuthorizationService $platformAuth,
    ) {}

    /**
     * Ensure the given user is not the sole remaining active platform administrator.
     * Must be invoked inside an active central database transaction so row locks hold until commit.
     *
     * @throws ValidationException
     */
    public function ensureNotLastActiveAdmin(User $user): void
    {
        $hasManageCapability = $user->platformRoles()
            ->wherePivotNull('suspended_at')
            ->whereHas('permissions', fn ($q) => $q->where('slug', 'platform.staff.manage'))
            ->exists();

        if (! $hasManageCapability) {
            return;
        }

        // Lock matching rows via pluck before emptiness check to avoid aggregate FOR UPDATE error in PostgreSQL
        $otherActiveAdminIds = User::query()
            ->where('id', '!=', $user->id)
            ->where('status', UserStatus::Active)
            ->whereHas('platformRoles', function ($q) {
                $q->whereNull('platform_user_roles.suspended_at')
                    ->whereHas('permissions', fn ($pq) => $pq->where('slug', 'platform.staff.manage'));
            })
            ->lockForUpdate()
            ->pluck('id');

        if ($otherActiveAdminIds->isEmpty()) {
            throw ValidationException::withMessages([
                'user' => 'No es posible realizar esta operación: la plataforma no puede quedar sin ningún administrador activo con capacidad de gestionar accesos.',
            ]);
        }
    }

    /**
     * Onboard a new or existing non-operator user into the Core Administrativo and send onboarding notification.
     *
     * @param  list<int>  $roleIds
     *
     * @throws ValidationException
     */
    public function addOrUpdateOperator(
        string $email,
        string $name,
        array $roleIds,
        ?User $actor = null,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): User {
        $normalizedEmail = strtolower(trim($email));
        $cleanName = trim((string) preg_replace('/\s+/', ' ', strip_tags($name)));
        if ($cleanName === '') {
            $cleanName = explode('@', $normalizedEmail)[0];
        }

        if ($actor !== null) {
            $this->assertCanAssignRoles($actor, $roleIds);
        }

        $context = $this->resolveAuditContext($ipAddress, $userAgent);

        /** @var array{user: User, is_new_account: bool, role_names: list<string>} $result */
        $result = DB::connection('central')->transaction(function () use ($normalizedEmail, $cleanName, $roleIds, $actor, $context): array {
            $user = User::query()
                ->whereRaw('LOWER(email) = ?', [$normalizedEmail])
                ->lockForUpdate()
                ->first();

            if ($user instanceof User && $user->platformRoles()->exists()) {
                throw ValidationException::withMessages([
                    'email' => 'Este usuario ya es un operador del Core Administrativo. Utilice "Editar Roles" para modificar sus permisos.',
                ]);
            }

            if ($user instanceof User && $user->status !== UserStatus::Active) {
                throw ValidationException::withMessages([
                    'email' => 'La cuenta global de este usuario no está activa y no puede ser incorporada al Core Administrativo.',
                ]);
            }

            $validRoles = PlatformRole::whereIn('id', $roleIds)->get();
            if ($validRoles->isEmpty()) {
                throw ValidationException::withMessages([
                    'role_ids' => 'Debe seleccionar al menos un rol válido del Core Administrativo.',
                ]);
            }

            $isNewAccount = false;
            if (! $user instanceof User) {
                $user = User::create([
                    'name' => $cleanName,
                    'email' => $normalizedEmail,
                    'password' => bcrypt(Str::random(32)),
                    'status' => UserStatus::Active,
                ]);
                $isNewAccount = true;
            }

            $validRoleIds = $validRoles->pluck('id')->map(fn (mixed $id): int => (int) $id)->values()->all();
            $roleSlugs = $validRoles->pluck('slug')->values()->all();
            /** @var list<string> $roleNames */
            $roleNames = $validRoles->pluck('name')->values()->all();

            $now = now();
            $syncData = [];
            foreach ($validRoleIds as $rId) {
                $syncData[$rId] = [
                    'assigned_at' => $now,
                    'suspended_at' => null,
                ];
            }

            $user->platformRoles()->sync($syncData);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'action' => 'platform.staff.roles_assigned',
                'auditable_type' => $user->getMorphClass(),
                'auditable_id' => (string) $user->id,
                'ip_address' => $context['ip_address'],
                'user_agent' => $context['user_agent'],
                'old_values' => null,
                'new_values' => [
                    'target_user_email' => $user->email,
                    'is_new_account' => $isNewAccount,
                    'assigned_role_ids' => $validRoleIds,
                    'assigned_role_slugs' => $roleSlugs,
                ],
                'created_at' => $now,
            ]);

            return [
                'user' => $user,
                'is_new_account' => $isNewAccount,
                'role_names' => $roleNames,
            ];
        });

        /** @var User $operator */
        $operator = $result['user'];

        if ($result['is_new_account']) {
            $token = Password::broker()->createToken($operator);
            $actionUrl = url(route('password.reset', [
                'token' => $token,
                'email' => $operator->email,
            ], false));
        } else {
            $actionUrl = url('/platform/companies');
        }

        $operator->notify(new PlatformOperatorOnboardingNotification(
            actionUrl: $actionUrl,
            roleNames: $result['role_names'],
            isNewAccount: $result['is_new_account'],
            invitedByName: $actor?->name,
        ));

        return $operator;
    }

    /**
     * Update assigned platform roles for an operator while enforcing SoD, anti-escalation, and preserving suspension state.
     *
     * @param  list<int>  $roleIds
     *
     * @throws ValidationException
     */
    public function updateRoles(
        User $user,
        array $roleIds,
        ?User $actor = null,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): void {
        $context = $this->resolveAuditContext($ipAddress, $userAgent);

        DB::connection('central')->transaction(function () use ($user, $roleIds, $actor, $context): void {
            /** @var User $lockedUser */
            $lockedUser = User::where('id', $user->id)->lockForUpdate()->firstOrFail();
            $existingRoles = $lockedUser->platformRoles()->get();

            if ($existingRoles->isEmpty()) {
                throw ValidationException::withMessages([
                    'user' => 'El usuario especificado no forma parte del personal del Core Administrativo.',
                ]);
            }

            $targetRolesHaveManage = PlatformRole::whereIn('id', $roleIds)
                ->whereHas('permissions', fn ($q) => $q->where('slug', 'platform.staff.manage'))
                ->exists();

            if (! $targetRolesHaveManage) {
                $this->ensureNotLastActiveAdmin($lockedUser);
            }

            if ($actor !== null) {
                $this->assertCanModifyTarget($actor, $lockedUser, 'update_roles');
                $this->assertCanAssignRoles($actor, $roleIds);
            }

            $validRoles = PlatformRole::whereIn('id', $roleIds)->get();
            if ($validRoles->isEmpty()) {
                throw ValidationException::withMessages([
                    'role_ids' => 'Debe seleccionar al menos un rol válido del Core Administrativo.',
                ]);
            }

            $wasSuspended = $existingRoles->every(fn (PlatformRole $role): bool => $role->pivot->suspended_at !== null);
            $preservedSuspendedAt = $wasSuspended
                ? ($existingRoles->first()?->pivot->suspended_at ?? now())
                : null;

            $existingAssignedAtMap = [];
            foreach ($existingRoles as $existingRole) {
                $existingAssignedAtMap[$existingRole->id] = $existingRole->pivot->assigned_at;
            }

            $now = now();
            $syncData = [];
            foreach ($validRoles as $role) {
                $syncData[$role->id] = [
                    'assigned_at' => $existingAssignedAtMap[$role->id] ?? $now,
                    'suspended_at' => $preservedSuspendedAt,
                ];
            }

            $oldRoleIds = $existingRoles->pluck('id')->values()->all();
            $oldRoleSlugs = $existingRoles->pluck('slug')->values()->all();
            $newRoleIds = $validRoles->pluck('id')->values()->all();
            $newRoleSlugs = $validRoles->pluck('slug')->values()->all();

            $lockedUser->platformRoles()->sync($syncData);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'action' => 'platform.staff.roles_updated',
                'auditable_type' => $lockedUser->getMorphClass(),
                'auditable_id' => (string) $lockedUser->id,
                'ip_address' => $context['ip_address'],
                'user_agent' => $context['user_agent'],
                'old_values' => [
                    'role_ids' => $oldRoleIds,
                    'role_slugs' => $oldRoleSlugs,
                ],
                'new_values' => [
                    'target_user_email' => $lockedUser->email,
                    'assigned_role_ids' => $newRoleIds,
                    'assigned_role_slugs' => $newRoleSlugs,
                    'preserved_suspension' => $wasSuspended,
                ],
                'created_at' => $now,
            ]);
        });
    }

    /**
     * Suspend platform access for the operator, revoking active sessions without affecting global status or tenant memberships.
     *
     * @throws ValidationException
     */
    public function suspendAccess(
        User $user,
        ?User $actor = null,
        ?string $reason = null,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): void {
        $context = $this->resolveAuditContext($ipAddress, $userAgent);
        $cleanReason = $this->sanitizeReason($reason);

        DB::connection('central')->transaction(function () use ($user, $actor, $cleanReason, $context): void {
            /** @var User $lockedUser */
            $lockedUser = User::where('id', $user->id)->lockForUpdate()->firstOrFail();

            if (! $lockedUser->platformRoles()->exists()) {
                throw ValidationException::withMessages([
                    'user' => 'El usuario especificado no forma parte del personal del Core Administrativo.',
                ]);
            }

            $isAlreadySuspended = $lockedUser->platformRoles()
                ->wherePivotNull('suspended_at')
                ->doesntExist();

            if ($isAlreadySuspended) {
                throw ValidationException::withMessages([
                    'user' => 'El operador ya tiene el acceso a plataforma suspendido.',
                ]);
            }

            $this->ensureNotLastActiveAdmin($lockedUser);

            if ($actor !== null) {
                $this->assertCanModifyTarget($actor, $lockedUser, 'suspend');
            }

            DB::connection('central')->table('platform_user_roles')
                ->where('user_id', $lockedUser->id)
                ->update(['suspended_at' => now()]);

            $terminatedSessions = $this->terminateUserSessionsInternal($lockedUser);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'action' => 'platform.staff.access_suspended',
                'auditable_type' => $lockedUser->getMorphClass(),
                'auditable_id' => (string) $lockedUser->id,
                'ip_address' => $context['ip_address'],
                'user_agent' => $context['user_agent'],
                'old_values' => [
                    'is_platform_suspended' => false,
                ],
                'new_values' => [
                    'target_user_email' => $lockedUser->email,
                    'is_platform_suspended' => true,
                    'reason' => $cleanReason,
                    'terminated_sessions' => $terminatedSessions,
                ],
                'created_at' => now(),
            ]);
        });
    }

    /**
     * Reactivate previously suspended platform access for the operator.
     *
     * @throws ValidationException
     */
    public function reactivateAccess(
        User $user,
        ?User $actor = null,
        ?string $reason = null,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): void {
        $context = $this->resolveAuditContext($ipAddress, $userAgent);
        $cleanReason = $this->sanitizeReason($reason);

        DB::connection('central')->transaction(function () use ($user, $actor, $cleanReason, $context): void {
            /** @var User $lockedUser */
            $lockedUser = User::where('id', $user->id)->lockForUpdate()->firstOrFail();

            if (! $lockedUser->platformRoles()->exists()) {
                throw ValidationException::withMessages([
                    'user' => 'El usuario especificado no forma parte del personal del Core Administrativo.',
                ]);
            }

            $isCurrentlySuspended = $lockedUser->platformRoles()
                ->wherePivotNull('suspended_at')
                ->doesntExist();

            if (! $isCurrentlySuspended) {
                throw ValidationException::withMessages([
                    'user' => 'El operador ya posee acceso activo al Core Administrativo.',
                ]);
            }

            if ($lockedUser->status !== UserStatus::Active) {
                throw ValidationException::withMessages([
                    'user' => 'No es posible reactivar el acceso de plataforma porque la cuenta global del usuario está inactiva.',
                ]);
            }

            if ($actor !== null) {
                $this->assertCanModifyTarget($actor, $lockedUser, 'reactivate');
            }

            DB::connection('central')->table('platform_user_roles')
                ->where('user_id', $lockedUser->id)
                ->update(['suspended_at' => null]);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'action' => 'platform.staff.access_reactivated',
                'auditable_type' => $lockedUser->getMorphClass(),
                'auditable_id' => (string) $lockedUser->id,
                'ip_address' => $context['ip_address'],
                'user_agent' => $context['user_agent'],
                'old_values' => [
                    'is_platform_suspended' => true,
                ],
                'new_values' => [
                    'target_user_email' => $lockedUser->email,
                    'is_platform_suspended' => false,
                    'reason' => $cleanReason,
                ],
                'created_at' => now(),
            ]);
        });
    }

    /**
     * Revoke all platform roles and invalidate active sessions while preserving global account and tenant memberships.
     *
     * @throws ValidationException
     */
    public function revokeAccess(
        User $user,
        ?User $actor = null,
        ?string $reason = null,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): void {
        $context = $this->resolveAuditContext($ipAddress, $userAgent);
        $cleanReason = $this->sanitizeReason($reason);

        DB::connection('central')->transaction(function () use ($user, $actor, $cleanReason, $context): void {
            /** @var User $lockedUser */
            $lockedUser = User::where('id', $user->id)->lockForUpdate()->firstOrFail();
            $existingRoles = $lockedUser->platformRoles()->get();

            if ($existingRoles->isEmpty()) {
                throw ValidationException::withMessages([
                    'user' => 'El usuario especificado no posee roles de plataforma para revocar.',
                ]);
            }

            $this->ensureNotLastActiveAdmin($lockedUser);

            if ($actor !== null) {
                $this->assertCanModifyTarget($actor, $lockedUser, 'revoke');
            }

            $oldRoleIds = $existingRoles->pluck('id')->values()->all();
            $oldRoleSlugs = $existingRoles->pluck('slug')->values()->all();

            $lockedUser->platformRoles()->detach();
            $terminatedSessions = $this->terminateUserSessionsInternal($lockedUser);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'action' => 'platform.staff.access_revoked',
                'auditable_type' => $lockedUser->getMorphClass(),
                'auditable_id' => (string) $lockedUser->id,
                'ip_address' => $context['ip_address'],
                'user_agent' => $context['user_agent'],
                'old_values' => [
                    'role_ids' => $oldRoleIds,
                    'role_slugs' => $oldRoleSlugs,
                ],
                'new_values' => [
                    'target_user_email' => $lockedUser->email,
                    'reason' => $cleanReason,
                    'terminated_sessions' => $terminatedSessions,
                ],
                'created_at' => now(),
            ]);
        });
    }

    /**
     * Terminate all active central web sessions and rotate remember token for an operator.
     *
     * @throws ValidationException
     */
    public function terminateSessions(
        User $user,
        ?User $actor = null,
        ?string $reason = null,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): int {
        $context = $this->resolveAuditContext($ipAddress, $userAgent);
        $cleanReason = $this->sanitizeReason($reason);

        return DB::connection('central')->transaction(function () use ($user, $actor, $cleanReason, $context): int {
            /** @var User $lockedUser */
            $lockedUser = User::where('id', $user->id)->lockForUpdate()->firstOrFail();

            if (! $lockedUser->platformRoles()->exists()) {
                throw ValidationException::withMessages([
                    'user' => 'El usuario especificado no forma parte del personal del Core Administrativo.',
                ]);
            }

            if ($actor !== null) {
                $this->assertCanModifyTarget($actor, $lockedUser, 'terminate_sessions');
            }

            $terminatedSessions = $this->terminateUserSessionsInternal($lockedUser);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'action' => 'platform.staff.sessions_terminated',
                'auditable_type' => $lockedUser->getMorphClass(),
                'auditable_id' => (string) $lockedUser->id,
                'ip_address' => $context['ip_address'],
                'user_agent' => $context['user_agent'],
                'old_values' => null,
                'new_values' => [
                    'target_user_email' => $lockedUser->email,
                    'reason' => $cleanReason,
                    'terminated_sessions' => $terminatedSessions,
                ],
                'created_at' => now(),
            ]);

            return $terminatedSessions;
        });
    }

    /**
     * Resend an onboarding password-setup link and security reminder to an active operator.
     *
     * @throws ValidationException
     */
    public function resendOnboarding(
        User $user,
        ?User $actor = null,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): void {
        if ($user->status !== UserStatus::Active) {
            throw ValidationException::withMessages([
                'user' => 'No se puede reenviar el enlace de acceso porque la cuenta global está inactiva.',
            ]);
        }

        $activeRoles = $user->platformRoles()->wherePivotNull('suspended_at')->get();
        if ($activeRoles->isEmpty()) {
            throw ValidationException::withMessages([
                'user' => 'El operador no cuenta con roles de plataforma activos para recibir el enlace de acceso.',
            ]);
        }

        if ($actor !== null) {
            $this->assertCanModifyTarget($actor, $user, 'resend_onboarding');
        }

        $token = Password::broker()->createToken($user);
        $actionUrl = url(route('password.reset', [
            'token' => $token,
            'email' => $user->email,
        ], false));

        /** @var list<string> $roleNames */
        $roleNames = $activeRoles->pluck('name')->values()->all();

        $user->notify(new PlatformOperatorOnboardingNotification(
            actionUrl: $actionUrl,
            roleNames: $roleNames,
            isNewAccount: true,
            invitedByName: $actor?->name,
        ));

        $context = $this->resolveAuditContext($ipAddress, $userAgent);

        CentralAuditLog::create([
            'user_id' => $actor?->id,
            'action' => 'platform.staff.onboarding_resent',
            'auditable_type' => $user->getMorphClass(),
            'auditable_id' => (string) $user->id,
            'ip_address' => $context['ip_address'],
            'user_agent' => $context['user_agent'],
            'old_values' => null,
            'new_values' => [
                'target_user_email' => $user->email,
                'roles' => $activeRoles->pluck('slug')->values()->all(),
            ],
            'created_at' => now(),
        ]);
    }

    /**
     * Prevent a non-superadmin operator from assigning super_admin or permissions they do not possess.
     *
     * @param  list<int>  $roleIds
     *
     * @throws ValidationException
     */
    protected function assertCanAssignRoles(User $actor, array $roleIds): void
    {
        if ($this->platformAuth->isSuperAdmin($actor)) {
            return;
        }

        $targetRoles = PlatformRole::with('permissions')->whereIn('id', $roleIds)->get();

        if ($targetRoles->contains(fn (PlatformRole $role): bool => $role->slug === 'super_admin')) {
            throw ValidationException::withMessages([
                'role_ids' => 'Solo un Superadministrador puede asignar el rol de Superadministrador.',
            ]);
        }

        $actorPermissions = $this->platformAuth->permissions($actor);
        $requestedSlugs = [];

        foreach ($targetRoles as $role) {
            foreach ($role->permissions as $permission) {
                $requestedSlugs[] = $permission->slug;
            }
        }

        $requestedSlugs = array_values(array_unique($requestedSlugs));
        $unauthorized = array_values(array_diff($requestedSlugs, $actorPermissions));

        if ($unauthorized !== []) {
            throw ValidationException::withMessages([
                'role_ids' => 'No tiene autorización para asignar roles con permisos que usted no posee ('.implode(', ', $unauthorized).').',
            ]);
        }
    }

    /**
     * Enforce SoD and hierarchical ceiling when acting on a target operator.
     *
     * @throws ValidationException
     */
    protected function assertCanModifyTarget(User $actor, User $target, string $operation): void
    {
        if (
            $actor->id === $target->id
            && in_array($operation, ['update_roles', 'suspend', 'revoke', 'terminate_sessions'], true)
        ) {
            throw ValidationException::withMessages([
                'user' => 'Por segregación de funciones, no puede modificar, suspender, revocar ni cerrar su propio acceso administrativo.',
            ]);
        }

        if ($this->platformAuth->isSuperAdmin($actor)) {
            return;
        }

        $targetRoles = $target->platformRoles()->with('permissions')->get();

        if ($targetRoles->contains(fn (PlatformRole $role): bool => $role->slug === 'super_admin')) {
            throw ValidationException::withMessages([
                'user' => 'Solo un Superadministrador puede gestionar a otro Superadministrador.',
            ]);
        }

        $actorPermissions = $this->platformAuth->permissions($actor);
        $targetPermissionSlugs = [];

        foreach ($targetRoles as $role) {
            foreach ($role->permissions as $permission) {
                /** @var Permission $permission */
                $targetPermissionSlugs[] = $permission->slug;
            }
        }

        $targetPermissionSlugs = array_values(array_unique($targetPermissionSlugs));
        $higherPrivileges = array_values(array_diff($targetPermissionSlugs, $actorPermissions));

        if ($higherPrivileges !== []) {
            throw ValidationException::withMessages([
                'user' => 'No tiene autorización para administrar a un operador con permisos superiores a los suyos.',
            ]);
        }
    }

    /**
     * Invalidate all stored web sessions and rotate remember token for the user.
     */
    protected function terminateUserSessionsInternal(User $user): int
    {
        $user->setRememberToken(Str::random(60));
        $user->save();

        $sessionTable = (string) config('session.table', 'sessions');
        if (! Schema::connection('central')->hasTable($sessionTable)) {
            return 0;
        }

        return DB::connection('central')
            ->table($sessionTable)
            ->where('user_id', $user->id)
            ->delete();
    }

    /**
     * Sanitize optional justification text for audit trail persistence.
     */
    protected function sanitizeReason(?string $reason): ?string
    {
        if (! is_string($reason)) {
            return null;
        }

        $clean = trim((string) preg_replace('/\s+/', ' ', strip_tags($reason)));

        return $clean !== '' ? $clean : null;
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
