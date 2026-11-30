<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Http\Requests\RevokePlatformStaffRequest;
use App\Modules\Access\Http\Requests\StorePlatformRoleRequest;
use App\Modules\Access\Http\Requests\StorePlatformStaffRequest;
use App\Modules\Access\Http\Requests\TerminatePlatformStaffSessionsRequest;
use App\Modules\Access\Http\Requests\TogglePlatformStaffSuspensionRequest;
use App\Modules\Access\Http\Requests\UpdatePlatformRoleRequest;
use App\Modules\Access\Http\Requests\UpdatePlatformStaffRolesRequest;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Models\PlatformRole;
use App\Modules\Access\Services\PlatformAuthorizationService;
use App\Modules\Access\Services\PlatformRoleService;
use App\Modules\Access\Services\PlatformStaffService;
use App\Modules\Identity\Enums\UserStatus;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Inertia\Response;

class PlatformStaffController extends Controller
{
    public function __construct(
        protected PlatformStaffService $staffService,
        protected PlatformRoleService $roleService,
        protected PlatformAuthorizationService $platformAuth,
    ) {}

    /**
     * Display a filtered listing of platform operators, RBAC roles, and security posture KPIs.
     */
    public function index(Request $request): Response|JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $search = $request->string('search')->trim()->toString();
        $statusFilter = $request->string('status', 'all')->trim()->toString();
        $roleFilter = $request->string('role', 'all')->trim()->toString();

        $statusFilter = in_array($statusFilter, ['all', 'active', 'suspended', 'pending_2fa'], true)
            ? $statusFilter
            : 'all';

        // Summary KPIs across all core operators (single eager-loaded query)
        $allOperatorSnapshot = User::query()
            ->whereHas('platformRoles')
            ->with(['platformRoles:id,slug', 'platformRoles.permissions:id,slug'])
            ->get(['id', 'status', 'email_verified_at', 'two_factor_secret', 'two_factor_confirmed_at']);

        $activeAdminIds = [];
        $activeOperatorsCount = 0;
        $suspendedOperatorsCount = 0;
        $pendingTwoFactorCount = 0;
        $unverifiedEmailCount = 0;

        foreach ($allOperatorSnapshot as $snapUser) {
            $isSuspended = $snapUser->platformRoles->every(fn (PlatformRole $r): bool => $r->pivot->suspended_at !== null);
            if ($isSuspended) {
                $suspendedOperatorsCount++;
            } else {
                $activeOperatorsCount++;
            }

            if ($snapUser->two_factor_secret === null || $snapUser->two_factor_confirmed_at === null) {
                $pendingTwoFactorCount++;
            }

            if ($snapUser->email_verified_at === null) {
                $unverifiedEmailCount++;
            }

            $hasManageCapability = ! $isSuspended
                && $snapUser->status === UserStatus::Active
                && $snapUser->platformRoles->contains(function (PlatformRole $r): bool {
                    return $r->pivot->suspended_at === null
                        && $r->permissions->contains(fn (Permission $p): bool => $p->slug === 'platform.staff.manage');
                });

            if ($hasManageCapability) {
                $activeAdminIds[] = $snapUser->id;
            }
        }

        $soleActiveAdminId = count($activeAdminIds) === 1 ? $activeAdminIds[0] : null;

        // Filtered paginated listing
        $query = User::query()
            ->whereHas('platformRoles')
            ->with(['platformRoles.permissions'])
            ->withCount('memberships')
            ->orderBy('name');

        if ($search !== '') {
            $like = '%'.strtolower($search).'%';
            $query->where(function ($q) use ($like): void {
                $q->whereRaw('LOWER(name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(email) LIKE ?', [$like]);
            });
        }

        if ($roleFilter !== '' && $roleFilter !== 'all') {
            $query->whereHas('platformRoles', fn ($q) => $q->where('slug', $roleFilter));
        }

        if ($statusFilter === 'active') {
            $query->whereHas('platformRoles', fn ($q) => $q->whereNull('platform_user_roles.suspended_at'));
        } elseif ($statusFilter === 'suspended') {
            $query->whereDoesntHave('platformRoles', fn ($q) => $q->whereNull('platform_user_roles.suspended_at'));
        } elseif ($statusFilter === 'pending_2fa') {
            $query->where(function ($q): void {
                $q->whereNull('two_factor_secret')
                    ->orWhereNull('two_factor_confirmed_at');
            });
        }

        $paginator = $query->paginate(20)->withQueryString();
        $operatorIds = $paginator->getCollection()->pluck('id')->all();

