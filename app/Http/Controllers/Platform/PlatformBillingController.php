<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Access\Services\PlatformAuthorizationService;
use App\Modules\Companies\Models\Company;
use App\Modules\Licensing\Enums\InvoiceStatus;
use App\Modules\Licensing\Http\Requests\RecordInvoicePaymentRequest;
use App\Modules\Licensing\Http\Requests\SaveSubscriptionPlanRequest;
use App\Modules\Licensing\Http\Requests\StorePlatformInvoiceRequest;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Licensing\Models\PlatformInvoice;
use App\Modules\Licensing\Models\SubscriptionPlan;
use App\Modules\Licensing\Services\PlatformBillingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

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

        $search = $request->string('search')->trim()->toString();
        $statusFilter = $request->string('status', 'all')->trim()->toString();
        $companySlug = $request->string('company', 'all')->trim()->toString();

        $invoiceQuery = PlatformInvoice::query()
            ->with(['company', 'license', 'createdBy'])
            ->orderByDesc('issued_at')
            ->orderByDesc('id');

        if ($search !== '') {
            $like = '%'.strtolower($search).'%';
            $invoiceQuery->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(invoice_number) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(concept) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(payment_reference, \'\')) LIKE ?', [$like])
                    ->orWhereHas('company', function ($cq) use ($like) {
                        $cq->whereRaw('LOWER(legal_name) LIKE ?', [$like])
                            ->orWhereRaw('LOWER(tax_id) LIKE ?', [$like])
                            ->orWhereRaw('LOWER(slug) LIKE ?', [$like]);
                    });
            });
        }

        if ($companySlug !== '' && $companySlug !== 'all') {
            $invoiceQuery->whereHas('company', fn ($cq) => $cq->where('slug', $companySlug));
        }

        if ($statusFilter !== '' && $statusFilter !== 'all') {
            if ($statusFilter === InvoiceStatus::Overdue->value) {
                $today = now()->toDateString();
                $invoiceQuery->where(function ($q) use ($today) {
                    $q->where('status', InvoiceStatus::Overdue->value)
                        ->orWhere(function ($sq) use ($today) {
                            $sq->where('status', InvoiceStatus::Pending->value)
                                ->whereDate('due_at', '<', $today);
                        });
                });
            } else {
                $invoiceQuery->where('status', $statusFilter);
            }
        }

        $invoices = $invoiceQuery->get()->map(function (PlatformInvoice $invoice) {
            $effectiveStatus = $invoice->isOverdue() ? InvoiceStatus::Overdue->value : $invoice->status->value;

            return [
                'id' => $invoice->id,
                'company_id' => $invoice->company_id,
                'license_id' => $invoice->license_id,
                'invoice_number' => $invoice->invoice_number,
                'concept' => $invoice->concept,
                'currency_code' => $invoice->currency_code,
                'subtotal' => (float) $invoice->subtotal,
                'tax_amount' => (float) $invoice->tax_amount,
                'total_amount' => (float) $invoice->total_amount,
                'status' => $effectiveStatus,
                'issued_at' => $invoice->issued_at->toDateString(),
                'due_at' => $invoice->due_at->toDateString(),
                'paid_at' => $invoice->paid_at?->toIso8601String(),
                'payment_method' => $invoice->payment_method,
                'payment_reference' => $invoice->payment_reference,
                'notes' => $invoice->notes,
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
        });

        $plans = SubscriptionPlan::query()
            ->with(['modules'])
            ->withCount('licenses')
            ->orderBy('price')
            ->get()
            ->map(fn (SubscriptionPlan $plan) => [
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
                'modules' => $plan->modules->map(fn (Module $module) => [
                    'id' => $module->id,
                    'name' => $module->name,
                    'slug' => $module->slug,
                    'is_core' => $module->is_core,
                ])->values(),
                'module_ids' => $plan->modules->pluck('id')->map(fn ($id): int => (int) $id)->values()->all(),
            ]);

        $companies = Company::query()
            ->with(['licenses' => fn ($q) => $q->orderByDesc('starts_at')])
            ->orderBy('legal_name')
            ->get()
            ->map(fn (Company $company) => [
                'id' => $company->id,
                'legal_name' => $company->legal_name,
                'trade_name' => $company->trade_name,
                'slug' => $company->slug,
                'tax_id_type' => $company->tax_id_type,
                'tax_id' => $company->tax_id,
                'licenses' => $company->licenses->map(fn (License $license) => [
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
            ->map(fn (Module $module) => [
                'id' => $module->id,
                'name' => $module->name,
                'slug' => $module->slug,
                'description' => $module->description,
                'is_core' => $module->is_core,
                'status' => $module->status,
                'dependencies' => $module->dependencies->map(fn (Module $dep) => [
                    'id' => $dep->id,
                    'name' => $dep->name,
                    'slug' => $dep->slug,
                ])->values(),
                'dependents' => $module->dependents->map(fn (Module $dep) => [
                    'id' => $dep->id,
                    'name' => $dep->name,
                    'slug' => $dep->slug,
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
            'plans' => $plans,
            'companies' => $companies,
            'modulesCatalog' => $modulesCatalog,
            'filters' => [
                'search' => $search,
                'status' => $statusFilter === '' ? 'all' : $statusFilter,
                'company' => $companySlug === '' ? 'all' : $companySlug,
            ],
            'can' => $can,
        ];

        if ($request->wantsJson()) {
            return response()->json($payload);
        }

        return Inertia::render('platform/billing/index', $payload);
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
     * Issue a new B2B platform invoice to a customer company.
     */
    public function storeInvoice(StorePlatformInvoiceRequest $request): RedirectResponse|JsonResponse
    {
        /** @var array{
         *     company_id: int,
         *     license_id?: int|null,
         *     invoice_number?: string|null,
         *     concept: string,
         *     currency_code?: string|null,
         *     total_amount: float|int|string,
         *     include_igv?: bool,
         *     issued_at?: string|null,
         *     due_at?: string|null,
         *     mark_as_paid?: bool,
         *     payment_method?: string|null,
         *     payment_reference?: string|null,
         *     notes?: string|null
         * } $validated
         */
        $validated = $request->validated();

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
                'message' => 'Factura / orden de cobro emitida exitosamente.',
                'invoice' => [
                    'id' => $invoice->id,
                    'invoice_number' => $invoice->invoice_number,
                    'total_amount' => (float) $invoice->total_amount,
                    'status' => $invoice->status->value,
                ],
            ], 201);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Documento [{$invoice->invoice_number}] emitido para [{$company->legal_name}].",
        ]);

        return back();
    }

    /**
     * Record a payment against a platform invoice.
     */
    public function recordPayment(RecordInvoicePaymentRequest $request, PlatformInvoice $invoice): RedirectResponse|JsonResponse
    {
        /** @var array{
         *     payment_method: string,
         *     payment_reference?: string|null,
         *     paid_at?: string|null,
         *     notes?: string|null
         * } $validated
         */
        $validated = $request->validated();

        $updated = $this->billingService->recordPayment(
            invoice: $invoice,
            data: $validated,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Pago registrado exitosamente.',
                'invoice' => [
                    'id' => $updated->id,
                    'invoice_number' => $updated->invoice_number,
                    'status' => $updated->status->value,
                    'paid_at' => $updated->paid_at?->toIso8601String(),
                ],
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Pago registrado sobre el documento [{$updated->invoice_number}].",
        ]);

        return back();
    }

    /**
     * Void a platform invoice.
     */
    public function voidInvoice(Request $request, PlatformInvoice $invoice): RedirectResponse|JsonResponse
    {
        $reason = $request->string('reason')->trim()->toString() ?: null;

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
}
