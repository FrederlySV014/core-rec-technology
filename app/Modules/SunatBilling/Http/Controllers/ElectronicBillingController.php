<?php

namespace App\Modules\SunatBilling\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Sales\Enums\SalesNoteStatus;
use App\Modules\Sales\Enums\SalesOrderStatus;
use App\Modules\Sales\Models\SalesNote;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\SunatBilling\Enums\ElectronicDocumentStatus;
use App\Modules\SunatBilling\Enums\ElectronicDocumentType;
use App\Modules\SunatBilling\Http\Requests\StoreBillingSeriesRequest;
use App\Modules\SunatBilling\Http\Requests\UpdateBillingSettingsRequest;
use App\Modules\SunatBilling\Models\BillingSeries;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use App\Modules\SunatBilling\Models\ElectronicDocumentItem;
use App\Modules\SunatBilling\Services\ElectronicBillingService;
use App\Modules\SunatBilling\Services\XmlDigitalSigner;
use App\Modules\SunatBilling\Support\AmountInWordsConverter;
use App\Modules\SunatBilling\Support\SunatCatalogs;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ElectronicBillingController extends Controller
{
    public function __construct(
        protected ElectronicBillingService $billingService,
        protected XmlDigitalSigner $xmlSigner
    ) {}

    public function index(Request $request, Company $company): Response|JsonResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;
        $companyCurrency = CountryFiscalRegistry::currencyForCountry($effectiveCompany->country_code);

        $settings = $this->billingService->getOrCreateSettings($effectiveCompany);
        $series = BillingSeries::orderBy('document_type')->orderByDesc('is_default')->orderBy('series')->get();

        $search = $request->string('search')->trim()->toString();
        $docTypeFilter = $request->string('document_type', 'all')->toString();
        $statusFilter = $request->string('status', 'all')->toString();
        $dateFilter = $request->string('date')->trim()->toString();

        $documentsQuery = ElectronicDocument::with(['salesOrder', 'salesNote', 'relatedDocument'])
            ->withSum([
                'creditNotes as credited_amount' => fn ($q) => $q->whereNotIn('status', [
                    ElectronicDocumentStatus::Rejected->value,
                    ElectronicDocumentStatus::Voided->value,
                ]),
            ], 'total_amount')
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($search !== '') {
            $documentsQuery->where(function ($q) use ($search) {
                $q->where('full_number', 'ilike', "%{$search}%")
                    ->orWhere('customer_name', 'ilike', "%{$search}%")
                    ->orWhere('customer_document_number', 'ilike', "%{$search}%");
            });
        }

        if ($docTypeFilter !== '' && $docTypeFilter !== 'all') {
            $documentsQuery->where('document_type', $docTypeFilter);
        }

        if ($statusFilter !== '' && $statusFilter !== 'all') {
            $documentsQuery->where('status', $statusFilter);
        }

        if ($dateFilter !== '') {
            $documentsQuery->whereDate('issued_at', $dateFilter);
        }

        $documents = $documentsQuery->limit(100)->get();

        $salesNotes = SalesNote::with(['customer', 'warehouse'])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get();

        $pendingSalesOrders = SalesOrder::with(['customer', 'warehouse'])
            ->where('status', SalesOrderStatus::Completed)
            ->whereDoesntHave('electronicDocuments', fn ($q) => $q
                ->whereIn('document_type', [ElectronicDocumentType::Invoice->value, ElectronicDocumentType::Receipt->value])
                ->whereNotIn('status', [ElectronicDocumentStatus::Rejected->value, ElectronicDocumentStatus::Voided->value]))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get();

        $todayStart = Carbon::today();
        $monthStart = Carbon::now()->startOfMonth();

        $acceptedCount = ElectronicDocument::whereIn('status', [
            ElectronicDocumentStatus::Accepted->value,
            ElectronicDocumentStatus::Observed->value,
        ])->count();
        $pendingOrRejectedCount = ElectronicDocument::whereIn('status', [
            ElectronicDocumentStatus::Pending->value,
            ElectronicDocumentStatus::Sent->value,
            ElectronicDocumentStatus::Rejected->value,
        ])->count();
        $voidedCount = ElectronicDocument::where('status', ElectronicDocumentStatus::Voided->value)->count();
        $monthBilledTotal = (float) ElectronicDocument::whereIn('document_type', [
            ElectronicDocumentType::Invoice->value,
            ElectronicDocumentType::Receipt->value,
        ])
            ->whereIn('status', [
                ElectronicDocumentStatus::Accepted->value,
                ElectronicDocumentStatus::Observed->value,
            ])
            ->where('issued_at', '>=', $monthStart)
            ->sum('total_amount');

        $pendingOrdersCount = SalesOrder::where('status', SalesOrderStatus::Completed)
            ->whereDoesntHave('electronicDocuments', fn ($q) => $q
                ->whereIn('document_type', [ElectronicDocumentType::Invoice->value, ElectronicDocumentType::Receipt->value])
                ->whereNotIn('status', [ElectronicDocumentStatus::Rejected->value, ElectronicDocumentStatus::Voided->value]))
            ->count();
        $pendingNotesCount = SalesNote::where('status', SalesNoteStatus::Issued)->count();

        $canIssue = $context instanceof CompanyContext ? $context->hasPermission('billing.invoices.issue') : false;
        $canCancel = $context instanceof CompanyContext ? $context->hasPermission('billing.invoices.cancel') : false;

        $props = [
            'company' => [
                'legal_name' => $effectiveCompany->legal_name,
                'trade_name' => $effectiveCompany->trade_name,
                'slug' => $effectiveCompany->slug,
                'tax_id' => $effectiveCompany->tax_id,
                'currency' => $companyCurrency,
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
                'certificate_info' => $this->xmlSigner->inspectCertificate($settings->certificate_pem),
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
            'documents' => $documents->map(function (ElectronicDocument $d) use ($settings, $todayStart) {
                $issuedDate = ($d->issued_at ?? $d->created_at ?? now())->copy()->startOfDay();
                $daysSinceIssue = (int) $issuedDate->diffInDays($todayStart);
                $usesSummary = SunatCatalogs::usesSummaryVoid($d);
                $sendDeadlineDays = $usesSummary
                    ? SunatCatalogs::BOLETA_SUMMARY_DEADLINE_DAYS
                    : SunatCatalogs::FACTURA_SEND_DEADLINE_DAYS;

                $isUnconfirmed = in_array($d->status, [
                    ElectronicDocumentStatus::Pending,
                    ElectronicDocumentStatus::Sent,
                    ElectronicDocumentStatus::Rejected,
                ], true);

                $credited = (float) ($d->getAttribute('credited_amount') ?? 0.0);
                $remainingCreditable = max(0.0, round((float) $d->total_amount - $credited, 4));

                return [
                    'id' => $d->id,
                    'document_type' => $d->document_type->value,
                    'document_type_label' => $d->document_type->label(),
                    'series' => $d->series,
                    'full_number' => $d->full_number,
                    'customer_name' => $d->customer_name,
                    'customer_document_type' => $d->customer_document_type,
                    'customer_document_number' => $d->customer_document_number,
                    'currency_code' => $d->currency_code,
                    'payment_terms' => $d->payment_terms,
                    'installments' => $d->installments ?? [],
                    'subtotal' => (float) $d->subtotal,
                    'tax_amount' => (float) $d->tax_amount,
                    'total_amount' => (float) $d->total_amount,
                    'amount_in_words' => $d->amount_in_words ?: AmountInWordsConverter::convert((float) $d->total_amount, $d->currency_code),
                    'credited_amount' => $credited,
                    'remaining_creditable_amount' => $remainingCreditable,
                    'provider' => $d->provider->value,
                    'environment' => $d->environment->value,
                    'status' => $d->status->value,
                    'status_label' => $d->status->label(),
                    'sunat_response_code' => $d->sunat_response_code,
                    'sunat_response_description' => $d->sunat_response_description,
                    'sunat_ticket' => $d->sunat_ticket,
                    'hash_cpe' => $d->hash_cpe,
                    'qr_payload' => SunatCatalogs::buildQrPayload($d, $settings),
                    'has_xml' => ! empty($d->xml_path),
                    'has_cdr' => ! empty($d->cdr_path),
                    'has_summary_xml' => ! empty($d->summary_xml_path),
                    'days_since_issue' => $daysSinceIssue,
                    'deadline_days' => $sendDeadlineDays,
                    'is_near_deadline' => $isUnconfirmed && $daysSinceIssue >= ($sendDeadlineDays - 1),
                    'can_void' => in_array($d->status, [ElectronicDocumentStatus::Accepted, ElectronicDocumentStatus::Observed], true)
                        && $daysSinceIssue <= SunatCatalogs::VOID_DEADLINE_DAYS,
                    'source_label' => $d->salesOrder !== null
                        ? $d->salesOrder->order_number
                        : ($d->salesNote !== null
                            ? $d->salesNote->note_number
                            : ($d->relatedDocument !== null ? $d->relatedDocument->full_number : '—')),
                    'issued_at' => $d->issued_at?->toIso8601String(),
                ];
            }),
            'pending_sales_orders' => $pendingSalesOrders->map(fn (SalesOrder $o) => [
                'id' => $o->id,
                'order_number' => $o->order_number,
                'customer_name' => $o->customer !== null ? $o->customer->name : 'Clientes Varios',
                'customer_doc_type' => $o->customer?->document_type->value,
                'customer_doc_number' => $o->customer?->document_number,
                'warehouse_name' => $o->warehouse->name,
                'currency_code' => $o->currency_code,
                'payment_method_label' => $o->payment_method->label(),
                'total_amount' => (float) $o->total_amount,
                'created_at' => $o->created_at?->toIso8601String(),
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
            'catalogs' => [
                'credit_note_reasons' => collect(SunatCatalogs::CREDIT_NOTE_REASONS)
                    ->map(fn (string $label, int|string $code) => ['code' => (string) $code, 'label' => $label])
                    ->values(),
                'debit_note_reasons' => collect(SunatCatalogs::DEBIT_NOTE_REASONS)
                    ->map(fn (string $label, int|string $code) => ['code' => (string) $code, 'label' => $label])
                    ->values(),
            ],
            'stats' => [
                'accepted_count' => $acceptedCount,
                'pending_rejected_count' => $pendingOrRejectedCount,
                'voided_count' => $voidedCount,
                'month_billed_total' => $monthBilledTotal,
                'pending_orders_count' => $pendingOrdersCount,
                'pending_notes_count' => $pendingNotesCount,
            ],
            'filters' => [
                'search' => $search,
                'document_type' => $docTypeFilter,
                'status' => $statusFilter,
                'date' => $dateFilter,
            ],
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
        if ($request->hasFile('certificate_file')) {
            /** @var UploadedFile $certFile */
            $certFile = $request->file('certificate_file');
            $ext = strtolower($certFile->getClientOriginalExtension());
            $rawContent = (string) file_get_contents($certFile->getRealPath());

            if (in_array($ext, ['pfx', 'p12'], true)) {
                $pem = $this->xmlSigner->extractPemFromPkcs12(
                    $rawContent,
                    (string) ($validated['certificate_password'] ?? '')
                );
                $updateData['certificate_pem'] = $pem;
                $updateData['certificate_password'] = null;
            } else {
                if (@openssl_x509_read($rawContent) === false) {
                    throw ValidationException::withMessages([
                        'certificate_file' => 'El archivo cargado no corresponde a un certificado PEM/X.509 válido.',
                    ]);
                }
                $updateData['certificate_pem'] = $rawContent;
                if (! empty($validated['certificate_password'])) {
                    $updateData['certificate_password'] = $validated['certificate_password'];
                }
            }
        } elseif (! empty($validated['certificate_pem'])) {
            $updateData['certificate_pem'] = $validated['certificate_pem'];
            if (! empty($validated['certificate_password'])) {
                $updateData['certificate_password'] = $validated['certificate_password'];
            }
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

        /** @var BillingSeries $series */
        $series = DB::connection('tenant')->transaction(function () use ($validated, $isDefault) {
            if ($isDefault) {
                BillingSeries::where('document_type', $validated['document_type'])->update(['is_default' => false]);
            }

            return BillingSeries::create([
                'document_type' => $validated['document_type'],
                'series' => strtoupper((string) $validated['series']),
                'current_correlative' => (int) ($validated['current_correlative'] ?? 0),
                'is_default' => $isDefault,
                'is_active' => true,
            ]);
        });

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'series' => $series,
            ], 201);
        }

        return back()->with('success', "Serie {$series->series} registrada.");
    }

    public function updateSeries(Request $request, Company $company, int|string $series): JsonResponse|RedirectResponse
    {
        $validated = $request->validate([
            'is_active' => ['nullable', 'boolean'],
            'is_default' => ['nullable', 'boolean'],
        ]);

        /** @var BillingSeries $updated */
        $updated = DB::connection('tenant')->transaction(function () use ($series, $validated) {
            /** @var BillingSeries $record */
            $record = BillingSeries::where('id', (int) $series)->lockForUpdate()->firstOrFail();

            $setDefault = array_key_exists('is_default', $validated) ? (bool) $validated['is_default'] : $record->is_default;
            $setActive = array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : $record->is_active;

            if ($setDefault) {
                BillingSeries::where('document_type', $record->document_type->value)
                    ->where('id', '!=', $record->id)
                    ->update(['is_default' => false]);
                $setActive = true;
            }

            $record->update([
                'is_default' => $setDefault,
                'is_active' => $setActive,
            ]);

            return $record->fresh();
        });

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'series' => $updated,
            ]);
        }

        return back()->with('success', "Serie {$updated->series} actualizada.");
    }

    public function issueFromOrder(Request $request, Company $company, int|string $order): JsonResponse|RedirectResponse
    {
        $validated = $request->validate([
            'document_type' => ['required', Rule::in([ElectronicDocumentType::Invoice->value, ElectronicDocumentType::Receipt->value])],
            'series' => ['nullable', 'string', 'max:10'],
            'payment_terms' => ['nullable', 'string', Rule::in(['contado', 'credito'])],
            'installments' => ['nullable', 'array'],
            'installments.*.amount' => ['required_with:installments', 'numeric', 'gt:0'],
            'installments.*.due_date' => ['required_with:installments', 'date_format:Y-m-d'],
        ]);

        /** @var SalesOrder $record */
        $record = SalesOrder::findOrFail((int) $order);

        /** @var list<array{amount: float, due_date: string}>|null $installments */
        $installments = $validated['installments'] ?? null;

        $doc = $this->billingService->issueFromSalesOrder(
            company: $company,
            order: $record,
            docType: ElectronicDocumentType::from((string) $validated['document_type']),
            seriesCode: $validated['series'] ?? null,
            actor: $request->user(),
            paymentTerms: (string) ($validated['payment_terms'] ?? 'contado'),
            installments: $installments
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Comprobante {$doc->full_number} emitido.",
                'document' => [
                    'id' => $doc->id,
                    'full_number' => $doc->full_number,
                    'status' => $doc->status->value,
                    'payment_terms' => $doc->payment_terms,
                    'installments' => $doc->installments,
                    'amount_in_words' => $doc->amount_in_words,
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
            'payment_terms' => ['nullable', 'string', Rule::in(['contado', 'credito'])],
            'installments' => ['nullable', 'array'],
            'installments.*.amount' => ['required_with:installments', 'numeric', 'gt:0'],
            'installments.*.due_date' => ['required_with:installments', 'date_format:Y-m-d'],
        ]);

        /** @var SalesNote $record */
        $record = SalesNote::findOrFail((int) $note);

        /** @var list<array{amount: float, due_date: string}>|null $installments */
        $installments = $validated['installments'] ?? null;

        $doc = $this->billingService->formalizeSalesNote(
            company: $company,
            note: $record,
            docType: ElectronicDocumentType::from((string) $validated['document_type']),
            seriesCode: $validated['series'] ?? null,
            actor: $request->user(),
            paymentTerms: (string) ($validated['payment_terms'] ?? 'contado'),
            installments: $installments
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

    public function show(Request $request, Company $company, int|string $document): JsonResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;
        $settings = $this->billingService->getOrCreateSettings($effectiveCompany);

        /** @var ElectronicDocument $doc */
        $doc = ElectronicDocument::with(['items', 'salesOrder', 'salesNote', 'relatedDocument'])
            ->findOrFail((int) $document);

        return response()->json([
            'status' => 'ok',
            'document' => [
                'id' => $doc->id,
                'document_type' => $doc->document_type->value,
                'document_type_label' => $doc->document_type->label(),
                'series' => $doc->series,
                'correlative' => $doc->correlative,
                'full_number' => $doc->full_number,
                'issued_at' => ($doc->issued_at ?? $doc->created_at)?->format('d/m/Y H:i:s'),
                'issued_date' => ($doc->issued_at ?? $doc->created_at)?->format('Y-m-d'),
                'currency_code' => $doc->currency_code,
                'payment_terms' => $doc->payment_terms,
                'installments' => $doc->installments ?? [],
                'subtotal' => (float) $doc->subtotal,
                'tax_amount' => (float) $doc->tax_amount,
                'total_amount' => (float) $doc->total_amount,
                'amount_in_words' => $doc->amount_in_words ?: AmountInWordsConverter::convert((float) $doc->total_amount, $doc->currency_code),
                'status' => $doc->status->value,
                'status_label' => $doc->status->label(),
                'sunat_response_code' => $doc->sunat_response_code,
                'sunat_response_description' => $doc->sunat_response_description,
                'sunat_ticket' => $doc->sunat_ticket,
                'hash_cpe' => $doc->hash_cpe,
                'qr_payload' => SunatCatalogs::buildQrPayload($doc, $settings),
                'correction_reason_code' => $doc->correction_reason_code,
                'correction_reason_description' => $doc->correction_reason_description,
                'related_document_number' => $doc->relatedDocument?->full_number,
                'source_number' => $doc->salesOrder !== null
                    ? $doc->salesOrder->order_number
                    : $doc->salesNote?->note_number,
                'issuer' => [
                    'ruc' => $settings->issuer_ruc,
                    'legal_name' => $settings->issuer_legal_name,
                    'trade_name' => $settings->issuer_trade_name,
                    'address' => $settings->issuer_address,
                    'ubigeo' => $settings->ubigeo,
                ],
                'customer' => [
                    'document_type' => $doc->customer_document_type,
                    'document_type_code' => SunatCatalogs::customerDocumentSchemeId($doc->customer_document_type),
                    'document_number' => $doc->customer_document_number,
                    'name' => $doc->customer_name,
                    'address' => $doc->customer_address,
                ],
                'items' => $doc->items->map(fn (ElectronicDocumentItem $item) => [
                    'id' => $item->id,
                    'product_sku' => $item->product_sku,
                    'product_name' => $item->product_name,
                    'unit_code' => $item->unit_code,
                    'tax_classification' => $item->tax_classification,
                    'quantity' => (float) $item->quantity,
                    'unit_price' => (float) $item->unit_price,
                    'discount_amount' => (float) $item->discount_amount,
                    'subtotal' => (float) $item->subtotal,
                    'tax_amount' => (float) $item->tax_amount,
                    'total_amount' => (float) $item->total_amount,
                ]),
            ],
        ]);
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

    public function downloadSummaryXml(Request $request, Company $company, int|string $document): HttpResponse
    {
        /** @var ElectronicDocument $doc */
        $doc = ElectronicDocument::findOrFail((int) $document);

        if (! $doc->summary_xml_path || ! Storage::disk('local')->exists($doc->summary_xml_path)) {
            abort(404, 'El archivo XML de Baja / Resumen Diario no fue encontrado.');
        }

        $filename = ($doc->sunat_ticket ?: 'BAJA-'.$doc->full_number).'.xml';

        return response(
            (string) Storage::disk('local')->get($doc->summary_xml_path),
            200,
            [
                'Content-Type' => 'application/xml; charset=utf-8',
                'Content-Disposition' => 'attachment; filename="'.$filename.'"',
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
            'reason_code' => ['required', 'string', Rule::in(SunatCatalogs::creditNoteCodes())],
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
            'reason_code' => ['required', 'string', Rule::in(SunatCatalogs::debitNoteCodes())],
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
                    'summary_xml_path' => $voided->summary_xml_path,
                ],
            ]);
        }

        return back()->with('success', "Baja / Resumen {$voided->sunat_ticket} registrado para {$voided->full_number}.");
    }
}
