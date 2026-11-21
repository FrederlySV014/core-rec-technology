<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Access\Services\PlatformAuthorizationService;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Http\Requests\StoreCompanyRequest;
use App\Modules\Companies\Http\Requests\UpdateCompanyRequest;
use App\Modules\Companies\Http\Requests\UpdateCompanyStatusRequest;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Services\PlatformCompanyService;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Licensing\Enums\InvoiceStatus;
use App\Modules\Licensing\Models\PlatformInvoice;
use App\Modules\Licensing\Services\LicenseResolverService;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Models\ProvisioningLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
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
                    ->orWhereRaw('LOWER(contact_email) LIKE ?', [$like]);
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

        $companies = $companyModels->map(function (Company $company) use ($databaseSizes) {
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
                'slug' => $company->slug,
                'contact_email' => $company->contact_email,
                'contact_phone' => $company->contact_phone,
                'administrative_status' => $company->administrative_status->value,
                'technical_provisioning_status' => $company->technical_provisioning_status->value,
                'active_members_count' => (int) ($company->active_members_count ?? 0),
                'roles_count' => (int) ($company->roles_count ?? 0),
                'owner' => $ownerUser ? [
                    'id' => $ownerUser->id,
                    'name' => $ownerUser->name,
                    'email' => $ownerUser->email,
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

        $can = [
            'manage_companies' => $this->platformAuth->can($actor, 'platform.companies.manage'),
            'view_provisioning' => $this->platformAuth->can($actor, 'platform.provisioning.view')
                || $this->platformAuth->can($actor, 'platform.provisioning.manage'),
            'manage_provisioning' => $this->platformAuth->can($actor, 'platform.provisioning.manage'),
            'retry_provisioning' => $this->platformAuth->can($actor, 'platform.provisioning.retry')
                || $this->platformAuth->can($actor, 'platform.provisioning.manage'),
            'view_licenses' => $this->platformAuth->can($actor, 'platform.licenses.view'),
            'view_billing' => $this->platformAuth->can($actor, 'platform.billing.view'),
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
        /** @var array{
         *     legal_name: string,
         *     trade_name?: string|null,
         *     country_code: string,
         *     tax_id_type: string,
         *     tax_id: string,
         *     slug?: string|null,
         *     contact_email: string,
         *     contact_phone?: string|null,
         *     administrative_status?: string|null,
         *     owner_email?: string|null,
         *     owner_name?: string|null
         * } $validated
         */
        $validated = $request->validated();

        $company = $this->companyService->createCompany(
            data: $validated,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Empresa creada centralmente.',
                'company' => [
                    'id' => $company->id,
                    'legal_name' => $company->legal_name,
                    'slug' => $company->slug,
                    'administrative_status' => $company->administrative_status->value,
                    'technical_provisioning_status' => $company->technical_provisioning_status->value,
                ],
            ], 201);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Empresa [{$company->legal_name}] registrada exitosamente con sus roles base.",
        ]);

        return back();
    }

    /**
     * Update an existing company's details.
     */
    public function update(UpdateCompanyRequest $request, Company $company): RedirectResponse|JsonResponse
    {
        /** @var array{
         *     legal_name: string,
         *     trade_name?: string|null,
         *     country_code: string,
         *     tax_id_type: string,
         *     tax_id: string,
         *     slug: string,
         *     contact_email: string,
         *     contact_phone?: string|null,
         *     owner_email?: string|null,
         *     owner_name?: string|null
         * } $validated
         */
        $validated = $request->validated();

        $updated = $this->companyService->updateCompany(
            company: $company,
            data: $validated,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Datos de la empresa actualizados exitosamente.',
                'company' => [
                    'id' => $updated->id,
                    'legal_name' => $updated->legal_name,
                    'slug' => $updated->slug,
                ],
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Datos de [{$updated->legal_name}] actualizados exitosamente.",
        ]);

        return back();
    }

    /**
     * Change the administrative status of a company (Active, Suspended, Cancelled, Pending).
     */
    public function updateStatus(UpdateCompanyStatusRequest $request, Company $company): RedirectResponse|JsonResponse
    {
        $status = CompanyStatus::from((string) $request->validated('administrative_status'));

        $updated = $this->companyService->changeStatus(
            company: $company,
            status: $status,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Estado administrativo actualizado.',
                'administrative_status' => $updated->administrative_status->value,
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
