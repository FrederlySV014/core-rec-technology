<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Access\Services\PlatformAuthorizationService;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Http\Requests\CorrectCompanyFiscalIdentityRequest;
use App\Modules\Companies\Http\Requests\StoreCompanyRequest;
use App\Modules\Companies\Http\Requests\UpdateCompanyRequest;
use App\Modules\Companies\Http\Requests\UpdateCompanyStatusRequest;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Services\PlatformCompanyService;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Licensing\Enums\InvoiceStatus;
use App\Modules\Licensing\Models\Module;
use App\Modules\Licensing\Models\PlatformInvoice;
use App\Modules\Licensing\Services\LicenseResolverService;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Exceptions\ProvisioningException;
use App\Modules\Provisioning\Models\ProvisioningLog;
use App\Modules\Storefront\Models\StorefrontApiKey;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class PlatformCompanyController extends Controller
{
    public function __construct(
        protected PlatformCompanyService $companyService,
        protected LicenseResolverService $licenseResolver,
        protected PlatformAuthorizationService $platformAuth
    ) {}

    /**
     * Display the central catalog of registered companies and their provisioning status.
     */
    public function index(Request $request): Response|JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $search = $request->string('search')->trim()->toString();
        $adminStatus = $request->string('administrative_status', 'all')->toString();
        $provStatus = $request->string('provisioning_status', 'all')->toString();

        $query = Company::query()
            ->with([
                'databaseConnection',
                'locations',
                'memberships' => fn ($q) => $q->where('is_owner', true)->with('user'),
                'provisioningLogs' => fn ($q) => $q->with('executedBy')->latest('id')->limit(10),
                'platformInvoices' => fn ($q) => $q->orderByDesc('issued_at')->orderByDesc('id'),
            ])
            ->withCount([
                'memberships as active_members_count' => fn ($q) => $q->where('status', MembershipStatus::Active),
                'roles',
            ])
            ->orderByDesc('id');

        if ($search !== '') {
            $like = '%'.strtolower($search).'%';
            $query->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(legal_name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(trade_name, \'\')) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(tax_id) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(slug) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(contact_email) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(legal_rep_name, \'\')) LIKE ?', [$like]);
            });
        }

        if ($adminStatus !== 'all') {
            $query->where('administrative_status', $adminStatus);
        }

        if ($provStatus !== 'all') {
            $query->where('technical_provisioning_status', $provStatus);
        }

        $companyModels = $query->get();

        /** @var list<string> $dbNames */
        $dbNames = $companyModels
            ->map(fn (Company $c): ?string => $c->databaseConnection?->database)
            ->filter(fn (?string $name): bool => is_string($name) && $name !== '')
            ->values()
            ->all();

        $databaseSizes = $this->resolveDatabaseSizes($dbNames);

        /** @var array<int, int> $activeApiKeyCounts */
        $activeApiKeyCounts = StorefrontApiKey::query()
            ->where('is_active', true)
            ->selectRaw('company_id, COUNT(*) AS total')
            ->groupBy('company_id')
            ->pluck('total', 'company_id')
            ->map(fn ($count): int => (int) $count)
            ->all();

        /** @var array<string, string> $moduleNames */
        $moduleNames = Module::query()
            ->pluck('name', 'slug')
            ->map(fn ($name): string => (string) $name)
            ->all();

        $companies = $companyModels->map(function (Company $company) use ($databaseSizes, $activeApiKeyCounts) {
            $ownerMembership = $company->memberships->first();
            $ownerUser = $ownerMembership?->user;
            $effectiveLicense = $this->licenseResolver->resolveEffectiveLicense($company);
            $connection = $company->databaseConnection;
            $dbName = $connection?->database;
            $dbSizeInfo = $dbName !== null ? ($databaseSizes[$dbName] ?? null) : null;

            $invoices = $company->platformInvoices;
            $ltvPaid = round(
                (float) $invoices
                    ->where('status', InvoiceStatus::Paid)
                    ->sum(fn (PlatformInvoice $inv): float => (float) $inv->total_amount),
                2
            );
            $pendingBalance = round(
                (float) $invoices
                    ->filter(fn (PlatformInvoice $inv): bool => in_array($inv->status, [InvoiceStatus::Pending, InvoiceStatus::Overdue], true))
                    ->sum(fn (PlatformInvoice $inv): float => (float) $inv->total_amount),
                2
            );
            $overdueBalance = round(
                (float) $invoices
                    ->filter(fn (PlatformInvoice $inv): bool => $inv->isOverdue())
                    ->sum(fn (PlatformInvoice $inv): float => (float) $inv->total_amount),
                2
            );
            $currentMrr = $effectiveLicense->hasCommercialAccess() && $effectiveLicense->license !== null
                ? $effectiveLicense->license->mrrEquivalent()
                : 0.0;

            return [
                'id' => $company->id,
                'legal_name' => $company->legal_name,
                'trade_name' => $company->trade_name,
                'country_code' => $company->country_code,
                'tax_id_type' => $company->tax_id_type,
                'tax_id' => $company->tax_id,
                'taxpayer_type' => $company->taxpayer_type ?? Company::inferTaxpayerType($company->country_code, $company->tax_id_type, $company->tax_id),
                'legal_entity_type' => $company->legal_entity_type,
                'tax_regime' => $company->tax_regime,
                'tax_status' => $company->tax_status,
                'tax_condition' => $company->tax_condition,
                'fiscal_address' => $company->fiscal_address,
                'ubigeo' => $company->ubigeo,
                'state_region' => $company->state_region,
                'city_province' => $company->city_province,
                'district' => $company->district,
                'postal_code' => $company->postal_code,
                'legal_rep_doc_type' => $company->legal_rep_doc_type,
                'legal_rep_doc_number' => $company->legal_rep_doc_number,
                'legal_rep_name' => $company->legal_rep_name,
                'legal_rep_position' => $company->legal_rep_position,
                'economic_activity' => $company->economic_activity,
                'website_url' => $company->website_url,
                'notes' => $company->notes,
                'logo_url' => $company->logoUrl(),
                'cover_image_url' => $company->coverImageUrl(),
                'legal_rep_photo_url' => $company->legalRepPhotoUrl(),
                'locations' => $company->locations->map(fn ($loc) => [
                    'id' => $loc->id,
                    'name' => $loc->name,
                    'code' => $loc->code,
                    'is_primary' => $loc->is_primary,
                    'address' => $loc->address,
                    'reference' => $loc->reference,
                    'ubigeo' => $loc->ubigeo,
                    'state_region' => $loc->state_region,
                    'city_province' => $loc->city_province,
                    'district' => $loc->district,
                    'postal_code' => $loc->postal_code,
                    'phone' => $loc->phone,
                    'latitude' => $loc->latitude,
                    'longitude' => $loc->longitude,
                    'is_active' => $loc->is_active,
                ])->values(),
                'slug' => $company->slug,
                'contact_email' => $company->contact_email,
                'contact_phone' => $company->contact_phone,
                'administrative_status' => $company->administrative_status->value,
                'status_reason' => $company->status_reason,
                'technical_provisioning_status' => $company->technical_provisioning_status->value,
                'can_edit_fiscal_identity' => $company->canEditFiscalIdentity(),
                'active_members_count' => (int) ($company->active_members_count ?? 0),
                'roles_count' => (int) ($company->roles_count ?? 0),
                'storefront_api_keys_count' => $activeApiKeyCounts[$company->id] ?? 0,
                'owner' => $ownerUser ? [
                    'id' => $ownerUser->id,
                    'name' => $ownerUser->name,
                    'email' => $ownerUser->email,
                    'email_verified' => $ownerUser->hasVerifiedEmail(),
                ] : null,
                'license' => [
                    'validity_status' => $effectiveLicense->validityStatus->value,
                    'is_read_only' => $effectiveLicense->isReadOnly,
                    'plan_name' => $effectiveLicense->license?->plan_name,
                    'license_key' => $effectiveLicense->license?->license_key,
                    'expires_at' => $effectiveLicense->license?->expires_at?->toIso8601String(),
                    'effective_ends_at' => $effectiveLicense->license?->effectiveEndsAt()?->toIso8601String(),
                    'max_users' => $effectiveLicense->license?->max_users,
                    'max_branches' => $effectiveLicense->license?->max_branches,
                    'enabled_modules' => $effectiveLicense->enabledModuleSlugs,
                ],
                'billing' => [
                    'currency_code' => $effectiveLicense->license->currency_code ?? 'PEN',
                    'mrr' => $currentMrr,
                    'ltv_paid' => $ltvPaid,
                    'pending_balance' => $pendingBalance,
                    'overdue_balance' => $overdueBalance,
                    'invoices_count' => $invoices->where('status', '!=', InvoiceStatus::Voided)->count(),
                    'recent_invoices' => $invoices->take(5)->map(fn (PlatformInvoice $inv) => [
                        'id' => $inv->id,
                        'invoice_number' => $inv->invoice_number,
                        'concept' => $inv->concept,
                        'currency_code' => $inv->currency_code,
                        'total_amount' => (float) $inv->total_amount,
                        'status' => $inv->isOverdue() ? InvoiceStatus::Overdue->value : $inv->status->value,
                        'issued_at' => $inv->issued_at->toDateString(),
                        'due_at' => $inv->due_at->toDateString(),
                        'paid_at' => $inv->paid_at?->toIso8601String(),
                    ])->values(),
                ],
                'provisioning' => [
                    'status' => $company->technical_provisioning_status->value,
                    'is_ready' => $company->technical_provisioning_status === ProvisioningStatus::Ready,
                    'database' => $connection?->database,
                    'host' => $connection?->host,
                    'port' => $connection?->port,
                    'app_username' => $connection?->app_username,
                    'database_size_bytes' => $dbSizeInfo['size_bytes'] ?? null,
                    'database_size_pretty' => $dbSizeInfo['size_pretty'] ?? null,
                    'logs' => $company->provisioningLogs->map(fn (ProvisioningLog $log) => [
                        'id' => $log->id,
                        'stage' => $log->stage->value,
                        'status' => $log->status->value,
                        'error_message' => $log->error_message,
                        'executed_by' => $log->executedBy ? [
                            'name' => $log->executedBy->name,
                            'email' => $log->executedBy->email,
                        ] : null,
                        'started_at' => $log->started_at?->toIso8601String(),
                        'finished_at' => $log->finished_at?->toIso8601String(),
                    ])->values(),
                ],
                'created_at' => $company->created_at?->toIso8601String(),
            ];
        });

        $stats = [
            'total' => Company::count(),
            'active' => Company::where('administrative_status', CompanyStatus::Active)->count(),
            'suspended' => Company::where('administrative_status', CompanyStatus::Suspended)->count(),
            'provisioned_ready' => Company::where('technical_provisioning_status', ProvisioningStatus::Ready)->count(),
            'provisioning_failed' => Company::where('technical_provisioning_status', ProvisioningStatus::Failed)->count(),
        ];

        $canManageCompanies = $this->platformAuth->can($actor, 'platform.companies.manage');

        $can = [
            'manage_companies' => $canManageCompanies,
            'correct_fiscal_identity' => $canManageCompanies && $this->platformAuth->isSuperAdmin($actor),
            'view_provisioning' => $this->platformAuth->can($actor, 'platform.provisioning.view')
                || $this->platformAuth->can($actor, 'platform.provisioning.manage'),
            'manage_provisioning' => $this->platformAuth->can($actor, 'platform.provisioning.manage'),
            'retry_provisioning' => $this->platformAuth->can($actor, 'platform.provisioning.retry')
                || $this->platformAuth->can($actor, 'platform.provisioning.manage'),
            'view_licenses' => $this->platformAuth->can($actor, 'platform.licenses.view'),
            'view_billing' => $this->platformAuth->can($actor, 'platform.billing.view'),
            'view_audit' => $this->platformAuth->can($actor, 'platform.audit.view'),
        ];

        $payload = [
            'status' => 'ok',
            'message' => 'Catálogo central de empresas.',
            'companies' => $companies,
            'stats' => $stats,
            'filters' => [
                'search' => $search,
                'administrative_status' => $adminStatus,
                'provisioning_status' => $provStatus,
            ],
            'fiscalCatalog' => CountryFiscalRegistry::toFrontendCatalog($moduleNames),
            'can' => $can,
        ];

        if ($request->wantsJson()) {
            return response()->json($payload);
        }

        return Inertia::render('platform/companies/index', $payload);
    }

    /**
     * Register a new company centrally and materialize its default role templates.
     */
    public function store(StoreCompanyRequest $request): RedirectResponse|JsonResponse
    {
        /** @var array<string, mixed> $validated */
        $validated = $request->validated();

        $company = $this->companyService->createCompany(
            data: $validated,
            actor: $request->user()
        );

        $ownerSetup = $this->companyService->consumeLastOwnerSetupResult();

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Empresa creada centralmente.',
                'company' => [
                    'id' => $company->id,
                    'legal_name' => $company->legal_name,
                    'slug' => $company->slug,
                    'taxpayer_type' => $company->taxpayer_type,
                    'administrative_status' => $company->administrative_status->value,
                    'technical_provisioning_status' => $company->technical_provisioning_status->value,
                ],
                'owner_setup' => $ownerSetup,
            ], 201);
        }

        $toastMessage = "Empresa [{$company->legal_name}] registrada exitosamente con sus roles base.";
        $toastType = 'success';

        if ($ownerSetup['attempted']) {
            if ($ownerSetup['sent']) {
                $toastMessage .= " Se envió enlace seguro de configuración y verificación a [{$ownerSetup['owner_email']}].";
            } else {
                $toastType = 'warning';
                $toastMessage .= " Atención: {$ownerSetup['error']}";
            }
        }

        Inertia::flash('toast', [
            'type' => $toastType,
            'message' => $toastMessage,
        ]);

        return back();
    }

    /**
     * Update an existing company's details.
     */
    public function update(UpdateCompanyRequest $request, Company $company): RedirectResponse|JsonResponse
    {
        /** @var array<string, mixed> $validated */
        $validated = $request->validated();

        $updated = $this->companyService->updateCompany(
            company: $company,
            data: $validated,
            actor: $request->user()
        );

        $ownerSetup = $this->companyService->consumeLastOwnerSetupResult();

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Datos de la empresa actualizados exitosamente.',
                'company' => [
                    'id' => $updated->id,
                    'legal_name' => $updated->legal_name,
                    'slug' => $updated->slug,
                ],
                'owner_setup' => $ownerSetup,
            ]);
        }

        $toastMessage = "Datos de [{$updated->legal_name}] actualizados exitosamente.";
        $toastType = 'success';

        if ($ownerSetup['attempted']) {
            if ($ownerSetup['sent']) {
                $toastMessage .= " Se envió enlace de configuración y verificación al titular [{$ownerSetup['owner_email']}].";
            } else {
                $toastType = 'warning';
                $toastMessage .= " Atención: {$ownerSetup['error']}";
            }
        }

        Inertia::flash('toast', [
            'type' => $toastType,
            'message' => $toastMessage,
        ]);

        return back();
    }

    /**
     * Extraordinary Superadmin-only endpoint to correct a protected fiscal identity and sync tenant_identity.
     */
    public function correctFiscalIdentity(CorrectCompanyFiscalIdentityRequest $request, Company $company): RedirectResponse|JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        /** @var array{country_code: string, tax_id_type: string, tax_id: string, reason: string} $validated */
        $validated = $request->validated();

        try {
            $result = $this->companyService->correctFiscalIdentity($company, $validated, $actor);
            $updated = $result['company'];
            $tenantSynced = $result['tenant_synced'];

            $msg = "Identidad fiscal de [{$updated->legal_name}] corregida extraordinariamente a [{$updated->tax_id_type}: {$updated->tax_id}].";
            if ($tenantSynced) {
                $msg .= ' Se sincronizó tenant_identity en la base comercial.';
            }

            if ($request->wantsJson()) {
                return response()->json([
                    'status' => 'ok',
                    'message' => $msg,
                    'company' => [
                        'id' => $updated->id,
                        'country_code' => $updated->country_code,
                        'tax_id_type' => $updated->tax_id_type,
                        'tax_id' => $updated->tax_id,
                        'taxpayer_type' => $updated->taxpayer_type,
                    ],
                    'tenant_synced' => $tenantSynced,
                ]);
            }

            Inertia::flash('toast', [
                'type' => 'success',
                'message' => $msg,
            ]);

            return back();
        } catch (ProvisioningException $e) {
            throw ValidationException::withMessages([
                'tax_id' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Resend password setup & verification notification to the active owner of a company.
     */
    public function resendOwnerSetup(Request $request, Company $company): RedirectResponse|JsonResponse
    {
        $result = $this->companyService->resendOwnerSetup($company, $request->user());

        if (! $result['sent']) {
            $errorMsg = $result['error'] ?? 'No se pudo reenviar la notificación de acceso al titular.';

            if ($request->wantsJson()) {
                return response()->json([
                    'status' => 'error',
                    'message' => $errorMsg,
                    'owner_setup' => $result,
                ], 422);
            }

            Inertia::flash('toast', [
                'type' => 'error',
                'message' => $errorMsg,
            ]);

            return back();
        }

        $successMsg = "Se reenvió el enlace seguro de configuración/verificación a [{$result['owner_email']}].";

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => $successMsg,
                'owner_setup' => $result,
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => $successMsg,
        ]);

        return back();
    }

    /**
     * Change the administrative status of a company (Active, Suspended, Cancelled, Pending).
     */
    public function updateStatus(UpdateCompanyStatusRequest $request, Company $company): RedirectResponse|JsonResponse
    {
        $status = CompanyStatus::from((string) $request->validated('administrative_status'));
        /** @var string|null $reason */
        $reason = $request->validated('reason');

        $updated = $this->companyService->changeStatus(
            company: $company,
            status: $status,
            actor: $request->user(),
            reason: $reason
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Estado administrativo actualizado.',
                'administrative_status' => $updated->administrative_status->value,
                'status_reason' => $updated->status_reason,
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Estado administrativo de [{$updated->legal_name}] actualizado a [{$updated->administrative_status->value}].",
        ]);

        return back();
    }

    /**
     * Resolve physical PostgreSQL database sizes (in bytes and human-readable format) for tenant databases.
     *
     * @param  list<string>  $databaseNames
     * @return array<string, array{size_bytes: int, size_pretty: string}>
     */
    protected function resolveDatabaseSizes(array $databaseNames): array
    {
        if ($databaseNames === []) {
            return [];
        }

        try {
            $placeholders = implode(', ', array_fill(0, count($databaseNames), '?'));

            /** @var list<object{datname: string, size_bytes: int|string, size_pretty: string}> $rows */
            $rows = DB::connection('central')->select(
                "SELECT datname, pg_database_size(datname) AS size_bytes, pg_size_pretty(pg_database_size(datname)) AS size_pretty FROM pg_database WHERE datname IN ({$placeholders})",
                $databaseNames
            );

            $result = [];
            foreach ($rows as $row) {
                $result[(string) $row->datname] = [
                    'size_bytes' => (int) $row->size_bytes,
                    'size_pretty' => (string) $row->size_pretty,
                ];
            }

            return $result;
        } catch (Throwable) {
            return [];
        }
    }
}
