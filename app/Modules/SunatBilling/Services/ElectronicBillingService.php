<?php

namespace App\Modules\SunatBilling\Services;

use App\Models\User;
use App\Modules\Companies\Models\Company;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Services\InventoryStockService;
use App\Modules\Sales\Enums\SalesNoteStatus;
use App\Modules\Sales\Enums\SalesOrderStatus;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesNote;
use App\Modules\Sales\Models\SalesNoteItem;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Sales\Models\SalesOrderItem;
use App\Modules\SunatBilling\Enums\BillingEnvironment;
use App\Modules\SunatBilling\Enums\BillingProvider;
use App\Modules\SunatBilling\Enums\ElectronicDocumentStatus;
use App\Modules\SunatBilling\Enums\ElectronicDocumentType;
use App\Modules\SunatBilling\Models\BillingSeries;
use App\Modules\SunatBilling\Models\BillingSetting;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use App\Modules\SunatBilling\Models\ElectronicDocumentItem;
use App\Modules\SunatBilling\Support\AmountInWordsConverter;
use App\Modules\SunatBilling\Support\SunatCatalogs;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class ElectronicBillingService
{
    public function __construct(
        protected Ubl21XmlBuilder $xmlBuilder,
        protected ElectronicBillingProviderResolver $providerResolver,
        protected InventoryStockService $inventoryService,
        protected XmlDigitalSigner $xmlSigner
    ) {}

    /**
     * Ensure default billing settings exist for the company tenant.
     */
    public function getOrCreateSettings(Company $company): BillingSetting
    {
        /** @var BillingSetting|null $existing */
        $existing = BillingSetting::first();
        if ($existing) {
            return $existing;
        }

        return BillingSetting::create([
            'provider' => BillingProvider::SunatDirect,
            'environment' => BillingEnvironment::Beta,
            'issuer_ruc' => $company->tax_id,
            'issuer_legal_name' => $company->legal_name,
            'issuer_trade_name' => $company->trade_name,
            'is_active' => true,
        ]);
    }

    /**
     * Issue an electronic Invoice (01) or Boleta (03) from a completed SalesOrder.
     *
     * @param  list<array{amount: float, due_date: string}>|null  $installments
     *
     * @throws ValidationException
     */
    public function issueFromSalesOrder(
        Company $company,
        SalesOrder $order,
        ElectronicDocumentType $docType,
        ?string $seriesCode = null,
        ?User $actor = null,
        string $paymentTerms = 'contado',
        ?array $installments = null
    ): ElectronicDocument {
        if (! in_array($docType, [ElectronicDocumentType::Invoice, ElectronicDocumentType::Receipt], true)) {
            throw ValidationException::withMessages([
                'document_type' => 'Solo se pueden emitir Facturas (01) o Boletas (03) desde una venta.',
            ]);
        }

        return DB::connection($order->getConnectionName())->transaction(function () use (
            $company,
            $order,
            $docType,
            $seriesCode,
            $actor,
            $paymentTerms,
            $installments
        ) {
            /** @var SalesOrder $lockedOrder */
            $lockedOrder = SalesOrder::with(['customer', 'items.unitOfMeasure'])
                ->where('id', $order->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($lockedOrder->status === SalesOrderStatus::Cancelled) {
                throw ValidationException::withMessages([
                    'sales_order_id' => 'No se puede emitir comprobante electrónico para una venta anulada.',
                ]);
            }

            $hasActiveDocument = ElectronicDocument::where('sales_order_id', $lockedOrder->id)
                ->whereIn('document_type', ['01', '03'])
                ->whereNotIn('status', [
                    ElectronicDocumentStatus::Rejected->value,
                    ElectronicDocumentStatus::Voided->value,
                ])
                ->exists();

            if ($hasActiveDocument) {
                throw ValidationException::withMessages([
                    'sales_order_id' => "La venta {$lockedOrder->order_number} ya cuenta con un comprobante electrónico vigente.",
                ]);
            }

            $totalAmount = (float) $lockedOrder->total_amount;
            $this->validateFiscalCustomer($docType, $lockedOrder->customer, $totalAmount);
            $normalizedPayment = $this->validatePaymentTerms($docType, $paymentTerms, $installments, $totalAmount);

            $lines = array_values($lockedOrder->items->map(fn (SalesOrderItem $item): array => [
                'product_id' => $item->product_id,
                'product_sku' => $item->product_sku,
                'product_name' => $item->product_name,
                'unit_code' => $item->unitOfMeasure->code,
                'tax_classification' => $item->tax_classification,
                'quantity' => (float) $item->quantity,
                'unit_price' => (float) $item->unit_price,
                'discount_amount' => (float) $item->discount_amount,
                'subtotal' => (float) $item->subtotal,
                'tax_amount' => (float) $item->tax_amount,
                'total_amount' => (float) $item->total_amount,
            ])->all());

            return $this->createAndDispatchDocument(
                company: $company,
                docType: $docType,
                seriesCode: $seriesCode,
                customer: $lockedOrder->customer,
                currencyCode: $lockedOrder->currency_code,
                subtotal: (float) $lockedOrder->subtotal,
                taxAmount: (float) $lockedOrder->tax_amount,
                totalAmount: $totalAmount,
                lines: $lines,
                actor: $actor,
                salesOrderId: $lockedOrder->id,
                paymentTerms: $normalizedPayment['payment_terms'],
                installments: $normalizedPayment['installments']
            );
        });
    }

    /**
     * Formalize a SalesNote into an electronic Invoice (01) or Boleta (03) WITHOUT duplicating stock deduction.
     *
     * @param  list<array{amount: float, due_date: string}>|null  $installments
     *
     * @throws ValidationException
     */
    public function formalizeSalesNote(
        Company $company,
        SalesNote $note,
        ElectronicDocumentType $docType,
        ?string $seriesCode = null,
        ?User $actor = null,
        string $paymentTerms = 'contado',
        ?array $installments = null
    ): ElectronicDocument {
        if (! in_array($docType, [ElectronicDocumentType::Invoice, ElectronicDocumentType::Receipt], true)) {
            throw ValidationException::withMessages([
                'document_type' => 'Solo se puede formalizar una nota de venta hacia Factura (01) o Boleta (03).',
            ]);
        }

        return DB::connection($note->getConnectionName())->transaction(function () use (
            $company,
            $note,
            $docType,
            $seriesCode,
            $actor,
            $paymentTerms,
            $installments
        ) {
            /** @var SalesNote $lockedNote */
            $lockedNote = SalesNote::with(['customer', 'items.unitOfMeasure'])
                ->where('id', $note->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($lockedNote->status !== SalesNoteStatus::Issued) {
                throw ValidationException::withMessages([
                    'status' => "La nota de venta {$lockedNote->note_number} no puede formalizarse en su estado actual ({$lockedNote->status->label()}).",
                ]);
            }

            $totalAmount = (float) $lockedNote->total_amount;
            $this->validateFiscalCustomer($docType, $lockedNote->customer, $totalAmount);
            $normalizedPayment = $this->validatePaymentTerms($docType, $paymentTerms, $installments, $totalAmount);

            $lines = array_values($lockedNote->items->map(fn (SalesNoteItem $item): array => [
                'product_id' => $item->product_id,
                'product_sku' => $item->product_sku,
                'product_name' => $item->product_name,
                'unit_code' => $item->unitOfMeasure->code,
                'tax_classification' => $item->tax_classification,
                'quantity' => (float) $item->quantity,
                'unit_price' => (float) $item->unit_price,
                'discount_amount' => (float) $item->discount_amount,
                'subtotal' => (float) $item->subtotal,
                'tax_amount' => (float) $item->tax_amount,
                'total_amount' => (float) $item->total_amount,
            ])->all());

            $document = $this->createAndDispatchDocument(
                company: $company,
                docType: $docType,
                seriesCode: $seriesCode,
                customer: $lockedNote->customer,
                currencyCode: $lockedNote->currency_code,
                subtotal: (float) $lockedNote->subtotal,
                taxAmount: (float) $lockedNote->tax_amount,
                totalAmount: $totalAmount,
                lines: $lines,
                actor: $actor,
                salesNoteId: $lockedNote->id,
                paymentTerms: $normalizedPayment['payment_terms'],
                installments: $normalizedPayment['installments']
            );

            $lockedNote->update([
                'status' => SalesNoteStatus::Formalized,
                'formalized_at' => now(),
            ]);

            return $document;
        });
    }

    /**
     * Retry emission of a Pending or Rejected electronic document.
     *
     * @throws ValidationException
     */
    public function retryEmission(Company $company, ElectronicDocument $document): ElectronicDocument
    {
        return DB::connection($document->getConnectionName())->transaction(function () use ($company, $document) {
            /** @var ElectronicDocument $locked */
            $locked = ElectronicDocument::with(['items', 'relatedDocument'])
                ->where('id', $document->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! in_array($locked->status, [ElectronicDocumentStatus::Pending, ElectronicDocumentStatus::Rejected], true)) {
                throw ValidationException::withMessages([
                    'status' => "Solo se pueden reintentar comprobantes en estado Pendiente o Rechazado (estado actual: {$locked->status->label()}).",
                ]);
            }

            $settings = $this->getOrCreateSettings($company);
            $xmlContent = ($locked->xml_path && Storage::disk('local')->exists($locked->xml_path))
                ? (string) Storage::disk('local')->get($locked->xml_path)
                : $this->xmlBuilder->build($locked, $settings);

            $hashOverride = $locked->hash_cpe;
            if (! empty($settings->certificate_pem) && ! str_contains($xmlContent, '<ds:Signature')) {
                $signed = $this->xmlSigner->sign(
                    $xmlContent,
                    (string) $settings->certificate_pem,
                    $settings->certificate_password
                );
                $xmlContent = $signed['signed_xml'];
                $hashOverride = $signed['digest_value'];
            }

            $baseDir = sprintf('companies/%d/billing/%s/%s', $company->id, now()->format('Y'), now()->format('m'));
            $xmlFileName = "{$settings->issuer_ruc}-{$locked->document_type->value}-{$locked->full_number}.xml";
            $xmlPath = $locked->xml_path ?: "{$baseDir}/{$xmlFileName}";
            Storage::disk('local')->put($xmlPath, $xmlContent);

            $provider = $this->providerResolver->resolve($settings->provider);
            $result = $provider->emit($locked, $settings, $xmlContent);

            $cdrPath = $locked->cdr_path;
            if ($result->cdrContent !== null && $result->cdrContent !== '') {
                $cdrPath = "{$baseDir}/R-{$xmlFileName}";
                Storage::disk('local')->put($cdrPath, $result->cdrContent);
            }

            $locked->update([
                'provider' => $settings->provider,
                'environment' => $settings->environment,
                'status' => $result->status,
                'sunat_response_code' => $result->responseCode,
                'sunat_response_description' => $result->responseDescription,
                'sunat_ticket' => $result->ticket ?? $locked->sunat_ticket,
                'hash_cpe' => $hashOverride ?? $result->hashCpe ?? $locked->hash_cpe,
                'xml_path' => $xmlPath,
                'cdr_path' => $cdrPath,
                'provider_response' => $result->rawResponse,
                'attempts_count' => $locked->attempts_count + 1,
            ]);

            /** @var ElectronicDocument $fresh */
            $fresh = $locked->fresh(['items', 'salesOrder', 'salesNote', 'relatedDocument']);

            return $fresh;
        });
    }

    /**
     * Query the provider for the current acceptance status / CDR of an electronic document.
     */
    public function queryDocumentStatus(Company $company, ElectronicDocument $document): ElectronicDocument
    {
        $settings = $this->getOrCreateSettings($company);
        $provider = $this->providerResolver->resolve($document->provider);
        $result = $provider->queryStatus($document, $settings);

        $cdrPath = $document->cdr_path;
        if ($result->cdrContent !== null && $result->cdrContent !== '') {
            $baseDir = sprintf('companies/%d/billing/%s/%s', $company->id, now()->format('Y'), now()->format('m'));
            $cdrPath = "{$baseDir}/R-{$settings->issuer_ruc}-{$document->document_type->value}-{$document->full_number}.xml";
            Storage::disk('local')->put($cdrPath, $result->cdrContent);
        }

        $document->update([
            'status' => $result->status,
            'sunat_response_code' => $result->responseCode,
            'sunat_response_description' => $result->responseDescription,
            'sunat_ticket' => $result->ticket ?? $document->sunat_ticket,
            'cdr_path' => $cdrPath,
            'provider_response' => $result->rawResponse,
        ]);

        /** @var ElectronicDocument $fresh */
        $fresh = $document->fresh(['items', 'salesOrder', 'salesNote', 'relatedDocument']);

        return $fresh;
    }

    /**
     * Issue an Electronic Credit Note (07) referencing an accepted Invoice (01) or Boleta (03).
     * Optionally restores stock atomically to the Kardex when reason implies return/cancellation.
     *
     * @throws ValidationException
     */
    public function issueCreditNote(
        Company $company,
        ElectronicDocument $original,
        string $reasonCode,
        string $reasonDescription,
        ?float $overrideTotal = null,
        bool $restock = false,
        ?User $actor = null
    ): ElectronicDocument {
        if (! in_array($reasonCode, SunatCatalogs::creditNoteCodes(), true)) {
            throw ValidationException::withMessages([
                'reason_code' => "El código de motivo '{$reasonCode}' no corresponde al Catálogo 09 de SUNAT.",
            ]);
        }

        return DB::connection($original->getConnectionName())->transaction(function () use (
            $company,
            $original,
            $reasonCode,
            $reasonDescription,
            $overrideTotal,
            $restock,
            $actor
        ) {
            /** @var ElectronicDocument $lockedOrig */
            $lockedOrig = ElectronicDocument::with(['items.product', 'salesOrder.warehouse', 'salesNote.warehouse'])
                ->where('id', $original->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! in_array($lockedOrig->document_type, [ElectronicDocumentType::Invoice, ElectronicDocumentType::Receipt], true)) {
                throw ValidationException::withMessages([
                    'document' => 'Solo se pueden emitir Notas de Crédito sobre Facturas (01) o Boletas (03).',
                ]);
            }

            if (! in_array($lockedOrig->status, [ElectronicDocumentStatus::Accepted, ElectronicDocumentStatus::Observed], true)) {
                throw ValidationException::withMessages([
                    'status' => 'El comprobante original debe estar Aceptado u Observado para emitir una Nota de Crédito.',
                ]);
            }

            $origTotal = (float) $lockedOrig->total_amount;
            $alreadyCredited = (float) ElectronicDocument::where('related_document_id', $lockedOrig->id)
                ->where('document_type', ElectronicDocumentType::CreditNote->value)
                ->whereNotIn('status', [ElectronicDocumentStatus::Rejected->value, ElectronicDocumentStatus::Voided->value])
                ->sum('total_amount');
            $remainingCreditable = max(0.0, round($origTotal - $alreadyCredited, 4));
            $effectiveTotal = $overrideTotal !== null ? $overrideTotal : $remainingCreditable;

            if ($effectiveTotal <= 0 || $effectiveTotal > ($remainingCreditable + 0.0001)) {
                throw ValidationException::withMessages([
                    'amount' => sprintf(
                        'El importe de la Nota de Crédito debe ser mayor a 0 y no superar el saldo acreditable disponible (%.2f).',
                        $remainingCreditable
                    ),
                ]);
            }

            $ratio = $origTotal > 0 ? ($effectiveTotal / $origTotal) : 1.0;
            $subtotal = round((float) $lockedOrig->subtotal * $ratio, 4);
            $taxAmount = round($effectiveTotal - $subtotal, 4);

            $lines = array_values($lockedOrig->items->map(fn (ElectronicDocumentItem $item): array => [
                'product_id' => $item->product_id,
                'product_sku' => $item->product_sku,
                'product_name' => $item->product_name,
                'unit_code' => $item->unit_code,
                'tax_classification' => $item->tax_classification,
                'quantity' => (float) $item->quantity,
                'unit_price' => round((float) $item->unit_price * $ratio, 4),
                'discount_amount' => 0.0,
                'subtotal' => round((float) $item->subtotal * $ratio, 4),
                'tax_amount' => round((float) $item->tax_amount * $ratio, 4),
                'total_amount' => round((float) $item->total_amount * $ratio, 4),
            ])->all());

            $defaultSeries = $lockedOrig->document_type === ElectronicDocumentType::Invoice ? 'FC01' : 'BC01';

            $creditNote = $this->createAndDispatchDocument(
                company: $company,
                docType: ElectronicDocumentType::CreditNote,
                seriesCode: null,
                customer: null,
                currencyCode: $lockedOrig->currency_code,
                subtotal: $subtotal,
                taxAmount: $taxAmount,
                totalAmount: $effectiveTotal,
                lines: $lines,
                actor: $actor,
                salesOrderId: $lockedOrig->sales_order_id,
                salesNoteId: $lockedOrig->sales_note_id,
                relatedDocumentId: $lockedOrig->id,
                correctionReasonCode: $reasonCode,
                correctionReasonDescription: $reasonDescription,
                fallbackSeriesPrefix: $defaultSeries,
                customerSnapshot: [
                    'document_type' => $lockedOrig->customer_document_type,
                    'document_number' => $lockedOrig->customer_document_number,
                    'name' => $lockedOrig->customer_name,
                    'address' => $lockedOrig->customer_address,
                ]
            );

            // Controlled restock to warehouse Kardex if requested, not previously restored, and only for physical products
            if ($restock) {
                $warehouse = $lockedOrig->salesOrder !== null
                    ? $lockedOrig->salesOrder->warehouse
                    : ($lockedOrig->salesNote !== null ? $lockedOrig->salesNote->warehouse : null);
                $alreadyRestocked = StockMovement::where('reference_type', 'credit_note')
                    ->whereIn('reference_id', ElectronicDocument::where('related_document_id', $lockedOrig->id)->pluck('id'))
                    ->exists();

                if ($warehouse && ! $alreadyRestocked) {
                    foreach ($lockedOrig->items as $item) {
                        if ($item->product === null) {
                            continue;
                        }
                        if ($item->product->item_type !== null && ! $item->product->item_type->isPhysical()) {
                            continue;
                        }

                        $this->inventoryService->recordMovement(
                            product: $item->product,
                            warehouse: $warehouse,
                            type: StockMovementType::ReturnIn,
                            quantity: (float) $item->quantity,
                            actor: $actor,
                            unitCost: $item->product->cost_price !== null ? (float) $item->product->cost_price : null,
                            notes: "Reingreso por Nota de Crédito {$creditNote->full_number} (Ref. {$lockedOrig->full_number})",
                            referenceType: 'credit_note',
                            referenceId: $creditNote->id
                        );
                    }
                }
            }

            return $creditNote;
        });
    }

    /**
     * Issue an Electronic Debit Note (08) referencing an accepted Invoice (01) or Boleta (03).
     *
     * @throws ValidationException
     */
    public function issueDebitNote(
        Company $company,
        ElectronicDocument $original,
        string $reasonCode,
        string $reasonDescription,
        float $amount,
        ?User $actor = null
    ): ElectronicDocument {
        if ($amount <= 0) {
            throw ValidationException::withMessages([
                'amount' => 'El importe de la Nota de Débito debe ser mayor a cero.',
            ]);
        }

        if (! in_array($reasonCode, SunatCatalogs::debitNoteCodes(), true)) {
            throw ValidationException::withMessages([
                'reason_code' => "El código de motivo '{$reasonCode}' no corresponde al Catálogo 10 de SUNAT.",
            ]);
        }

        return DB::connection($original->getConnectionName())->transaction(function () use (
            $company,
            $original,
            $reasonCode,
            $reasonDescription,
            $amount,
            $actor
        ) {
            /** @var ElectronicDocument $lockedOrig */
            $lockedOrig = ElectronicDocument::with('items')
                ->where('id', $original->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! in_array($lockedOrig->document_type, [ElectronicDocumentType::Invoice, ElectronicDocumentType::Receipt], true)) {
                throw ValidationException::withMessages([
                    'document' => 'Solo se pueden emitir Notas de Débito sobre Facturas (01) o Boletas (03).',
                ]);
            }

            if (! in_array($lockedOrig->status, [ElectronicDocumentStatus::Accepted, ElectronicDocumentStatus::Observed], true)) {
                throw ValidationException::withMessages([
                    'status' => 'El comprobante original debe estar Aceptado u Observado para emitir una Nota de Débito.',
                ]);
            }

            $isTaxable = (float) $lockedOrig->tax_amount > 0.0;
            $subtotal = $isTaxable ? round($amount / 1.18, 4) : round($amount, 4);
            $taxAmount = $isTaxable ? round($amount - $subtotal, 4) : 0.0;
            $firstTaxClass = $lockedOrig->items->first()?->tax_classification;
            $taxClass = $isTaxable ? 'taxable_18' : ($firstTaxClass && $firstTaxClass !== 'taxable_18' ? $firstTaxClass : 'exempt');
            $defaultSeries = $lockedOrig->document_type === ElectronicDocumentType::Invoice ? 'FD01' : 'BD01';

            $lines = [[
                'product_id' => null,
                'product_sku' => 'ND-CARGO',
                'product_name' => $reasonDescription,
                'unit_code' => 'ZZ',
                'tax_classification' => $taxClass,
                'quantity' => 1.0,
                'unit_price' => $subtotal,
                'discount_amount' => 0.0,
                'subtotal' => $subtotal,
                'tax_amount' => $taxAmount,
                'total_amount' => round($amount, 4),
            ]];

            return $this->createAndDispatchDocument(
                company: $company,
                docType: ElectronicDocumentType::DebitNote,
                seriesCode: null,
                customer: null,
                currencyCode: $lockedOrig->currency_code,
                subtotal: $subtotal,
                taxAmount: $taxAmount,
                totalAmount: round($amount, 4),
                lines: $lines,
                actor: $actor,
                salesOrderId: $lockedOrig->sales_order_id,
                salesNoteId: $lockedOrig->sales_note_id,
                relatedDocumentId: $lockedOrig->id,
                correctionReasonCode: $reasonCode,
                correctionReasonDescription: $reasonDescription,
                fallbackSeriesPrefix: $defaultSeries,
                customerSnapshot: [
                    'document_type' => $lockedOrig->customer_document_type,
                    'document_number' => $lockedOrig->customer_document_number,
                    'name' => $lockedOrig->customer_name,
                    'address' => $lockedOrig->customer_address,
                ]
            );
        });
    }

    /**
     * Register a SUNAT Void Communication (RA) for Facturas or Summary Void (RC, ConditionCode=3) for Boletas within 7 calendar days.
     *
     * @throws ValidationException
     */
    public function voidDocument(
        Company $company,
        ElectronicDocument $document,
        string $reason,
        ?User $actor = null
    ): ElectronicDocument {
        return DB::connection($document->getConnectionName())->transaction(function () use ($company, $document, $reason) {
            /** @var ElectronicDocument $locked */
            $locked = ElectronicDocument::where('id', $document->id)->lockForUpdate()->firstOrFail();

            if ($locked->status === ElectronicDocumentStatus::Voided) {
                throw ValidationException::withMessages([
                    'status' => 'El comprobante ya fue comunicado de baja.',
                ]);
            }

            if (! in_array($locked->status, [ElectronicDocumentStatus::Accepted, ElectronicDocumentStatus::Observed], true)) {
                throw ValidationException::withMessages([
                    'status' => 'Solo se puede comunicar la baja de comprobantes Aceptados u Observados.',
                ]);
            }

            $issueDay = ($locked->issued_at ?? $locked->created_at ?? now())->copy()->startOfDay();
            $voidDeadline = $issueDay->copy()->addDays(SunatCatalogs::VOID_DEADLINE_DAYS);
            if (now()->startOfDay()->gt($voidDeadline)) {
                throw ValidationException::withMessages([
                    'status' => 'El plazo legal de 7 días calendario para Comunicación de Baja / Resumen de Anulación ha vencido. Debe emitir una Nota de Crédito (07).',
                ]);
            }

            $settings = $this->getOrCreateSettings($company);
            $usesSummary = SunatCatalogs::usesSummaryVoid($locked);
            $prefix = $usesSummary ? 'RC' : 'RA';
            $ticket = sprintf('%s-%s-%05d', $prefix, now()->format('Ymd'), $locked->id);

            $summaryXml = $usesSummary
                ? $this->xmlBuilder->buildSummaryDocumentsForVoid($locked, $settings, $ticket)
                : $this->xmlBuilder->buildVoidedDocuments($locked, $settings, $ticket, $reason);

            if (! empty($settings->certificate_pem)) {
                $signed = $this->xmlSigner->sign(
                    $summaryXml,
                    (string) $settings->certificate_pem,
                    $settings->certificate_password
                );
                $summaryXml = $signed['signed_xml'];
            }

            $baseDir = sprintf('companies/%d/billing/%s/%s', $company->id, now()->format('Y'), now()->format('m'));
            $summaryXmlPath = "{$baseDir}/{$settings->issuer_ruc}-{$ticket}.xml";
            Storage::disk('local')->put($summaryXmlPath, $summaryXml);

            $descriptionPrefix = $usesSummary
                ? "Resumen diario de anulación registrado ({$ticket})"
                : "Comunicación de baja registrada ({$ticket})";

            $locked->update([
                'status' => ElectronicDocumentStatus::Voided,
                'sunat_ticket' => $ticket,
                'summary_xml_path' => $summaryXmlPath,
                'correction_reason_description' => trim($reason),
                'sunat_response_description' => "{$descriptionPrefix}: ".trim($reason),
            ]);

            /** @var ElectronicDocument $fresh */
            $fresh = $locked->fresh(['items', 'salesOrder', 'salesNote', 'relatedDocument']);

            return $fresh;
        });
    }

    /**
     * Validate Peruvian fiscal rules:
     * - Invoice (01) requires 11-digit RUC.
     * - Boleta (03) > 700.00 requires identified customer (DNI/RUC/CE/Passport).
     *
     * @throws ValidationException
     */
    protected function validateFiscalCustomer(ElectronicDocumentType $docType, ?Customer $customer, float $totalAmount = 0.0): void
    {
        if ($docType === ElectronicDocumentType::Invoice) {
            if (! $customer || $customer->document_type->value !== 'ruc' || ! preg_match('/^\d{11}$/', (string) $customer->document_number)) {
                throw ValidationException::withMessages([
                    'customer_id' => 'Para emitir una Factura Electrónica (01), el cliente debe contar con un RUC válido de 11 dígitos.',
                ]);
            }
        }

        if ($docType === ElectronicDocumentType::Receipt && $totalAmount > 700.0) {
            if (! $customer || $customer->document_type->value === 'other' || trim((string) $customer->document_number) === '') {
                throw ValidationException::withMessages([
                    'customer_id' => 'Por normativa SUNAT, las Boletas de Venta mayores a 700.00 requieren consignar DNI, RUC o documento de identidad del cliente.',
                ]);
            }

            if ($customer->document_type->value === 'dni' && ! preg_match('/^\d{8}$/', (string) $customer->document_number)) {
                throw ValidationException::withMessages([
                    'customer_id' => 'El DNI del cliente para la Boleta debe tener exactamente 8 dígitos.',
                ]);
            }
        }
    }

    /**
     * Validate and normalize SUNAT RS 193-2020/SUNAT payment terms (Contado / Crédito with installments).
     *
     * @param  list<array{amount: float, due_date: string}>|null  $installments
     * @return array{payment_terms: string, installments: list<array{amount: float, due_date: string}>|null}
     *
     * @throws ValidationException
     */
    protected function validatePaymentTerms(
        ElectronicDocumentType $docType,
        string $paymentTerms,
        ?array $installments,
        float $totalAmount
    ): array {
        $normalized = strtolower(trim($paymentTerms)) === 'credito' ? 'credito' : 'contado';

        if ($normalized === 'credito' && $docType !== ElectronicDocumentType::Invoice) {
            return ['payment_terms' => 'contado', 'installments' => null];
        }

        if ($normalized !== 'credito') {
            return ['payment_terms' => 'contado', 'installments' => null];
        }

        $cleanInstallments = [];
        $sum = 0.0;

        foreach ($installments ?? [] as $idx => $quota) {
            $amt = round((float) $quota['amount'], 2);
            $dueDate = trim($quota['due_date']);

            if ($amt <= 0) {
                throw ValidationException::withMessages([
                    "installments.{$idx}.amount" => 'El monto de cada cuota al crédito debe ser mayor a 0.',
                ]);
            }

            if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $dueDate)) {
                throw ValidationException::withMessages([
                    "installments.{$idx}.due_date" => 'Cada cuota al crédito debe tener fecha de vencimiento válida (YYYY-MM-DD).',
                ]);
            }

            $sum += $amt;
            $cleanInstallments[] = [
                'amount' => $amt,
                'due_date' => $dueDate,
            ];
        }

        if (count($cleanInstallments) === 0) {
            throw ValidationException::withMessages([
                'installments' => 'Según RS 193-2020/SUNAT, una Factura al Crédito requiere al menos una cuota con monto y fecha de vencimiento.',
            ]);
        }

        if ($sum > ($totalAmount + 0.01)) {
            throw ValidationException::withMessages([
                'installments' => 'La suma de cuotas al crédito no puede superar el importe total de la factura.',
            ]);
        }

        return [
            'payment_terms' => 'credito',
            'installments' => $cleanInstallments,
        ];
    }

    /**
     * Resolve and lock the billing series, allocate next correlative, build & sign UBL 2.1 XML, persist files, and emit via configured provider.
     *
     * @param  list<array{
     *     product_id: int|null,
     *     product_sku: string,
     *     product_name: string,
     *     unit_code: string,
     *     tax_classification: string,
     *     quantity: float,
     *     unit_price: float,
     *     discount_amount: float,
     *     subtotal: float,
     *     tax_amount: float,
     *     total_amount: float
     * }>  $lines
     * @param  array{document_type: string, document_number: string|null, name: string, address: string|null}|null  $customerSnapshot
     * @param  list<array{amount: float, due_date: string}>|null  $installments
     */
    protected function createAndDispatchDocument(
        Company $company,
        ElectronicDocumentType $docType,
        ?string $seriesCode,
        ?Customer $customer,
        string $currencyCode,
        float $subtotal,
        float $taxAmount,
        float $totalAmount,
        array $lines,
        ?User $actor = null,
        ?int $salesOrderId = null,
        ?int $salesNoteId = null,
        ?int $relatedDocumentId = null,
        ?string $correctionReasonCode = null,
        ?string $correctionReasonDescription = null,
        ?string $fallbackSeriesPrefix = null,
        ?array $customerSnapshot = null,
        string $paymentTerms = 'contado',
        ?array $installments = null
    ): ElectronicDocument {
        $settings = $this->getOrCreateSettings($company);

        $series = $this->resolveAndLockSeries($docType, $seriesCode, $fallbackSeriesPrefix);
        $nextCorrelative = $series->current_correlative + 1;
        $series->update(['current_correlative' => $nextCorrelative]);

        $fullNumber = sprintf('%s-%08d', $series->series, $nextCorrelative);

        $custDocType = $customerSnapshot['document_type'] ?? ($customer ? $customer->document_type->value : 'other');
        $custDocNum = $customerSnapshot['document_number'] ?? ($customer?->document_number ?: '00000000');
        $custName = $customerSnapshot['name'] ?? ($customer ? $customer->name : 'CLIENTES VARIOS');
        $custAddr = $customerSnapshot['address'] ?? $customer?->address;
        $amountInWords = AmountInWordsConverter::convert($totalAmount, $currencyCode);

        /** @var ElectronicDocument $document */
        $document = ElectronicDocument::create([
            'document_type' => $docType,
            'series' => $series->series,
            'correlative' => $nextCorrelative,
            'full_number' => $fullNumber,
            'sales_order_id' => $salesOrderId,
            'sales_note_id' => $salesNoteId,
            'related_document_id' => $relatedDocumentId,
            'customer_document_type' => $custDocType,
            'customer_document_number' => $custDocNum,
            'customer_name' => $custName,
            'customer_address' => $custAddr,
            'currency_code' => $currencyCode,
            'payment_terms' => $paymentTerms,
            'installments' => $installments,
            'subtotal' => round($subtotal, 4),
            'tax_amount' => round($taxAmount, 4),
            'total_amount' => round($totalAmount, 4),
            'amount_in_words' => $amountInWords,
            'provider' => $settings->provider,
            'environment' => $settings->environment,
            'status' => 'pending',
            'correction_reason_code' => $correctionReasonCode,
            'correction_reason_description' => $correctionReasonDescription,
            'attempts_count' => 1,
            'issued_at' => now(),
            'user_id' => $actor?->id,
        ]);

        foreach ($lines as $line) {
            $document->items()->create($line);
        }

        $document->load(['items', 'relatedDocument']);

        $xmlContent = $this->xmlBuilder->build($document, $settings);
        $signedDigest = null;

        if (! empty($settings->certificate_pem)) {
            $signed = $this->xmlSigner->sign(
                $xmlContent,
                (string) $settings->certificate_pem,
                $settings->certificate_password
            );
            $xmlContent = $signed['signed_xml'];
            $signedDigest = $signed['digest_value'];
        }

        $baseDir = sprintf('companies/%d/billing/%s/%s', $company->id, now()->format('Y'), now()->format('m'));
        $xmlFileName = "{$settings->issuer_ruc}-{$docType->value}-{$fullNumber}.xml";
        $xmlPath = "{$baseDir}/{$xmlFileName}";
        Storage::disk('local')->put($xmlPath, $xmlContent);

        $provider = $this->providerResolver->resolve($settings->provider);
        $result = $provider->emit($document, $settings, $xmlContent);

        $cdrPath = null;
        if ($result->cdrContent !== null && $result->cdrContent !== '') {
            $cdrPath = "{$baseDir}/R-{$xmlFileName}";
            Storage::disk('local')->put($cdrPath, $result->cdrContent);
        }

        $document->update([
            'status' => $result->status,
            'sunat_response_code' => $result->responseCode,
            'sunat_response_description' => $result->responseDescription,
            'sunat_ticket' => $result->ticket,
            'hash_cpe' => $signedDigest ?? $result->hashCpe,
            'xml_path' => $xmlPath,
            'cdr_path' => $cdrPath,
            'provider_response' => $result->rawResponse,
        ]);

        /** @var ElectronicDocument $fresh */
        $fresh = $document->fresh(['items', 'salesOrder', 'salesNote']);

        return $fresh;
    }

    /**
     * Resolve or bootstrap default series for the document type and lock row for atomic correlative increment.
     */
    protected function resolveAndLockSeries(ElectronicDocumentType $docType, ?string $seriesCode, ?string $fallbackSeriesPrefix = null): BillingSeries
    {
        $query = BillingSeries::where('document_type', $docType->value)
            ->where('is_active', true);

        if ($seriesCode !== null && trim($seriesCode) !== '') {
            $query->where('series', strtoupper(trim($seriesCode)));
        } elseif ($fallbackSeriesPrefix !== null) {
            $query->where('series', strtoupper($fallbackSeriesPrefix));
        } else {
            $query->orderByDesc('is_default')->orderBy('id');
        }

        /** @var BillingSeries|null $series */
        $series = $query->lockForUpdate()->first();

        if (! $series) {
            if ($seriesCode !== null && trim($seriesCode) !== '') {
                throw ValidationException::withMessages([
                    'series' => "La serie '{$seriesCode}' no existe o está inactiva para {$docType->label()}.",
                ]);
            }

            /** @var BillingSeries $series */
            $series = BillingSeries::create([
                'document_type' => $docType,
                'series' => $fallbackSeriesPrefix ? strtoupper($fallbackSeriesPrefix) : $docType->defaultSeriesPrefix(),
                'current_correlative' => 0,
                'is_default' => $fallbackSeriesPrefix === null,
                'is_active' => true,
            ]);
            $series = BillingSeries::where('id', $series->id)->lockForUpdate()->firstOrFail();
        }

        return $series;
    }
}
