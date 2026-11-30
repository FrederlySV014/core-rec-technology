<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Access\Services\PlatformAuthorizationService;
use App\Modules\Companies\Models\Company;
use App\Modules\Licensing\Enums\InvoiceStatus;
use App\Modules\Licensing\Enums\InvoiceType;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Http\Requests\RecordInvoicePaymentRequest;
use App\Modules\Licensing\Http\Requests\SaveSubscriptionPlanRequest;
use App\Modules\Licensing\Http\Requests\StorePlatformInvoiceRequest;
use App\Modules\Licensing\Http\Requests\VoidPlatformInvoiceRequest;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Licensing\Models\PlatformInvoice;
use App\Modules\Licensing\Models\SubscriptionPlan;
use App\Modules\Licensing\Services\PlatformBillingService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PlatformBillingController extends Controller
{
    public function __construct(
        protected PlatformBillingService $billingService,
        protected PlatformAuthorizationService $platformAuth
    ) {}

    /**
     * Display the SaaS B2B Billing, Invoices, and Subscription Plans catalog.
     */
    public function index(Request $request): Response|JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $search = Str::limit($request->string('search')->trim()->toString(), 120, '');
        $statusFilter = $request->string('status', 'all')->trim()->toString();
        $invoiceTypeFilter = $request->string('invoice_type', 'all')->trim()->toString();
        $companySlug = $request->string('company', 'all')->trim()->toString();
        $currencyFilter = strtoupper($request->string('currency', 'all')->trim()->toString());
        $dateFrom = $request->string('date_from')->trim()->toString();
        $dateTo = $request->string('date_to')->trim()->toString();

        $invoicePaginator = $this->buildFilteredInvoicesQuery($request)->paginate(25)->withQueryString();
        $today = now()->startOfDay();

        $invoices = $invoicePaginator->getCollection()->map(function (PlatformInvoice $invoice) use ($today): array {
            $isOverdue = $invoice->isOverdue();
            $effectiveStatus = $isOverdue ? InvoiceStatus::Overdue->value : $invoice->status->value;
            $daysOverdue = $isOverdue
                ? max(1, (int) $invoice->due_at->copy()->startOfDay()->diffInDays($today))
                : null;

            return [
                'id' => $invoice->id,
                'company_id' => $invoice->company_id,
                'license_id' => $invoice->license_id,
                'invoice_number' => $invoice->invoice_number,
                'invoice_type' => $invoice->invoice_type->value,
                'extraordinary_category' => $invoice->extraordinary_category,
                'billing_period_start' => $invoice->billing_period_start?->toDateString(),
                'billing_period_end' => $invoice->billing_period_end?->toDateString(),
                'concept' => $invoice->concept,
                'currency_code' => $invoice->currency_code,
                'subtotal' => (float) $invoice->subtotal,
                'tax_amount' => (float) $invoice->tax_amount,
                'total_amount' => (float) $invoice->total_amount,
                'status' => $effectiveStatus,
                'days_overdue' => $daysOverdue,
                'issued_at' => $invoice->issued_at->toDateString(),
                'due_at' => $invoice->due_at->toDateString(),
                'paid_at' => $invoice->paid_at?->toIso8601String(),
                'payment_source' => $invoice->payment_source?->value,
                'payment_gateway' => $invoice->payment_gateway,
                'gateway_transaction_id' => $invoice->gateway_transaction_id,
                'payment_token' => $invoice->payment_token,
                'payment_method' => $invoice->payment_method,
                'payment_reference' => $invoice->payment_reference,
                'has_evidence' => is_string($invoice->evidence_path) && $invoice->evidence_path !== '',
                'evidence_original_name' => $invoice->evidence_original_name,
                'evidence_url' => is_string($invoice->evidence_path) && $invoice->evidence_path !== ''
                    ? route('platform.billing.invoices.evidence', ['invoice' => $invoice->id])
                    : null,
                'notes' => $invoice->notes,
                'created_by' => $invoice->createdBy ? [
                    'name' => $invoice->createdBy->name,
                    'email' => $invoice->createdBy->email,
                ] : null,
                'reconciled_by' => $invoice->reconciledBy ? [
                    'name' => $invoice->reconciledBy->name,
                    'email' => $invoice->reconciledBy->email,
                ] : null,
                'company' => $invoice->company ? [
                    'id' => $invoice->company->id,
                    'legal_name' => $invoice->company->legal_name,
                    'trade_name' => $invoice->company->trade_name,
                    'slug' => $invoice->company->slug,
                    'tax_id_type' => $invoice->company->tax_id_type,
                    'tax_id' => $invoice->company->tax_id,
                ] : null,
                'license' => $invoice->license ? [
                    'id' => $invoice->license->id,
                    'license_key' => $invoice->license->license_key,
                    'plan_name' => $invoice->license->plan_name,
                ] : null,
            ];
        })->values();

        $plans = SubscriptionPlan::query()
            ->with(['modules'])
            ->withCount([
                'licenses',
                'licenses as active_licenses_count' => fn ($q) => $q
                    ->where('administrative_status', LicenseAdministrativeStatus::Active->value)
                    ->where('starts_at', '<=', now())
                    ->where(fn ($sq) => $sq->whereNull('effective_ends_at')->orWhere('effective_ends_at', '>', now())),
            ])
            ->orderBy('price')
            ->get()
            ->map(fn (SubscriptionPlan $plan): array => [
                'id' => $plan->id,
                'name' => $plan->name,
                'code' => $plan->code,
                'description' => $plan->description,
                'billing_cycle' => $plan->billing_cycle->value,
                'currency_code' => $plan->currency_code,
                'price' => (float) $plan->price,
                'mrr_equivalent' => $plan->mrrEquivalent(),
                'default_max_users' => $plan->default_max_users,
                'default_max_branches' => $plan->default_max_branches,
                'default_grace_days' => $plan->default_grace_days,
                'is_active' => $plan->is_active,
                'licenses_count' => (int) ($plan->licenses_count ?? 0),
                'active_licenses_count' => (int) ($plan->active_licenses_count ?? 0),
                'modules' => $plan->modules->map(fn (Module $module): array => [
                    'id' => $module->id,
                    'name' => $module->name,
                    'slug' => $module->slug,
                    'is_core' => $module->is_core,
                ])->values(),
                'module_ids' => $plan->modules->pluck('id')->map(fn ($id): int => (int) $id)->values()->all(),
            ]);

        $companies = Company::query()
            ->with(['licenses' => fn ($q) => $q->orderByDesc('starts_at')->orderByDesc('id')])
            ->orderBy('legal_name')
            ->get()
            ->map(fn (Company $company): array => [
                'id' => $company->id,
                'legal_name' => $company->legal_name,
                'trade_name' => $company->trade_name,
                'slug' => $company->slug,
                'tax_id_type' => $company->tax_id_type,
                'tax_id' => $company->tax_id,
                'administrative_status' => $company->administrative_status->value,
                'licenses' => $company->licenses->map(fn (License $license): array => [
                    'id' => $license->id,
                    'license_key' => $license->license_key,
                    'plan_name' => $license->plan_name,
                    'net_price' => $license->netPrice(),
                    'currency_code' => $license->currency_code,
                ])->values(),
            ]);

        $modulesCatalog = Module::query()
            ->with(['dependencies', 'dependents'])
            ->orderByDesc('is_core')
            ->orderBy('id')
            ->get()
            ->map(fn (Module $module): array => [
                'id' => $module->id,
                'name' => $module->name,
                'slug' => $module->slug,
                'description' => $module->description,
                'is_core' => $module->is_core,
                'status' => $module->status,
                'dependencies' => $module->dependencies->map(fn (Module $dep): array => [
                    'id' => $dep->id,
                    'name' => $dep->name,
                    'slug' => $dep->slug,
                ])->values(),
                'dependents' => $module->dependents->map(fn (Module $dep): array => [
                    'id' => $dep->id,
                    'name' => $dep->name,
                    'slug' => $dep->slug,
                    'status' => $dep->status,
                ])->values(),
            ]);

        $summary = $this->billingService->calculateFinancialSummary();

        $can = [
            'manage_billing' => $this->platformAuth->can($actor, 'platform.billing.manage'),
            'view_licenses' => $this->platformAuth->can($actor, 'platform.licenses.view'),
            'view_companies' => $this->platformAuth->can($actor, 'platform.companies.view'),
        ];

        $payload = [
            'status' => 'ok',
            'message' => 'Gestión económica, planes y cobranza SaaS.',
            'summary' => $summary,
            'invoices' => $invoices,
            'pagination' => [
                'current_page' => $invoicePaginator->currentPage(),
                'last_page' => $invoicePaginator->lastPage(),
                'per_page' => $invoicePaginator->perPage(),
                'total' => $invoicePaginator->total(),
                'from' => $invoicePaginator->firstItem(),
                'to' => $invoicePaginator->lastItem(),
            ],
            'plans' => $plans,
            'companies' => $companies,
            'modulesCatalog' => $modulesCatalog,
            'filters' => [
                'search' => $search,
                'status' => $statusFilter === '' ? 'all' : $statusFilter,
                'invoice_type' => $invoiceTypeFilter === '' ? 'all' : $invoiceTypeFilter,
                'company' => $companySlug === '' ? 'all' : $companySlug,
                'currency' => in_array($currencyFilter, ['PEN', 'USD'], true) ? $currencyFilter : 'all',
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
            ],
            'can' => $can,
        ];

        if ($request->wantsJson()) {
            return response()->json($payload);
        }

        return Inertia::render('platform/billing/index', $payload);
    }

    /**
     * Stream filtered B2B invoices as a UTF-8 CSV ledger for accounting reconciliation.
     */
    public function exportInvoices(Request $request): StreamedResponse
    {
        $query = $this->buildFilteredInvoicesQuery($request);
        $filename = 'cobranza-b2b-'.now()->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($query): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }

            // UTF-8 BOM for clean Excel compatibility
            fwrite($out, "\xEF\xBB\xBF");

            fputcsv($out, [
                'N° Comprobante',
                'Tipo',
                'Empresa',
                'Tipo Doc.',
                'N° Doc.',
                'Licencia',
                'Concepto',
                'Moneda',
                'Subtotal',
                'IGV',
                'Total',
                'Estado',
                'Fecha Emisión',
                'Fecha Vencimiento',
                'Fecha Pago',
                'Canal Pago',
                'Método Pago',
                'Referencia',
                'Notas',
            ]);

            foreach ($query->cursor() as $invoice) {
                $effectiveStatus = $invoice->isOverdue() ? InvoiceStatus::Overdue->value : $invoice->status->value;

                fputcsv($out, [
                    $this->sanitizeCsvCell($invoice->invoice_number),
                    $invoice->invoice_type->value,
                    $this->sanitizeCsvCell($invoice->company->legal_name ?? ''),
                    $invoice->company->tax_id_type ?? '',
                    $this->sanitizeCsvCell($invoice->company->tax_id ?? ''),
                    $this->sanitizeCsvCell($invoice->license->license_key ?? ''),
                    $this->sanitizeCsvCell($invoice->concept),
                    $invoice->currency_code,
                    number_format((float) $invoice->subtotal, 2, '.', ''),
                    number_format((float) $invoice->tax_amount, 2, '.', ''),
                    number_format((float) $invoice->total_amount, 2, '.', ''),
                    $effectiveStatus,
                    $invoice->issued_at->toDateString(),
                    $invoice->due_at->toDateString(),
                    $invoice->paid_at?->toIso8601String() ?? '',
                    $invoice->payment_source->value ?? '',
                    $invoice->payment_method ?? '',
                    $this->sanitizeCsvCell($invoice->payment_reference ?? ''),
                    $this->sanitizeCsvCell($invoice->notes ?? ''),
                ]);
            }

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Create a new subscription plan in the SaaS catalog.
     */
    public function storePlan(SaveSubscriptionPlanRequest $request): RedirectResponse|JsonResponse
    {
        /** @var array{
         *     name: string,
         *     code: string,
         *     description?: string|null,
         *     billing_cycle: string,
         *     currency_code?: string|null,
         *     price: float|int|string,
         *     default_max_users: int,
         *     default_max_branches: int,
         *     default_grace_days: int,
         *     is_active?: bool,
         *     module_ids?: array<int, int|string>
         * } $validated
         */
        $validated = $request->validated();

        $plan = $this->billingService->savePlan(
            plan: null,
            data: $validated,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Plan comercial creado exitosamente.',
                'plan' => [
                    'id' => $plan->id,
                    'name' => $plan->name,
                    'code' => $plan->code,
                    'price' => (float) $plan->price,
                ],
            ], 201);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Plan comercial [{$plan->name}] creado exitosamente.",
        ]);

        return back();
    }

    /**
     * Update an existing subscription plan in the SaaS catalog.
     */
    public function updatePlan(SaveSubscriptionPlanRequest $request, SubscriptionPlan $plan): RedirectResponse|JsonResponse
    {
        /** @var array{
         *     name: string,
         *     code: string,
         *     description?: string|null,
         *     billing_cycle: string,
         *     currency_code?: string|null,
         *     price: float|int|string,
         *     default_max_users: int,
         *     default_max_branches: int,
         *     default_grace_days: int,
         *     is_active?: bool,
         *     module_ids?: array<int, int|string>
         * } $validated
         */
        $validated = $request->validated();

        $updated = $this->billingService->savePlan(
            plan: $plan,
            data: $validated,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Plan comercial actualizado exitosamente.',
                'plan' => [
                    'id' => $updated->id,
                    'name' => $updated->name,
                    'code' => $updated->code,
                    'price' => (float) $updated->price,
                ],
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Plan comercial [{$updated->name}] actualizado exitosamente.",
        ]);

        return back();
    }

    /**
     * Issue a manual extraordinary B2B charge (outside recurring subscription cycles).
     */
    public function storeInvoice(StorePlatformInvoiceRequest $request): RedirectResponse|JsonResponse
    {
        /** @var array{
         *     company_id: int,
         *     license_id?: int|null,
         *     invoice_number?: string|null,
         *     extraordinary_category: string,
         *     concept: string,
         *     currency_code?: string|null,
         *     total_amount: float|int|string,
         *     include_igv?: bool,
         *     issued_at?: string|null,
         *     due_at?: string|null,
         *     notes?: string|null
         * } $validated
         */
        $validated = $request->validated();
        $validated['invoice_type'] = InvoiceType::Extraordinary->value;

        /** @var Company $company */
        $company = Company::findOrFail($validated['company_id']);

        $invoice = $this->billingService->issueInvoice(
            company: $company,
            data: $validated,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Cargo extraordinario emitido exitosamente.',
                'invoice' => [
                    'id' => $invoice->id,
                    'invoice_number' => $invoice->invoice_number,
                    'invoice_type' => $invoice->invoice_type->value,
                    'payment_token' => $invoice->payment_token,
                    'total_amount' => (float) $invoice->total_amount,
                    'status' => $invoice->status->value,
                ],
            ], 201);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Cargo extraordinario [{$invoice->invoice_number}] emitido para [{$company->legal_name}].",
        ]);

        return back();
    }

    /**
     * Trigger the automated idempotent B2B billing cycle on demand.
     */
    public function runCycle(Request $request): RedirectResponse|JsonResponse
    {
        $result = $this->billingService->runAutomatedBillingCycle(actor: $request->user());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Ciclo automático de facturación B2B ejecutado.',
                'result' => $result,
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => sprintf(
                'Corte ejecutado: %d factura(s) nueva(s), %d periodo(s) ya facturados omitidos, %d marcada(s) en mora.',
                $result['invoices_generated'],
                $result['skipped_existing'],
                $result['invoices_marked_overdue']
            ),
        ]);

        return back();
    }

    /**
     * Reconcile an offline bank payment as an audited exception with mandatory voucher evidence.
     */
    public function recordPayment(RecordInvoicePaymentRequest $request, PlatformInvoice $invoice): RedirectResponse|JsonResponse
    {
        /** @var array{
         *     payment_method: string,
         *     payment_reference: string,
         *     paid_at?: string|null,
         *     notes?: string|null
         * } $validated
         */
        $validated = $request->validated();

        /** @var UploadedFile $evidenceFile */
        $evidenceFile = $request->file('evidence');
        $validated['evidence'] = $evidenceFile;

        $updated = $this->billingService->recordPayment(
            invoice: $invoice,
            data: $validated,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Pago bancario conciliado con evidencia exitosamente.',
                'invoice' => [
                    'id' => $updated->id,
                    'invoice_number' => $updated->invoice_number,
                    'status' => $updated->status->value,
                    'payment_source' => $updated->payment_source?->value,
                    'evidence_hash' => $updated->evidence_hash,
                    'paid_at' => $updated->paid_at?->toIso8601String(),
                ],
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Pago conciliado con evidencia sobre el documento [{$updated->invoice_number}].",
        ]);

        return back();
    }

    /**
     * Serve or download the supporting payment evidence uploaded during manual bank reconciliation.
     */
    public function downloadEvidence(PlatformInvoice $invoice): SymfonyResponse
    {
        if (
            ! is_string($invoice->evidence_path)
            || $invoice->evidence_path === ''
            || ! Storage::disk('local')->exists($invoice->evidence_path)
        ) {
            abort(404, 'El comprobante no posee archivo de evidencia adjunto.');
        }

        return Storage::disk('local')->response(
            $invoice->evidence_path,
            $invoice->evidence_original_name ?: basename($invoice->evidence_path)
        );
    }

    /**
     * Void a platform invoice with mandatory audit reason.
     */
    public function voidInvoice(VoidPlatformInvoiceRequest $request, PlatformInvoice $invoice): RedirectResponse|JsonResponse
    {
        /** @var string $reason */
        $reason = $request->validated('reason');

        $updated = $this->billingService->voidInvoice(
            invoice: $invoice,
            reason: $reason,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Documento anulado exitosamente.',
                'invoice' => [
                    'id' => $updated->id,
                    'invoice_number' => $updated->invoice_number,
                    'status' => $updated->status->value,
                ],
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Documento [{$updated->invoice_number}] anulado.",
        ]);

        return back();
    }

    /**
     * Build the filtered B2B invoices query shared across index pagination and CSV export.
     *
     * @return Builder<PlatformInvoice>
     */
    protected function buildFilteredInvoicesQuery(Request $request): Builder
    {
        $search = Str::limit($request->string('search')->trim()->toString(), 120, '');
        $statusFilter = $request->string('status', 'all')->trim()->toString();
        $invoiceTypeFilter = $request->string('invoice_type', 'all')->trim()->toString();
        $companySlug = $request->string('company', 'all')->trim()->toString();
        $currencyFilter = strtoupper($request->string('currency', 'all')->trim()->toString());
        $dateFrom = $request->string('date_from')->trim()->toString();
        $dateTo = $request->string('date_to')->trim()->toString();

        $invoiceQuery = PlatformInvoice::query()
            ->with(['company', 'license', 'createdBy', 'reconciledBy'])
            ->orderByDesc('issued_at')
            ->orderByDesc('id');

        if ($search !== '') {
            $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], strtolower($search));
            $like = "%{$escaped}%";
            $invoiceQuery->where(function (Builder $q) use ($like): void {
                $q->whereRaw('LOWER(invoice_number) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(concept) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(payment_reference, \'\')) LIKE ?', [$like])
                    ->orWhereHas('company', function (Builder $cq) use ($like): void {
                        $cq->whereRaw('LOWER(legal_name) LIKE ?', [$like])
                            ->orWhereRaw('LOWER(COALESCE(trade_name, \'\')) LIKE ?', [$like])
                            ->orWhereRaw('LOWER(tax_id) LIKE ?', [$like])
                            ->orWhereRaw('LOWER(slug) LIKE ?', [$like]);
                    });
            });
        }

        if ($companySlug !== '' && $companySlug !== 'all') {
            $invoiceQuery->whereHas('company', fn (Builder $cq) => $cq->where('slug', $companySlug));
        }

        if (in_array($invoiceTypeFilter, [InvoiceType::Subscription->value, InvoiceType::Extraordinary->value], true)) {
            $invoiceQuery->where('invoice_type', $invoiceTypeFilter);
        }

        if (in_array($currencyFilter, ['PEN', 'USD'], true)) {
            $invoiceQuery->where('currency_code', $currencyFilter);
        }

        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom) === 1) {
            $invoiceQuery->whereDate('issued_at', '>=', $dateFrom);
        }

        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo) === 1) {
            $invoiceQuery->whereDate('issued_at', '<=', $dateTo);
        }

        if ($statusFilter !== '' && $statusFilter !== 'all') {
            $today = now()->toDateString();

            if ($statusFilter === InvoiceStatus::Overdue->value) {
                $invoiceQuery->where(function (Builder $q) use ($today): void {
                    $q->where('status', InvoiceStatus::Overdue->value)
                        ->orWhere(function (Builder $sq) use ($today): void {
                            $sq->where('status', InvoiceStatus::Pending->value)
                                ->whereDate('due_at', '<', $today);
                        });
                });
            } elseif ($statusFilter === InvoiceStatus::Pending->value) {
                $invoiceQuery->where('status', InvoiceStatus::Pending->value)
                    ->whereDate('due_at', '>=', $today);
            } else {
                $invoiceQuery->where('status', $statusFilter);
            }
        }

        return $invoiceQuery;
    }

    /**
     * Neutralize potential spreadsheet formula injection in exported CSV cells.
     */
    protected function sanitizeCsvCell(string $value): string
    {
        if ($value !== '' && in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$value;
        }

        return $value;
    }
}