        // Batch-resolve active session counts & last activity without N+1 queries
        $sessionMetrics = [];
        $sessionTable = (string) config('session.table', 'sessions');
        if ($operatorIds !== [] && Schema::connection('central')->hasTable($sessionTable)) {
            $rows = DB::connection('central')
                ->table($sessionTable)
                ->select(
                    'user_id',
                    DB::raw('COUNT(*) as sessions_count'),
                    DB::raw('MAX(last_activity) as last_activity')
                )
                ->whereIn('user_id', $operatorIds)
                ->groupBy('user_id')
                ->get();

            foreach ($rows as $row) {
                $sessionMetrics[(int) $row->user_id] = [
                    'count' => (int) $row->sessions_count,
                    'last_activity' => is_numeric($row->last_activity) ? (int) $row->last_activity : null,
                ];
            }
        }

        $operators = $paginator->getCollection()->map(function (User $user) use ($sessionMetrics, $soleActiveAdminId, $actor): array {
            $isPlatformSuspended = $user->platformRoles->every(fn (PlatformRole $r): bool => $r->pivot->suspended_at !== null);
            $isSuperAdmin = $user->platformRoles->contains(fn (PlatformRole $r): bool => $r->slug === 'super_admin');
            $hasManageCapability = $user->platformRoles->contains(function (PlatformRole $r): bool {
                return $r->pivot->suspended_at === null
                    && $r->permissions->contains(fn (Permission $p): bool => $p->slug === 'platform.staff.manage');
            });

            $effectivePermissions = [];
            foreach ($user->platformRoles as $role) {
                if ($role->pivot->suspended_at !== null) {
                    continue;
                }

                foreach ($role->permissions as $permission) {
                    $effectivePermissions[$permission->slug] = [
                        'id' => $permission->id,
                        'name' => $permission->name,
                        'slug' => $permission->slug,
                    ];
                }
            }

            $metrics = $sessionMetrics[$user->id] ?? ['count' => 0, 'last_activity' => null];
            $lastActivityIso = $metrics['last_activity'] !== null
                ? Carbon::createFromTimestamp($metrics['last_activity'])->toIso8601String()
                : null;

            return [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'global_status' => $user->status->value,
                'is_platform_suspended' => $isPlatformSuspended,
                'is_super_admin' => $isSuperAdmin,
                'has_manage_capability' => $hasManageCapability,
                'is_last_active_admin' => $soleActiveAdminId !== null && $user->id === $soleActiveAdminId,
                'is_current_user' => $user->id === $actor->id,
                'email_verified_at' => $user->email_verified_at?->toIso8601String(),
                'two_factor_enabled' => $user->two_factor_secret !== null && $user->two_factor_confirmed_at !== null,
                'two_factor_confirmed_at' => $user->two_factor_confirmed_at?->toIso8601String(),
                'active_sessions_count' => $metrics['count'],
                'last_activity_at' => $lastActivityIso,
                'memberships_count' => (int) ($user->getAttribute('memberships_count') ?? 0),
                'effective_permissions' => array_values($effectivePermissions),
                'roles' => $user->platformRoles->map(fn (PlatformRole $r): array => [
                    'id' => $r->id,
                    'name' => $r->name,
                    'slug' => $r->slug,
                    'description' => $r->description ?? '',
                    'is_system' => $r->isSystem(),
                    'is_immutable' => $r->isImmutable(),
                    'assigned_at' => $this->formatPivotTimestamp($r->pivot->assigned_at),
                    'suspended_at' => $this->formatPivotTimestamp($r->pivot->suspended_at),
                    'permissions' => $r->permissions->map(fn (Permission $p): array => [
                        'id' => $p->id,
                        'name' => $p->name,
                        'slug' => $p->slug,
                    ])->values()->all(),
                ])->values()->all(),
            ];
        })->values()->all();

        $platformRoles = PlatformRole::with('permissions')
            ->withCount('users')
            ->orderByRaw("CASE WHEN slug = 'super_admin' THEN 0 ELSE 1 END")
            ->orderBy('name')
            ->get()
            ->map(fn (PlatformRole $role): array => [
                'id' => $role->id,
                'name' => $role->name,
                'slug' => $role->slug,
                'description' => $role->description ?? '',
                'is_system' => $role->isSystem(),
                'is_immutable' => $role->isImmutable(),
                'users_count' => (int) ($role->users_count ?? 0),
                'permissions' => $role->permissions->map(fn (Permission $p): array => [
                    'id' => $p->id,
                    'name' => $p->name,
                    'slug' => $p->slug,
                    'description' => $p->description,
                ])->values()->all(),
            ])
            ->values()
            ->all();

