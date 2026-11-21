<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Services\PlatformAuthorizationService;
use App\Modules\Companies\Models\Company;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Enums\LicenseValidityStatus;
use App\Modules\Licensing\Http\Requests\RenewLicenseRequest;
use App\Modules\Licensing\Http\Requests\StoreLicenseRequest;
use App\Modules\Licensing\Http\Requests\UpdateLicenseRequest;
use App\Modules\Licensing\Http\Requests\UpdateLicenseStatusRequest;
use App\Modules\Licensing\Http\Requests\UpdateModuleStatusRequest;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Licensing\Models\SubscriptionPlan;
use App\Modules\Licensing\Services\LicenseResolverService;
use App\Modules\Licensing\Services\PlatformLicenseService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class PlatformLicenseController extends Controller
{
    public function __construct(
        protected PlatformLicenseService $licenseService,
        protected LicenseResolverService $licenseResolver,
        protected PlatformAuthorizationService $platformAuth
    ) {}

    /**
     * Display the central catalog of company licenses and commercial SaaS modules.
     */
    public function index(Request $request): Response|JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $search = $request->string('search')->trim()->toString();
        $companySlug = $request->string('company', 'all')->trim()->toString();
        $adminStatus = $request->string('administrative_status', 'all')->toString();
        $validityFilter = $request->string('validity_status', 'all')->toString();

        $companies = Company::query()
            ->withCount([
                'memberships as active_members_count' => fn ($q) => $q->where('status', MembershipStatus::Active),
                'invitations as pending_invitations_count' => fn ($q) => $q->where('status', 'pending')->where('expires_at', '>', now()),
            ])
            ->orderBy('legal_name')
            ->get();

        $companyMap = $companies->keyBy('id');

        $licenseQuery = License::query()
            ->with(['company', 'modules'])
            ->orderByDesc('starts_at')
            ->orderByDesc('id');

        if ($search !== '') {
            $like = '%'.strtolower($search).'%';
            $licenseQuery->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(license_key) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(plan_name) LIKE ?', [$like])
                    ->orWhereHas('company', function ($cq) use ($like) {
                        $cq->whereRaw('LOWER(legal_name) LIKE ?', [$like])
                            ->orWhereRaw('LOWER(COALESCE(trade_name, \'\')) LIKE ?', [$like])
                            ->orWhereRaw('LOWER(tax_id) LIKE ?', [$like])
                            ->orWhereRaw('LOWER(slug) LIKE ?', [$like]);
                    });
            });
        }

        if ($companySlug !== '' && $companySlug !== 'all') {
            $licenseQuery->whereHas('company', fn ($cq) => $cq->where('slug', $companySlug));
        }

        if ($adminStatus !== 'all') {
            $licenseQuery->where('administrative_status', $adminStatus);
        }

        $allLicenses = $licenseQuery->get()->map(function (License $license) use ($companyMap) {
            $validityStatus = $this->licenseResolver->resolveLicenseValidityAt($license);
            /** @var Company|null $companyWithCounts */
            $companyWithCounts = $companyMap->get($license->company_id) ?? $license->company;

            $activeMembers = (int) ($companyWithCounts->active_members_count ?? 0);
            $pendingInvites = (int) ($companyWithCounts->pending_invitations_count ?? 0);

            return [
                'id' => $license->id,
                'company_id' => $license->company_id,
                'subscription_plan_id' => $license->subscription_plan_id,
                'license_key' => $license->license_key,
                'plan_name' => $license->plan_name,
                'billing_cycle' => $license->billing_cycle->value,
                'currency_code' => $license->currency_code,
                'price' => (float) $license->price,
                'discount_amount' => (float) $license->discount_amount,
                'net_price' => $license->netPrice(),
                'mrr_equivalent' => $license->mrrEquivalent(),
                'administrative_status' => $license->administrative_status->value,
                'validity_status' => $validityStatus->value,
                'is_read_only' => $validityStatus === LicenseValidityStatus::GracePeriod,
                'is_indefinite' => $license->isIndefinite(),
                'starts_at' => $license->starts_at->toIso8601String(),
                'expires_at' => $license->expires_at?->toIso8601String(),
                'grace_period_days' => $license->grace_period_days,
                'effective_ends_at' => $license->effectiveEndsAt()?->toIso8601String(),
                'max_users' => $license->max_users,
                'max_branches' => $license->max_branches,
                'notes' => $license->notes,
                'company' => $companyWithCounts ? [
                    'id' => $companyWithCounts->id,
                    'legal_name' => $companyWithCounts->legal_name,
                    'trade_name' => $companyWithCounts->trade_name,
                    'slug' => $companyWithCounts->slug,
                    'tax_id_type' => $companyWithCounts->tax_id_type,
                    'tax_id' => $companyWithCounts->tax_id,
                    'administrative_status' => $companyWithCounts->administrative_status->value,
                    'active_members_count' => $activeMembers,
                    'pending_invitations_count' => $pendingInvites,
                    'occupied_seats' => $activeMembers + $pendingInvites,
                ] : null,
                'modules' => $license->modules->map(fn (Module $module) => [
                    'id' => $module->id,
                    'name' => $module->name,
                    'slug' => $module->slug,
                    'is_core' => $module->is_core,
                    'status' => $module->status,
                ])->values(),
                'module_ids' => $license->modules->pluck('id')->map(fn ($id): int => (int) $id)->values()->all(),
                'created_at' => $license->created_at?->toIso8601String(),
            ];
        });

        if ($validityFilter !== 'all') {
            $allLicenses = $allLicenses
                ->filter(fn (array $item): bool => $item['validity_status'] === $validityFilter)
                ->values();
        }

        $companiesSummary = $companies->map(function (Company $company) {
            $effective = $this->licenseResolver->resolveEffectiveLicense($company);
            $activeMembers = (int) ($company->active_members_count ?? 0);
            $pendingInvites = (int) ($company->pending_invitations_count ?? 0);

            return [
                'id' => $company->id,
                'legal_name' => $company->legal_name,
                'trade_name' => $company->trade_name,
                'slug' => $company->slug,
                'tax_id_type' => $company->tax_id_type,
                'tax_id' => $company->tax_id,
                'administrative_status' => $company->administrative_status->value,
                'occupied_seats' => $activeMembers + $pendingInvites,
                'effective_license' => [
                    'validity_status' => $effective->validityStatus->value,
                    'license_id' => $effective->license?->id,
                    'license_key' => $effective->license?->license_key,
                    'plan_name' => $effective->license?->plan_name,
                    'expires_at' => $effective->license?->expires_at?->toIso8601String(),
                    'effective_ends_at' => $effective->license?->effectiveEndsAt()?->toIso8601String(),
                    'grace_period_days' => $effective->license?->grace_period_days,
                    'max_users' => $effective->license?->max_users,
                    'max_branches' => $effective->license?->max_branches,
                    'enabled_modules' => $effective->enabledModuleSlugs,
                ],
            ];
        })->values();

        $modulesCatalog = Module::query()
            ->with(['dependencies', 'dependents', 'permissions'])
            ->withCount('licenses')
            ->orderByDesc('is_core')
            ->orderBy('id')
            ->get()
            ->map(fn (Module $module) => [
                'id' => $module->id,
                'name' => $module->name,
                'slug' => $module->slug,
                'description' => $module->description,
                'is_core' => $module->is_core,
                'status' => $module->status,
                'licenses_count' => (int) ($module->licenses_count ?? 0),
                'dependencies' => $module->dependencies->map(fn (Module $dep) => [
                    'id' => $dep->id,
                    'name' => $dep->name,
                    'slug' => $dep->slug,
                ])->values(),
                'dependents' => $module->dependents->map(fn (Module $dep) => [
                    'id' => $dep->id,
                    'name' => $dep->name,
                    'slug' => $dep->slug,
                    'status' => $dep->status,
                ])->values(),
                'permissions' => $module->permissions->map(fn (Permission $perm) => [
                    'id' => $perm->id,
                    'name' => $perm->name,
                    'slug' => $perm->slug,
                    'description' => $perm->description,
                ])->values(),
            ]);

        $stats = [
            'total_licenses' => License::count(),
            'active_licenses' => $allLicenses->where('validity_status', LicenseValidityStatus::Active->value)->count(),
            'grace_period_licenses' => $allLicenses->where('validity_status', LicenseValidityStatus::GracePeriod->value)->count(),
            'expired_or_suspended' => $allLicenses->whereIn('validity_status', [
                LicenseValidityStatus::Expired->value,
                LicenseValidityStatus::None->value,
            ])->count(),
            'active_modules' => Module::where('status', 'active')->count(),
            'total_modules' => Module::count(),
        ];

        $can = [
            'manage_licenses' => $this->platformAuth->can($actor, 'platform.licenses.manage'),
            'manage_modules' => $this->platformAuth->can($actor, 'platform.modules.manage'),
            'view_companies' => $this->platformAuth->can($actor, 'platform.companies.view'),
        ];

        $subscriptionPlans = SubscriptionPlan::query()
            ->with('modules')
            ->where('is_active', true)
            ->orderBy('price')
            ->get()
            ->map(fn (SubscriptionPlan $plan) => [
                'id' => $plan->id,
                'name' => $plan->name,
                'code' => $plan->code,
                'billing_cycle' => $plan->billing_cycle->value,
                'currency_code' => $plan->currency_code,
                'price' => (float) $plan->price,
                'default_max_users' => $plan->default_max_users,
                'default_max_branches' => $plan->default_max_branches,
                'default_grace_days' => $plan->default_grace_days,
                'module_ids' => $plan->modules->pluck('id')->map(fn ($id): int => (int) $id)->values()->all(),
            ]);

        $payload = [
            'status' => 'ok',
            'message' => 'Gestión central de licencias.',
            'licenses' => $allLicenses,
            'companies' => $companiesSummary,
            'modulesCatalog' => $modulesCatalog,
            'subscriptionPlans' => $subscriptionPlans,
            'stats' => $stats,
            'filters' => [
                'search' => $search,
                'company' => $companySlug === '' ? 'all' : $companySlug,
                'administrative_status' => $adminStatus,
                'validity_status' => $validityFilter,
            ],
            'can' => $can,
        ];

        if ($request->wantsJson()) {
            return response()->json($payload);
        }

        return Inertia::render('platform/licenses/index', $payload);
    }

    /**
     * Issue a new license for a company.
     */
    public function store(StoreLicenseRequest $request): RedirectResponse|JsonResponse
    {
        /** @var array{
         *     company_id: int,
         *     license_key?: string|null,
         *     plan_name: string,
         *     administrative_status?: string|null,
         *     starts_at: string,
         *     expires_at?: string|null,
         *     grace_period_days?: int|null,
         *     max_users?: int|null,
         *     max_branches?: int|null,
         *     notes?: string|null,
         *     module_ids?: array<int, int|string>
         * } $validated
         */
        $validated = $request->validated();

        /** @var Company $company */
        $company = Company::findOrFail($validated['company_id']);

        $license = $this->licenseService->issueLicense(
            company: $company,
            data: $validated,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Licencia emitida centralmente.',
                'license' => [
                    'id' => $license->id,
                    'company_id' => $license->company_id,
                    'license_key' => $license->license_key,
                    'plan_name' => $license->plan_name,
                    'administrative_status' => $license->administrative_status->value,
                    'starts_at' => $license->starts_at->toIso8601String(),
                    'expires_at' => $license->expires_at?->toIso8601String(),
                    'grace_period_days' => $license->grace_period_days,
                    'effective_ends_at' => $license->effectiveEndsAt()?->toIso8601String(),
                ],
            ], 201);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Licencia [{$license->license_key}] emitida exitosamente para [{$company->legal_name}].",
        ]);

        return back();
    }

    /**
     * Renew a license for a company, adjusting grace period of previous license if applicable.
     */
    public function renew(RenewLicenseRequest $request): RedirectResponse|JsonResponse
    {
        /** @var array{
         *     company_id: int,
         *     license_key?: string|null,
         *     plan_name?: string|null,
         *     starts_at?: string|null,
         *     expires_at?: string|null,
         *     grace_period_days?: int|null,
         *     max_users?: int|null,
         *     max_branches?: int|null,
         *     notes?: string|null,
         *     module_ids?: array<int, int|string>
         * } $validated
         */
        $validated = $request->validated();

        /** @var Company $company */
        $company = Company::findOrFail($validated['company_id']);

        $license = $this->licenseService->renewLicense(
            company: $company,
            data: $validated,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Licencia renovada centralmente.',
                'license' => [
                    'id' => $license->id,
                    'company_id' => $license->company_id,
                    'license_key' => $license->license_key,
                    'plan_name' => $license->plan_name,
                    'administrative_status' => $license->administrative_status->value,
                    'starts_at' => $license->starts_at->toIso8601String(),
                    'expires_at' => $license->expires_at?->toIso8601String(),
                    'grace_period_days' => $license->grace_period_days,
                    'effective_ends_at' => $license->effectiveEndsAt()?->toIso8601String(),
                ],
            ], 201);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Contrato renovado exitosamente con nueva licencia [{$license->license_key}] para [{$company->legal_name}].",
        ]);

        return back();
    }

    /**
     * Update an existing license's parameters and modules.
     */
    public function update(UpdateLicenseRequest $request, License $license): RedirectResponse|JsonResponse
    {
        /** @var array{
         *     plan_name: string,
         *     starts_at: string,
         *     expires_at?: string|null,
         *     grace_period_days: int,
         *     max_users: int,
         *     max_branches: int,
         *     notes?: string|null,
         *     module_ids?: array<int, int|string>
         * } $validated
         */
        $validated = $request->validated();

        $updated = $this->licenseService->updateLicense(
            license: $license,
            data: $validated,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Licencia actualizada exitosamente.',
                'license' => [
                    'id' => $updated->id,
                    'license_key' => $updated->license_key,
                    'plan_name' => $updated->plan_name,
                    'expires_at' => $updated->expires_at?->toIso8601String(),
                    'grace_period_days' => $updated->grace_period_days,
                    'effective_ends_at' => $updated->effectiveEndsAt()?->toIso8601String(),
                    'max_users' => $updated->max_users,
                    'max_branches' => $updated->max_branches,
                ],
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Licencia [{$updated->license_key}] actualizada exitosamente.",
        ]);

        return back();
    }

    /**
     * Update the administrative status of a license (Active, Suspended, Cancelled, Draft).
     */
    public function updateStatus(UpdateLicenseStatusRequest $request, License $license): RedirectResponse|JsonResponse
    {
        $status = LicenseAdministrativeStatus::from((string) $request->validated('administrative_status'));

        $updated = $this->licenseService->changeStatus(
            license: $license,
            status: $status,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Estado administrativo de la licencia actualizado.',
                'administrative_status' => $updated->administrative_status->value,
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Estado de la licencia [{$updated->license_key}] cambiado a [{$updated->administrative_status->value}].",
        ]);

        return back();
    }

    /**
     * Update the global status of a commercial module in the central SaaS catalog.
     */
    public function updateModuleStatus(UpdateModuleStatusRequest $request, Module $module): RedirectResponse|JsonResponse
    {
        $status = (string) $request->validated('status');

        $updated = $this->licenseService->updateModuleStatus(
            module: $module,
            status: $status,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Estado del módulo en el catálogo SaaS actualizado.',
                'module' => [
                    'id' => $updated->id,
                    'slug' => $updated->slug,
                    'status' => $updated->status,
                ],
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Módulo [{$updated->name}] actualizado a estado [{$updated->status}].",
        ]);

        return back();
    }
}
