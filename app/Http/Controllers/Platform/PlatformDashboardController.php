<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Services\PlatformAuthorizationService;
use App\Modules\Access\Services\PrivilegeService;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Enums\UserStatus;
use App\Modules\Identity\Models\Membership;
use App\Modules\Licensing\Enums\InvoiceStatus;
use App\Modules\Licensing\Enums\LicenseValidityStatus;
use App\Modules\Licensing\Models\Module;
use App\Modules\Licensing\Models\PlatformInvoice;
use App\Modules\Licensing\Services\LicenseResolverService;
use App\Modules\Licensing\Services\PlatformBillingService;
use App\Modules\Licensing\Services\PlatformDunningService;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class PlatformDashboardController extends Controller
{
    public function __construct(
        protected LicenseResolverService $licenseResolver,
        protected PlatformAuthorizationService $platformAuth,
        protected PlatformBillingService $billingService,
        protected PrivilegeService $privilegeService,
    ) {}

    /**
     * Render the adaptive Executive SaaS Dashboard (for SaaS operators)
     * and/or Commercial Company Selector (for commercial members).
     */
    public function index(Request $request): Response|RedirectResponse|JsonResponse
    {
        $user = $request->user();
        if (! $user instanceof User) {
            return redirect()->route('login');
        }

        $allMemberships = $user->memberships()
            ->whereIn('status', [MembershipStatus::Active->value, MembershipStatus::Suspended->value])
            ->with([
                'company.licenses.modules',
                'company.databaseConnection',
                'roles.permissions',
            ])
            ->get();

        /** @var array<string, string> $moduleNamesBySlug */
        $moduleNamesBySlug = Module::query()->pluck('name', 'slug')->all();

        $userHasConfirmed2fa = $user->hasEnabledTwoFactorAuthentication()
            && $user->two_factor_confirmed_at !== null;

        $activeItems = collect();
        $restrictedRaw = collect();

        foreach ($allMemberships as $membership) {
            $company = $membership->company;
            if (
                $membership->status === MembershipStatus::Active
                && $company->administrative_status === CompanyStatus::Active
            ) {
                $activeItems->push($membership);
            } else {
                $restrictedRaw->push($membership);
            }
        }

        $memberships = $activeItems
            ->sortBy(
                fn (Membership $m): string => mb_strtolower($m->company->trade_name ?: $m->company->legal_name),
                SORT_NATURAL
            )
            ->map(function (Membership $membership) use ($moduleNamesBySlug, $userHasConfirmed2fa): array {
                $company = $membership->company;
                $licenseResult = $this->licenseResolver->resolveEffectiveLicense($company);
                $isProvisioned = $company->technical_provisioning_status === ProvisioningStatus::Ready
                    && $company->databaseConnection !== null;

                $enabledModuleNames = array_map(
                    static fn (string $slug): string => $moduleNamesBySlug[$slug] ?? $slug,
                    $licenseResult->enabledModuleSlugs
                );

                return [
                    'id' => $membership->id,
                    'is_owner' => (bool) $membership->is_owner,
                    'requires_two_factor_setup' => ! $userHasConfirmed2fa && $this->isMembershipPrivileged($membership),
                    'company' => [
                        'id' => $company->id,
                        'legal_name' => $company->legal_name,
                        'trade_name' => $company->trade_name,
                        'slug' => $company->slug,
                        'country_code' => $company->country_code,
                        'tax_id_type' => $company->tax_id_type,
                        'tax_id' => $company->tax_id,
                        'logo_url' => $company->logoUrl(),
                        'provisioning_status' => $company->technical_provisioning_status->value,
                        'is_provisioned' => $isProvisioned,
                    ],
                    'roles' => $membership->roles->map(fn (CompanyRole $r): array => [
                        'id' => $r->id,
                        'name' => $r->name,
                        'slug' => $r->slug,
                    ])->values()->all(),
                    'license' => [
                        'status' => $licenseResult->validityStatus->value,
                        'is_read_only' => $licenseResult->isReadOnly,
                        'enabled_modules' => $licenseResult->enabledModuleSlugs,
                        'enabled_module_names' => $enabledModuleNames,
                        'plan_name' => $licenseResult->license?->plan_name,
                        'expires_at' => $licenseResult->license?->expires_at?->toIso8601String(),
                        'effective_ends_at' => $licenseResult->license?->effectiveEndsAt()?->toIso8601String(),
                    ],
                ];
            })
            ->values();

        // Batch-resolve oldest payable B2B invoice ONLY for companies suspended where current user is owner
        $ownerSuspendedCompanyIds = $restrictedRaw
            ->filter(
                fn (Membership $m): bool => $m->is_owner
                    && $m->status === MembershipStatus::Active
                    && $m->company->administrative_status === CompanyStatus::Suspended
            )
            ->pluck('company_id')
            ->unique()
            ->values()
            ->all();

        /** @var array<int, PlatformInvoice> $openInvoiceByCompanyId */
        $openInvoiceByCompanyId = [];
        if ($ownerSuspendedCompanyIds !== []) {
            $openInvoices = PlatformInvoice::query()
                ->whereIn('company_id', $ownerSuspendedCompanyIds)
                ->whereIn('status', [InvoiceStatus::Pending->value, InvoiceStatus::Overdue->value])
                ->whereNotNull('payment_token')
                ->orderBy('due_at')
                ->orderBy('id')
                ->get();

            foreach ($openInvoices as $openInvoice) {
                if (! isset($openInvoiceByCompanyId[$openInvoice->company_id])) {
                    $openInvoiceByCompanyId[$openInvoice->company_id] = $openInvoice;
                }
            }
        }

        $restrictedMemberships = $restrictedRaw
            ->sortBy(
                fn (Membership $m): string => mb_strtolower($m->company->trade_name ?: $m->company->legal_name),
                SORT_NATURAL
            )
            ->map(function (Membership $membership) use ($openInvoiceByCompanyId): array {
                $company = $membership->company;
                $restriction = $this->resolveRestriction($membership, $company);

                $isOwnerAndCompanySuspended = $membership->is_owner
                    && $membership->status === MembershipStatus::Active
                    && $company->administrative_status === CompanyStatus::Suspended;

                $payableInvoice = $isOwnerAndCompanySuspended
                    ? ($openInvoiceByCompanyId[$company->id] ?? null)
                    : null;

                return [
                    'id' => $membership->id,
                    'is_owner' => (bool) $membership->is_owner,
                    'restriction_type' => $restriction['type'],
                    'restriction_reason' => $restriction['reason'],
                    'company' => [
                        'id' => $company->id,
                        'legal_name' => $company->legal_name,
                        'trade_name' => $company->trade_name,
                        'slug' => $company->slug,
                        'country_code' => $company->country_code,
                        'tax_id_type' => $company->tax_id_type,
                        'tax_id' => $company->tax_id,
                        'logo_url' => $company->logoUrl(),
                    ],
                    'roles' => $membership->roles->map(fn (CompanyRole $r): array => [
                        'id' => $r->id,
                        'name' => $r->name,
                        'slug' => $r->slug,
                    ])->values()->all(),
                    'checkout_url' => $payableInvoice !== null && is_string($payableInvoice->payment_token)
                        ? url("/pay/{$payableInvoice->payment_token}")
                        : null,
                    'pending_invoice_number' => $payableInvoice?->invoice_number,
                    'pending_invoice_amount' => $payableInvoice !== null ? (float) $payableInvoice->total_amount : null,
                    'pending_invoice_currency' => $payableInvoice?->currency_code,
                ];
            })
            ->values();

        $canAccessPlatform = $this->platformAuth->isOperator($user);
        $saasOverview = $canAccessPlatform ? $this->buildSaasOverview() : null;

        $payload = [
            'memberships' => $memberships,
            'restrictedMemberships' => $restrictedMemberships,
            'canAccessPlatform' => $canAccessPlatform,
            'saasOverview' => $saasOverview,
        ];

        if ($request->wantsJson()) {
            return response()->json($payload);
        }

        return Inertia::render('dashboard', $payload);
    }

    /**
     * Determine in memory whether an eager-loaded membership grants privileged commercial authority.
     */
    protected function isMembershipPrivileged(Membership $membership): bool
    {
        if ($membership->is_owner) {
            return true;
        }

        foreach ($membership->roles as $role) {
            foreach ($role->permissions as $permission) {
                /** @var Permission $permission */
                if (in_array($permission->slug, $this->privilegeService::PRIVILEGED_COMPANY_PERMISSIONS, true)) {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * Classify access restriction reason without exposing internal admin notes to non-owners.
     *
     * @return array{type: string, reason: string}
     */
    protected function resolveRestriction(Membership $membership, Company $company): array
    {
        if ($membership->status === MembershipStatus::Suspended) {
            return [
                'type' => 'membership_suspended',
                'reason' => 'Tu acceso como miembro en esta empresa se encuentra suspendido temporalmente.',
            ];
        }

        if ($company->administrative_status === CompanyStatus::Suspended) {
            if (str_starts_with((string) $company->status_reason, PlatformDunningService::DUNNING_REASON_PREFIX)) {
                return [
                    'type' => 'company_suspended_dunning',
                    'reason' => 'Suspensión temporal automática por comprobante B2B vencido fuera del periodo de gracia.',
                ];
            }

            return [
                'type' => 'company_suspended',
                'reason' => 'Esta empresa se encuentra suspendida administrativamente en la plataforma.',
            ];
        }

        if ($company->administrative_status === CompanyStatus::Pending) {
            return [
                'type' => 'company_pending',
                'reason' => 'La activación comercial de esta empresa aún se encuentra pendiente.',
            ];
        }

        return [
            'type' => 'company_cancelled',
            'reason' => 'Esta empresa ha sido cancelada o dada de baja en la plataforma.',
        ];
    }

    /**
     * Build the consolidated Executive SaaS Overview from the central database.
     *
     * @return array<string, mixed>
     */
    protected function buildSaasOverview(): array
    {
        $financial = $this->billingService->calculateFinancialSummary();

        $companies = Company::query()
            ->with(['databaseConnection', 'licenses.modules'])
            ->orderBy('legal_name')
            ->get();

        $companiesTotal = $companies->count();
        $companiesActive = $companies->where('administrative_status', CompanyStatus::Active)->count();
        $companiesSuspended = $companies->where('administrative_status', CompanyStatus::Suspended)->count();
        $companiesPending = $companies->where('administrative_status', CompanyStatus::Pending)->count();

        $licensesActive = 0;
        $licensesGracePeriod = 0;
        $licensesExpiring30d = 0;
        $licensesExpiredOrNone = 0;

        $tenantsReady = 0;
        $tenantsPending = 0;
        $tenantsFailed = 0;

        /** @var array<string, int> $moduleCountsBySlug */
        $moduleCountsBySlug = [];

        /** @var list<array<string, mixed>> $actionAlerts */
        $actionAlerts = [];

        $now = now();

        foreach ($companies as $company) {
            // 1. Evaluate effective license
            $effective = $this->licenseResolver->resolveEffectiveLicense($company, $now);
            $validity = $effective->validityStatus;

            if ($validity === LicenseValidityStatus::Active) {
                $licensesActive++;
            } elseif ($validity === LicenseValidityStatus::GracePeriod) {
                $licensesGracePeriod++;
            } else {
                $licensesExpiredOrNone++;
            }

            if ($effective->hasCommercialAccess()) {
                foreach ($effective->enabledModuleSlugs as $slug) {
                    $moduleCountsBySlug[$slug] = ($moduleCountsBySlug[$slug] ?? 0) + 1;
                }
            }

            // Check grace period alert
            if ($validity === LicenseValidityStatus::GracePeriod && $effective->license !== null) {
                $effectiveEnd = $effective->license->effectiveEndsAt();
                $actionAlerts[] = [
                    'type' => 'grace_period',
                    'severity' => 'warning',
                    'title' => "Licencia en Periodo de Gracia (Solo Lectura): {$company->legal_name}",
                    'description' => sprintf(
                        'Plan %s (%s). Fin de gracia: %s.',
                        $effective->license->plan_name,
                        $effective->license->license_key,
                        $effectiveEnd ? $effectiveEnd->format('d/m/Y') : 'N/A'
                    ),
                    'company_slug' => $company->slug,
                    'action_label' => 'Renovar Contrato',
                    'action_href' => "/platform/licenses?company={$company->slug}",
                ];
            }

            // Check expiring within 30 days alert
            if (
                $validity === LicenseValidityStatus::Active
                && $effective->license !== null
                && $effective->license->expires_at !== null
            ) {
                $daysRemaining = (int) ceil($now->diffInSeconds($effective->license->expires_at, false) / 86400);
                if ($daysRemaining >= 0 && $daysRemaining <= 30) {
                    $licensesExpiring30d++;
                    $actionAlerts[] = [
                        'type' => 'expiring_soon',
                        'severity' => 'info',
                        'title' => "Contrato próximo a vencer en {$daysRemaining} día(s): {$company->legal_name}",
                        'description' => sprintf(
                            'Plan %s vence el %s.',
                            $effective->license->plan_name,
                            $effective->license->expires_at->format('d/m/Y')
                        ),
                        'company_slug' => $company->slug,
                        'action_label' => 'Programar Renovación',
                        'action_href' => "/platform/licenses?company={$company->slug}",
                    ];
                }
            }

            // 2. Evaluate PostgreSQL tenant database provisioning status
            $provStatus = $company->technical_provisioning_status;
            $connection = $company->databaseConnection;

            if ($provStatus === ProvisioningStatus::Ready) {
                $tenantsReady++;
            } elseif ($provStatus === ProvisioningStatus::Failed) {
                $tenantsFailed++;
                $actionAlerts[] = [
                    'type' => 'tenant_failed',
                    'severity' => 'critical',
                    'title' => "Fallo de aprovisionamiento PostgreSQL: {$company->legal_name}",
                    'description' => $connection ? "Error en base {$connection->database}." : 'Error durante la creación de base comercial.',
                    'company_slug' => $company->slug,
                    'action_label' => 'Reintentar en Empresas',
                    'action_href' => "/platform/companies?search={$company->slug}",
                ];
            } else {
                $tenantsPending++;
                if ($company->administrative_status === CompanyStatus::Active) {
                    $actionAlerts[] = [
                        'type' => 'tenant_unprovisioned',
                        'severity' => 'warning',
                        'title' => "Base PostgreSQL sin aprovisionar: {$company->legal_name}",
                        'description' => 'La empresa se encuentra activa pero aún no tiene base de datos comercial aislada lista.',
                        'company_slug' => $company->slug,
                        'action_label' => 'Aprovisionar Base',
                        'action_href' => "/platform/companies?search={$company->slug}",
                    ];
                }
            }
        }

        // Overdue B2B invoices alerts
        $overdueInvoices = PlatformInvoice::query()
            ->with('company')
            ->where(function ($q) use ($now) {
                $q->where('status', InvoiceStatus::Overdue)
                    ->orWhere(function ($sq) use ($now) {
                        $sq->where('status', InvoiceStatus::Pending)
                            ->whereDate('due_at', '<', $now->toDateString());
                    });
            })
            ->orderBy('due_at')
            ->limit(5)
            ->get();

        foreach ($overdueInvoices as $inv) {
            $companyName = $inv->company->legal_name ?? 'Empresa';
            $actionAlerts[] = [
                'type' => 'invoice_overdue',
                'severity' => 'critical',
                'title' => "Factura B2B Vencida ({$inv->invoice_number}): {$companyName}",
                'description' => sprintf(
                    'Importe pendiente: %s %.2f · Venció el %s (%s).',
                    $inv->currency_code,
                    (float) $inv->total_amount,
                    $inv->due_at->format('d/m/Y'),
                    $inv->concept
                ),
                'company_slug' => $inv->company?->slug,
                'action_label' => 'Registrar Cobro',
                'action_href' => "/platform/billing?status=overdue&search={$inv->invoice_number}",
            ];
        }

        $operationalDenominator = max(1, $licensesActive + $licensesGracePeriod);
        $moduleAdoption = Module::query()
            ->where('status', 'active')
            ->orderByDesc('is_core')
            ->orderBy('id')
            ->get()
            ->map(function (Module $module) use ($moduleCountsBySlug, $operationalDenominator) {
                $count = $moduleCountsBySlug[$module->slug] ?? 0;

                return [
                    'id' => $module->id,
                    'name' => $module->name,
                    'slug' => $module->slug,
                    'is_core' => $module->is_core,
                    'active_companies_count' => $count,
                    'adoption_percent' => min(100, (int) round(($count / $operationalDenominator) * 100)),
                ];
            })
            ->values()
            ->all();

        $platformStaffActive = User::query()
            ->where('status', UserStatus::Active)
            ->whereHas('platformRoles')
            ->count();

        $commercialMembersActive = Membership::query()
            ->where('status', MembershipStatus::Active)
            ->distinct('user_id')
            ->count('user_id');

        $recentActivity = CentralAuditLog::query()
            ->with(['user', 'company'])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(8)
            ->get()
            ->map(function (CentralAuditLog $log): array {
                $actor = $log->user;
                $company = $log->company;

                return [
                    'id' => $log->id,
                    'action' => $log->action,
                    'actor_name' => $actor !== null ? $actor->name : 'Sistema / Automatizado',
                    'actor_email' => $actor?->email,
                    'company_name' => $company?->legal_name,
                    'company_slug' => $company?->slug,
                    'created_at' => $log->created_at?->toIso8601String(),
                ];
            })
            ->values()
            ->all();

        return [
            'financial' => $financial,
            'operational' => [
                'companies_total' => $companiesTotal,
                'companies_active' => $companiesActive,
                'companies_suspended' => $companiesSuspended,
                'companies_pending' => $companiesPending,
                'licenses_active' => $licensesActive,
                'licenses_grace_period' => $licensesGracePeriod,
                'licenses_expiring_30d' => $licensesExpiring30d,
                'licenses_expired_or_none' => $licensesExpiredOrNone,
                'tenants_ready' => $tenantsReady,
                'tenants_pending' => $tenantsPending,
                'tenants_failed' => $tenantsFailed,
                'platform_staff_active' => $platformStaffActive,
                'commercial_members_active' => $commercialMembersActive,
            ],
            'module_adoption' => $moduleAdoption,
            'action_alerts' => array_slice($actionAlerts, 0, 10),
            'recent_activity' => $recentActivity,
        ];
    }
}