        $platformPermissions = Permission::query()
            ->where('scope', PermissionScope::Platform->value)
            ->orderBy('slug')
            ->get()
            ->map(fn (Permission $p): array => [
                'id' => $p->id,
                'name' => $p->name,
                'slug' => $p->slug,
                'description' => $p->description,
            ])
            ->values()
            ->all();

        $canManage = $this->platformAuth->can($actor, 'platform.staff.manage');
        $canManageRoles = $this->platformAuth->isSuperAdmin($actor);
        $actorPermissionSlugs = $this->platformAuth->permissions($actor);

        $summary = [
            'total_operators' => $allOperatorSnapshot->count(),
            'active_operators' => $activeOperatorsCount,
            'suspended_operators' => $suspendedOperatorsCount,
            'pending_two_factor' => $pendingTwoFactorCount,
            'unverified_email' => $unverifiedEmailCount,
            'active_admins' => count($activeAdminIds),
            'total_roles' => count($platformRoles),
        ];

        $pagination = [
            'current_page' => $paginator->currentPage(),
            'last_page' => $paginator->lastPage(),
            'per_page' => $paginator->perPage(),
            'total' => $paginator->total(),
            'from' => $paginator->firstItem(),
            'to' => $paginator->lastItem(),
        ];

        $filters = [
            'search' => $search,
            'status' => $statusFilter,
            'role' => $roleFilter === '' ? 'all' : $roleFilter,
        ];

        $payload = [
            'operators' => $operators,
            'platformRoles' => $platformRoles,
            'platformPermissions' => $platformPermissions,
            'summary' => $summary,
            'pagination' => $pagination,
            'filters' => $filters,
            'canManage' => $canManage,
            'canManageRoles' => $canManageRoles,
            'actorPermissionSlugs' => $actorPermissionSlugs,
        ];

        if ($request->wantsJson()) {
            return response()->json($payload);
        }

