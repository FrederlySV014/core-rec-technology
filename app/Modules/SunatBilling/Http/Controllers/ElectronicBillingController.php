<?php

namespace App\Modules\SunatBilling\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Companies\Models\Company;
use App\Modules\Sales\Models\SalesNote;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\SunatBilling\Enums\ElectronicDocumentType;
use App\Modules\SunatBilling\Http\Requests\StoreBillingSeriesRequest;
use App\Modules\SunatBilling\Http\Requests\UpdateBillingSettingsRequest;
use App\Modules\SunatBilling\Models\BillingSeries;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use App\Modules\SunatBilling\Services\ElectronicBillingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ElectronicBillingController extends Controller
{
    public function __construct(
        protected ElectronicBillingService $billingService
    ) {}

    public function index(Request $request, Company $company): Response|JsonResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;

        $settings = $this->billingService->getOrCreateSettings($effectiveCompany);
        $series = BillingSeries::orderBy('document_type')->orderBy('series')->get();
        $documents = ElectronicDocument::with(['salesOrder', 'salesNote'])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(100)
            ->get();

        $salesNotes = SalesNote::with(['customer', 'warehouse'])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get();

        $canIssue = $context instanceof CompanyContext ? $context->hasPermission('billing.invoices.issue') : false;
        $canCancel = $context instanceof CompanyContext ? $context->hasPermission('billing.invoices.cancel') : false;

        $props = [
            'company' => [
                'legal_name' => $effectiveCompany->legal_name,
                'trade_name' => $effectiveCompany->trade_name,
                'slug' => $effectiveCompany->slug,
                'tax_id' => $effectiveCompany->tax_id,
            ],
            'settings' => [
                'provider' => $settings->provider->value,
                'environment' => $settings->environment->value,
                'issuer_ruc' => $settings->issuer_ruc,
                'issuer_legal_name' => $settings->issuer_legal_name,
                'issuer_trade_name' => $settings->issuer_trade_name,
                'issuer_address' => $settings->issuer_address,
                'ubigeo' => $settings->ubigeo,
                'sol_user' => $settings->sol_user,
                'has_sol_password' => ! empty($settings->sol_password),
                'has_certificate' => ! empty($settings->certificate_pem),
                'pse_endpoint_url' => $settings->pse_endpoint_url,
                'has_pse_token' => ! empty($settings->pse_api_token),
                'is_active' => $settings->is_active,
            ],
            'series' => $series->map(fn (BillingSeries $s) => [
                'id' => $s->id,
                'document_type' => $s->document_type->value,
                'document_type_label' => $s->document_type->label(),
                'series' => $s->series,
                'current_correlative' => $s->current_correlative,
                'is_default' => $s->is_default,
                'is_active' => $s->is_active,
            ]),
            'documents' => $documents->map(fn (ElectronicDocument $d) => [
                'id' => $d->id,
                'document_type' => $d->document_type->value,
                'document_type_label' => $d->document_type->label(),
                'full_number' => $d->full_number,
                'customer_name' => $d->customer_name,
                'customer_document_number' => $d->customer_document_number,
                'currency_code' => $d->currency_code,
                'subtotal' => (float) $d->subtotal,
                'tax_amount' => (float) $d->tax_amount,
                'total_amount' => (float) $d->total_amount,
                'provider' => $d->provider->value,
                'environment' => $d->environment->value,
                'status' => $d->status->value,
                'status_label' => $d->status->label(),
                'sunat_response_code' => $d->sunat_response_code,
                'sunat_response_description' => $d->sunat_response_description,
                'has_xml' => ! empty($d->xml_path),
                'has_cdr' => ! empty($d->cdr_path),
                'source_label' => $d->salesOrder !== null
                    ? $d->salesOrder->order_number
                    : ($d->salesNote !== null ? $d->salesNote->note_number : '—'),
                'issued_at' => $d->issued_at?->toIso8601String(),
            ]),
            'sales_notes' => $salesNotes->map(fn (SalesNote $n) => [
                'id' => $n->id,
                'note_number' => $n->note_number,
                'customer_name' => $n->customer !== null ? $n->customer->name : 'Clientes Varios',
                'customer_doc_type' => $n->customer?->document_type->value,
                'customer_doc_number' => $n->customer?->document_number,
                'warehouse_name' => $n->warehouse->name,
                'currency_code' => $n->currency_code,
                'total_amount' => (float) $n->total_amount,
                'status' => $n->status->value,
                'status_label' => $n->status->label(),
                'created_at' => $n->created_at?->toIso8601String(),
            ]),
            'permissions' => [
                'can_issue' => $canIssue,
                'can_cancel' => $canCancel,
            ],
            'is_read_only' => $context instanceof CompanyContext ? $context->isReadOnly : false,
        ];

        if ($request->wantsJson()) {
            return response()->json($props);
        }

        return Inertia::render('company/billing/index', $props);
    }

    public function updateSettings(UpdateBillingSettingsRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $validated = $request->validated();
        $settings = $this->billingService->getOrCreateSettings($company);

        $updateData = [
            'provider' => $validated['provider'],
            'environment' => $validated['environment'],
            'issuer_ruc' => $validated['issuer_ruc'],
            'issuer_legal_name' => $validated['issuer_legal_name'],
            'issuer_trade_name' => $validated['issuer_trade_name'] ?? null,
            'issuer_address' => $validated['issuer_address'] ?? null,
            'ubigeo' => $validated['ubigeo'] ?? null,
            'sol_user' => $validated['sol_user'] ?? null,
            'pse_endpoint_url' => $validated['pse_endpoint_url'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
        ];

        if (! empty($validated['sol_password'])) {
            $updateData['sol_password'] = $validated['sol_password'];
        }
        if (! empty($validated['certificate_pem'])) {
            $updateData['certificate_pem'] = $validated['certificate_pem'];
        }
        if (! empty($validated['certificate_password'])) {
            $updateData['certificate_password'] = $validated['certificate_password'];
        }
        if (! empty($validated['pse_api_token'])) {
            $updateData['pse_api_token'] = $validated['pse_api_token'];
        }

        $settings->update($updateData);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Configuración de facturación electrónica actualizada.',
            ]);
        }

        return back()->with('success', 'Configuración de facturación electrónica actualizada.');
    }

    public function storeSeries(StoreBillingSeriesRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $validated = $request->validated();
        $isDefault = (bool) ($validated['is_default'] ?? false);

        if ($isDefault) {
            BillingSeries::where('document_type', $validated['document_type'])->update(['is_default' => false]);
        }

        $series = BillingSeries::create([
            'document_type' => $validated['document_type'],
            'series' => strtoupper((string) $validated['series']),
            'current_correlative' => (int) ($validated['current_correlative'] ?? 0),
            'is_default' => $isDefault,
            'is_active' => true,
        ]);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'series' => $series,
            ], 201);
        }

        return back()->with('success', "Serie {$series->series} registrada.");
    }

    public function issueFromOrder(Request $request, Company $company, int|string $order): JsonResponse|RedirectResponse
    {
        $validated = $request->validate([
            'document_type' => ['required', Rule::in([ElectronicDocumentType::Invoice->value, ElectronicDocumentType::Receipt->value])],
            'series' => ['nullable', 'string', 'max:10'],
        ]);

        /** @var SalesOrder $record */
        $record = SalesOrder::findOrFail((int) $order);
        $doc = $this->billingService->issueFromSalesOrder(
            company: $company,
            order: $record,
            docType: ElectronicDocumentType::from((string) $validated['document_type']),
            seriesCode: $validated['series'] ?? null,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Comprobante {$doc->full_number} emitido.",
                'document' => [
                    'id' => $doc->id,
                    'full_number' => $doc->full_number,
                    'status' => $doc->status->value,
                    'sunat_response_code' => $doc->sunat_response_code,
                    'sunat_response_description' => $doc->sunat_response_description,
                    'xml_path' => $doc->xml_path,
                    'cdr_path' => $doc->cdr_path,
                ],
            ], 201);
        }

        return back()->with('success', "Comprobante {$doc->full_number} emitido ({$doc->status->label()}).");
    }

    public function formalizeNote(Request $request, Company $company, int|string $note): JsonResponse|RedirectResponse
    {
        $validated = $request->validate([
            'document_type' => ['required', Rule::in([ElectronicDocumentType::Invoice->value, ElectronicDocumentType::Receipt->value])],
            'series' => ['nullable', 'string', 'max:10'],
        ]);

        /** @var SalesNote $record */
        $record = SalesNote::findOrFail((int) $note);
        $doc = $this->billingService->formalizeSalesNote(
            company: $company,
            note: $record,
            docType: ElectronicDocumentType::from((string) $validated['document_type']),
            seriesCode: $validated['series'] ?? null,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Nota formalizada con comprobante {$doc->full_number}.",
                'document' => [
                    'id' => $doc->id,
                    'full_number' => $doc->full_number,
                    'status' => $doc->status->value,
                    'xml_path' => $doc->xml_path,
                    'cdr_path' => $doc->cdr_path,
                ],
            ], 201);
        }

        return back()->with('success', "Nota formalizada con comprobante {$doc->full_number}.");
    }

    public function downloadXml(Request $request, Company $company, int|string $document): HttpResponse
    {
        /** @var ElectronicDocument $doc */
        $doc = ElectronicDocument::findOrFail((int) $document);

        if (! $doc->xml_path || ! Storage::disk('local')->exists($doc->xml_path)) {
            abort(404, 'El archivo XML del comprobante no fue encontrado.');
        }

        return response(
            (string) Storage::disk('local')->get($doc->xml_path),
            200,
            [
                'Content-Type' => 'application/xml; charset=utf-8',
                'Content-Disposition' => 'attachment; filename="'.$doc->full_number.'.xml"',
            ]
        );
    }

    public function downloadCdr(Request $request, Company $company, int|string $document): HttpResponse
    {
        /** @var ElectronicDocument $doc */
        $doc = ElectronicDocument::findOrFail((int) $document);

        if (! $doc->cdr_path || ! Storage::disk('local')->exists($doc->cdr_path)) {
            abort(404, 'La constancia de recepción (CDR) no fue encontrada.');
        }

        return response(
            (string) Storage::disk('local')->get($doc->cdr_path),
            200,
            [
                'Content-Type' => 'application/xml; charset=utf-8',
                'Content-Disposition' => 'attachment; filename="R-'.$doc->full_number.'.xml"',
            ]
        );
    }

    public function queryStatus(Request $request, Company $company, int|string $document): JsonResponse|RedirectResponse
    {
        /** @var ElectronicDocument $doc */
        $doc = ElectronicDocument::findOrFail((int) $document);
        $updated = $this->billingService->queryDocumentStatus($company, $doc);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'document' => [
                    'id' => $updated->id,
                    'full_number' => $updated->full_number,
                    'status' => $updated->status->value,
                    'sunat_response_code' => $updated->sunat_response_code,
                    'sunat_response_description' => $updated->sunat_response_description,
                ],
            ]);
        }

        return back()->with('success', "Estado actualizado para {$updated->full_number}: {$updated->status->label()}.");
    }

    public function retry(Request $request, Company $company, int|string $document): JsonResponse|RedirectResponse
    {
        /** @var ElectronicDocument $doc */
        $doc = ElectronicDocument::findOrFail((int) $document);
        $retried = $this->billingService->retryEmission($company, $doc);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'document' => [
                    'id' => $retried->id,
                    'full_number' => $retried->full_number,
                    'status' => $retried->status->value,
                    'attempts_count' => $retried->attempts_count,
                    'sunat_response_code' => $retried->sunat_response_code,
                    'sunat_response_description' => $retried->sunat_response_description,
                    'cdr_path' => $retried->cdr_path,
                ],
            ]);
        }

        return back()->with('success', "Reintento #{$retried->attempts_count} ejecutado para {$retried->full_number}.");
    }

    public function issueCreditNote(Request $request, Company $company, int|string $document): JsonResponse|RedirectResponse
    {
        $validated = $request->validate([
            'reason_code' => ['required', 'string', 'max:10'],
            'reason_description' => ['required', 'string', 'max:255'],
            'amount' => ['nullable', 'numeric', 'gt:0'],
            'restock' => ['nullable', 'boolean'],
        ]);

        /** @var ElectronicDocument $original */
        $original = ElectronicDocument::findOrFail((int) $document);

        $creditNote = $this->billingService->issueCreditNote(
            company: $company,
            original: $original,
            reasonCode: (string) $validated['reason_code'],
            reasonDescription: (string) $validated['reason_description'],
            overrideTotal: isset($validated['amount']) ? (float) $validated['amount'] : null,
            restock: (bool) ($validated['restock'] ?? false),
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'document' => [
                    'id' => $creditNote->id,
                    'full_number' => $creditNote->full_number,
                    'document_type' => $creditNote->document_type->value,
                    'status' => $creditNote->status->value,
                    'total_amount' => (float) $creditNote->total_amount,
                    'xml_path' => $creditNote->xml_path,
                    'cdr_path' => $creditNote->cdr_path,
                ],
            ], 201);
        }

        return back()->with('success', "Nota de Crédito {$creditNote->full_number} emitida exitosamente.");
    }

    public function issueDebitNote(Request $request, Company $company, int|string $document): JsonResponse|RedirectResponse
    {
        $validated = $request->validate([
            'reason_code' => ['required', 'string', 'max:10'],
            'reason_description' => ['required', 'string', 'max:255'],
            'amount' => ['required', 'numeric', 'gt:0'],
        ]);

        /** @var ElectronicDocument $original */
        $original = ElectronicDocument::findOrFail((int) $document);

        $debitNote = $this->billingService->issueDebitNote(
            company: $company,
            original: $original,
            reasonCode: (string) $validated['reason_code'],
            reasonDescription: (string) $validated['reason_description'],
            amount: (float) $validated['amount'],
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'document' => [
                    'id' => $debitNote->id,
                    'full_number' => $debitNote->full_number,
                    'document_type' => $debitNote->document_type->value,
                    'status' => $debitNote->status->value,
                    'total_amount' => (float) $debitNote->total_amount,
                    'xml_path' => $debitNote->xml_path,
                ],
            ], 201);
        }

        return back()->with('success', "Nota de Débito {$debitNote->full_number} emitida exitosamente.");
    }

    public function void(Request $request, Company $company, int|string $document): JsonResponse|RedirectResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:255'],
        ]);

        /** @var ElectronicDocument $doc */
        $doc = ElectronicDocument::findOrFail((int) $document);
        $voided = $this->billingService->voidDocument($company, $doc, (string) $validated['reason'], $request->user());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'document' => [
                    'id' => $voided->id,
                    'full_number' => $voided->full_number,
                    'status' => $voided->status->value,
                    'sunat_ticket' => $voided->sunat_ticket,
                ],
            ]);
        }

        return back()->with('success', "Comunicación de baja {$voided->sunat_ticket} registrada para {$voided->full_number}.");
    }
}
