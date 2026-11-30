<?php

namespace App\Http\Controllers\Company;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Services\CompanyRoleService;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Support\InputSanitizer;
use App\Modules\Licensing\Enums\LicenseValidityStatus;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CompanyRoleController extends Controller
{
    public function __construct(
        protected CompanyRoleService $roleService
    ) {}

    /**
     * Display a listing of roles for the company and catalog of company permissions.
     */
    public function index(Request $request): Response|JsonResponse
    {
        /** @var CompanyContext $context */
        $context = $request->attributes->get('company_context');
        $company = $context->company;
        $enabledModules = $context->enabledModuleSlugs;
        $actorPermissions = $context->effectivePermissionSlugs;
        $isOwner = (bool) $context->membership->is_owner;

        $roles = $this->roleService->listRoles($company)->map(fn (CompanyRole $r) => [
            'id' => $r->id,
            'name' => $r->name,
            'slug' => $r->slug,
            'description' => $r->description,
            'is_system' => $r->is_system,
            'members_count' => $r->memberships->count(),
            'permissions' => $r->permissions->map(fn ($p) => [
                'id' => $p->id,
                'name' => $p->name,
                'slug' => $p->slug,
            ]),
        ]);

        $availablePermissions = Permission::where('scope', PermissionScope::Company)
            ->with('module')
            ->orderBy('name')
            ->get()
            ->map(function (Permission $p) use ($enabledModules, $actorPermissions, $isOwner): array {
                $module = $p->module;
                $moduleSlug = $module !== null ? $module->slug : 'core_commercial';
                $isModuleEnabled = $module === null || in_array($moduleSlug, $enabledModules, true);
                $canDelegate = in_array($p->slug, $actorPermissions, true)
                    && ($p->slug !== 'commercial.ownership.transfer' || $isOwner);

                return [
                    'id' => $p->id,
                    'name' => $p->name,
                    'slug' => $p->slug,
                    'description' => $p->description,
                    'module_slug' => $moduleSlug,
                    'module_name' => $module !== null ? $module->name : 'Núcleo Comercial',
                    'is_module_enabled' => $isModuleEnabled,
                    'can_delegate' => $canDelegate,
                ];
            });

        $permissions = [
            'can_create' => $context->hasPermission('commercial.roles.create'),
            'can_update' => $context->hasPermission('commercial.roles.update'),
            'can_delete' => $context->hasPermission('commercial.roles.delete'),
            'is_expired' => $context->effectiveLicense->validityStatus === LicenseValidityStatus::Expired,
        ];

        if ($request->wantsJson()) {
            return response()->json([
                'roles' => $roles,
                'availablePermissions' => $availablePermissions,
                'permissions' => $permissions,
            ]);
        }

        return Inertia::render('company/roles/index', [
            'company' => [
                'name' => $company->legal_name,
                'slug' => $company->slug,
            ],
            'roles' => $roles,
            'availablePermissions' => $availablePermissions,
            'permissions' => $permissions,
        ]);
    }

    /**
     * Store a newly created custom role for the company.
     */
    public function store(Request $request): RedirectResponse|JsonResponse
    {
        /** @var CompanyContext $context */
        $context = $request->attributes->get('company_context');
        $company = $context->company;

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'slug' => ['required', 'string', 'max:50', 'alpha_dash'],
            'description' => ['nullable', 'string', 'max:255'],
            'permission_ids' => ['required', 'array'],
            'permission_ids.*' => ['integer', 'exists:permissions,id'],
        ]);

        $name = InputSanitizer::cleanText($validated['name']) ?? $validated['name'];
        $description = isset($validated['description']) && is_string($validated['description'])
            ? InputSanitizer::cleanText($validated['description'])
            : null;

        $role = $this->roleService->createRole(
            company: $company,
            name: $name,
            slug: strtolower(trim($validated['slug'])),
            description: $description,
            permissionIds: $validated['permission_ids'],
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Rol personalizado creado exitosamente.',
                'role_id' => $role->id,
            ], 201);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Rol personalizado creado exitosamente.',
        ]);

        return back();
    }

    /**
     * Update an existing custom company role.
     */
    public function update(Request $request, Company $company, CompanyRole $role): RedirectResponse|JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:255'],
            'permission_ids' => ['required', 'array'],
            'permission_ids.*' => ['integer', 'exists:permissions,id'],
        ]);

        $name = InputSanitizer::cleanText($validated['name']) ?? $validated['name'];
        $description = isset($validated['description']) && is_string($validated['description'])
            ? InputSanitizer::cleanText($validated['description'])
            : null;

        $this->roleService->updateRole(
            company: $company,
            role: $role,
            name: $name,
            description: $description,
            permissionIds: $validated['permission_ids'],
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Rol actualizado exitosamente.',
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Rol actualizado exitosamente.',
        ]);

        return back();
    }

    /**
     * Remove a custom company role.
     */
    public function destroy(Request $request, Company $company, CompanyRole $role): RedirectResponse|JsonResponse
    {
        $this->roleService->deleteRole($company, $role, $request->user());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Rol eliminado exitosamente.',
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Rol eliminado exitosamente.',
        ]);

        return back();
    }
}