        return Inertia::render('platform/staff/index', $payload);
    }

    /**
     * Onboard a new or existing non-operator user into the Core Administrativo.
     */
    public function store(StorePlatformStaffRequest $request): RedirectResponse|JsonResponse
    {
        $validated = $request->validated();
        $email = (string) $validated['email'];
        $name = isset($validated['name']) && is_string($validated['name'])
            ? $validated['name']
            : explode('@', $email)[0];
        /** @var list<int> $roleIds */
        $roleIds = array_values(array_map('intval', $validated['role_ids']));

        $operator = $this->staffService->addOrUpdateOperator(
            email: $email,
            name: $name,
            roleIds: $roleIds,
            actor: $request->user(),
            ipAddress: $request->ip(),
            userAgent: $request->userAgent(),
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Operador incorporado al Core Administrativo y notificado por correo.',
                'user_id' => $operator->id,
            ], 201);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Operador incorporado exitosamente. Se envió su enlace de acceso por correo.',
        ]);

        return back();
    }

    /**
     * Update the assigned platform roles for an operator.
     */
    public function updateRoles(UpdatePlatformStaffRolesRequest $request, User $user): RedirectResponse|JsonResponse
    {
        $validated = $request->validated();
        /** @var list<int> $roleIds */
        $roleIds = array_values(array_map('intval', $validated['role_ids']));

        $this->staffService->updateRoles(
            user: $user,
            roleIds: $roleIds,
            actor: $request->user(),
            ipAddress: $request->ip(),
            userAgent: $request->userAgent(),
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Roles de plataforma actualizados.',
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Roles de plataforma actualizados exitosamente.',
        ]);

        return back();
    }

    /**
     * Toggle suspension of platform access for an operator with mandatory reason when suspending.
     */
    public function toggleSuspension(TogglePlatformStaffSuspensionRequest $request, User $user): RedirectResponse|JsonResponse
    {
        $validated = $request->validated();
        $reason = isset($validated['reason']) && is_string($validated['reason']) ? $validated['reason'] : null;

        $isCurrentlySuspended = $user->platformRoles()
            ->wherePivotNull('suspended_at')
            ->doesntExist();

        if ($isCurrentlySuspended) {
            $this->staffService->reactivateAccess(
                user: $user,
                actor: $request->user(),
                reason: $reason,
                ipAddress: $request->ip(),
                userAgent: $request->userAgent(),
            );
            $message = 'Acceso a plataforma reactivado.';
        } else {
            $this->staffService->suspendAccess(
                user: $user,
                actor: $request->user(),
                reason: $reason,
                ipAddress: $request->ip(),
                userAgent: $request->userAgent(),
            );
            $message = 'Acceso a plataforma suspendido y sesiones cerradas.';
        }

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => $message,
            ]);
        }

        Inertia::flash('toast', ['type' => 'success', 'message' => $message]);

        return back();
    }

    /**
     * Terminate all active web sessions and rotate remember token for an operator.
     */
    public function terminateSessions(TerminatePlatformStaffSessionsRequest $request, User $user): RedirectResponse|JsonResponse
    {
        $validated = $request->validated();
        $reason = isset($validated['reason']) && is_string($validated['reason']) ? $validated['reason'] : null;

        $count = $this->staffService->terminateSessions(
            user: $user,
            actor: $request->user(),
            reason: $reason,
            ipAddress: $request->ip(),
            userAgent: $request->userAgent(),
        );

        $message = "Se cerraron {$count} sesión(es) activa(s) y se rotó el token persistente del operador.";

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'terminated_sessions' => $count,
                'message' => $message,
            ]);
        }

        Inertia::flash('toast', ['type' => 'success', 'message' => $message]);

        return back();
    }

    /**
     * Resend an onboarding password-setup link to an active operator.
     */
    public function resendOnboarding(Request $request, User $user): RedirectResponse|JsonResponse
    {
        $this->staffService->resendOnboarding(
            user: $user,
            actor: $request->user(),
            ipAddress: $request->ip(),
            userAgent: $request->userAgent(),
        );

        $message = "Enlace de activación enviado nuevamente a {$user->email}.";

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => $message,
            ]);
        }

        Inertia::flash('toast', ['type' => 'success', 'message' => $message]);

        return back();
    }

    /**
     * Revoke platform access entirely from an operator without deleting their user or company memberships.
     */
    public function destroy(RevokePlatformStaffRequest $request, User $user): RedirectResponse|JsonResponse
    {
        $validated = $request->validated();

        $this->staffService->revokeAccess(
            user: $user,
            actor: $request->user(),
            reason: (string) $validated['reason'],
            ipAddress: $request->ip(),
            userAgent: $request->userAgent(),
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Acceso a plataforma revocado completamente.',
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Acceso de plataforma revocado y sesiones cerradas. Sus membresías empresariales se conservan.',
        ]);

        return back();
    }

    /**
     * Create a custom platform role scoped strictly to platform permissions.
     */
    public function storeRole(StorePlatformRoleRequest $request): RedirectResponse|JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $validated = $request->validated();
        /** @var list<int> $permissionIds */
        $permissionIds = array_values(array_map('intval', $validated['permission_ids']));

        $role = $this->roleService->createRole(
            name: (string) $validated['name'],
            slug: (string) $validated['slug'],
            description: isset($validated['description']) && is_string($validated['description']) ? $validated['description'] : null,
            permissionIds: $permissionIds,
            actor: $actor,
            ipAddress: $request->ip(),
            userAgent: $request->userAgent(),
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Rol del Core Administrativo creado exitosamente.',
                'role_id' => $role->id,
            ], 201);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Rol «{$role->name}» creado exitosamente.",
        ]);

        return back();
    }

    /**
     * Update an existing mutable platform role and its permissions.
     */
    public function updateRole(UpdatePlatformRoleRequest $request, PlatformRole $platformRole): RedirectResponse|JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $validated = $request->validated();
        /** @var list<int> $permissionIds */
        $permissionIds = array_values(array_map('intval', $validated['permission_ids']));

        $updated = $this->roleService->updateRole(
            role: $platformRole,
            name: (string) $validated['name'],
            description: isset($validated['description']) && is_string($validated['description']) ? $validated['description'] : null,
            permissionIds: $permissionIds,
            actor: $actor,
            ipAddress: $request->ip(),
            userAgent: $request->userAgent(),
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Rol del Core Administrativo actualizado.',
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Rol «{$updated->name}» actualizado exitosamente.",
        ]);

        return back();
    }

    /**
     * Delete a custom platform role with zero assigned operators.
     */
    public function destroyRole(Request $request, PlatformRole $platformRole): RedirectResponse|JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $this->roleService->deleteRole(
            role: $platformRole,
            actor: $actor,
            ipAddress: $request->ip(),
            userAgent: $request->userAgent(),
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Rol del Core Administrativo eliminado.',
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Rol personalizado eliminado del catálogo del Core.',
        ]);

        return back();
    }

    /**
     * Format pivot timestamp consistently whether retrieved as Carbon or raw string.
     */
    protected function formatPivotTimestamp(CarbonInterface|string|null $value): ?string
    {
        if ($value instanceof CarbonInterface) {
            return $value->toIso8601String();
        }

        return is_string($value) && $value !== '' ? $value : null;
    }
}
