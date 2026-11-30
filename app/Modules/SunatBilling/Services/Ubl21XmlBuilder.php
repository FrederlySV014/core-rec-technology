<?php

namespace App\Modules\SunatBilling\Services;

use App\Modules\SunatBilling\Enums\ElectronicDocumentType;
use App\Modules\SunatBilling\Models\BillingSetting;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use App\Modules\SunatBilling\Models\ElectronicDocumentItem;
use App\Modules\SunatBilling\Support\AmountInWordsConverter;
use App\Modules\SunatBilling\Support\SunatCatalogs;
use DOMDocument;
use DOMElement;

class Ubl21XmlBuilder
{
    private const NS_CAC = 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2';

    private const NS_CBC = 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2';

    private const NS_EXT = 'urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2';

    private const NS_DS = 'http://www.w3.org/2000/09/xmldsig#';

    private const NS_SAC = 'urn:sunat:names:specification:ubl:peru:schema:xsd:SunatAggregateComponents-1';

    /**
     * Build a SUNAT-compliant UBL 2.1 XML representation for Invoice, Boleta, Credit Note, or Debit Note.
     */
    public function build(ElectronicDocument $document, BillingSetting $settings): string
    {
        $dom = new DOMDocument('1.0', 'UTF-8');
        $dom->formatOutput = true;

        $rootTag = match ($document->document_type) {
            ElectronicDocumentType::CreditNote => 'CreditNote',
            ElectronicDocumentType::DebitNote => 'DebitNote',
            default => 'Invoice',
        };

        $rootNs = match ($document->document_type) {
            ElectronicDocumentType::CreditNote => 'urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2',
            ElectronicDocumentType::DebitNote => 'urn:oasis:names:specification:ubl:schema:xsd:DebitNote-2',
            default => 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2',
        };

        $root = $dom->createElementNS($rootNs, $rootTag);
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:cac', self::NS_CAC);
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:cbc', self::NS_CBC);
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:ext', self::NS_EXT);
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:ds', self::NS_DS);
        $dom->appendChild($root);

        $this->appendEmptyUblExtension($dom, $root);

        $issuedAt = $document->issued_at ?? now();
        $root->appendChild($dom->createElement('cbc:UBLVersionID', '2.1'));
        $root->appendChild($dom->createElement('cbc:CustomizationID', '2.0'));
        $root->appendChild($dom->createElement('cbc:ID', $document->full_number));
        $root->appendChild($dom->createElement('cbc:IssueDate', $issuedAt->format('Y-m-d')));
        $root->appendChild($dom->createElement('cbc:IssueTime', $issuedAt->format('H:i:s')));

        if (in_array($document->document_type, [ElectronicDocumentType::Invoice, ElectronicDocumentType::Receipt], true)) {
            $typeCode = $dom->createElement('cbc:InvoiceTypeCode', $document->document_type->value);
            $typeCode->setAttribute('listID', '0101');
            $root->appendChild($typeCode);
        }

        // Official SUNAT Catalog 52 Legend 1000: Amount in words
        $amountInWords = $document->amount_in_words ?: AmountInWordsConverter::convert(
            (float) $document->total_amount,
            $document->currency_code
        );
        $noteEl = $dom->createElement('cbc:Note', $this->escapeXml($amountInWords));
        $noteEl->setAttribute('languageLocaleID', '1000');
        $root->appendChild($noteEl);

        $root->appendChild($dom->createElement('cbc:DocumentCurrencyCode', $document->currency_code));

        // Discrepancy & BillingReference for Credit / Debit Notes
        if (in_array($document->document_type, [ElectronicDocumentType::CreditNote, ElectronicDocumentType::DebitNote], true) && $document->relatedDocument) {
            $discrepancy = $dom->createElement('cac:DiscrepancyResponse');
            $discrepancy->appendChild($dom->createElement('cbc:ReferenceID', $document->relatedDocument->full_number));
            $discrepancy->appendChild($dom->createElement('cbc:ResponseCode', $document->correction_reason_code ?? '01'));
            $discrepancy->appendChild($dom->createElement('cbc:Description', $this->escapeXml($document->correction_reason_description ?? 'Corrección de comprobante')));
            $root->appendChild($discrepancy);

            $billingRef = $dom->createElement('cac:BillingReference');
            $invRef = $dom->createElement('cac:InvoiceDocumentReference');
            $invRef->appendChild($dom->createElement('cbc:ID', $document->relatedDocument->full_number));
            $invRef->appendChild($dom->createElement('cbc:DocumentTypeCode', $document->relatedDocument->document_type->value));
            $billingRef->appendChild($invRef);
            $root->appendChild($billingRef);
        }

        // cac:Signature referencing #SignatureSUNAT
        $this->appendSignatureReference($dom, $root, $settings);

        // Supplier Party (Issuer)
        $this->appendSupplierParty($dom, $root, $settings);

        // Customer Party
        $customer = $dom->createElement('cac:AccountingCustomerParty');
        $customerParty = $dom->createElement('cac:Party');
        $customerIdent = $dom->createElement('cac:PartyIdentification');
        $custSchemeId = SunatCatalogs::customerDocumentSchemeId($document->customer_document_type);
        $customerId = $dom->createElement('cbc:ID', $document->customer_document_number ?: '00000000');
        $customerId->setAttribute('schemeID', $custSchemeId);
        $customerIdent->appendChild($customerId);
        $customerParty->appendChild($customerIdent);
        $customerLegal = $dom->createElement('cac:PartyLegalEntity');
        $customerLegal->appendChild($dom->createElement('cbc:RegistrationName', $this->escapeXml($document->customer_name)));
        $customerParty->appendChild($customerLegal);
        $customer->appendChild($customerParty);
        $root->appendChild($customer);

        // RS 193-2020/SUNAT PaymentTerms for Facturas (01)
        if ($document->document_type === ElectronicDocumentType::Invoice) {
            $this->appendPaymentTerms($dom, $root, $document);
        }

        // Tax Totals grouped by SUNAT tax classification (Catalog 05 & 07)
        $this->appendGlobalTaxTotal($dom, $root, $document);

        // Legal / Requested Monetary Total
        $monetaryTag = $document->document_type === ElectronicDocumentType::DebitNote
            ? 'cac:RequestedMonetaryTotal'
            : 'cac:LegalMonetaryTotal';
        $monetary = $dom->createElement($monetaryTag);
        $lineExt = $dom->createElement('cbc:LineExtensionAmount', number_format((float) $document->subtotal, 2, '.', ''));
        $lineExt->setAttribute('currencyID', $document->currency_code);
        $monetary->appendChild($lineExt);

        $taxIncl = $dom->createElement('cbc:TaxInclusiveAmount', number_format((float) $document->total_amount, 2, '.', ''));
        $taxIncl->setAttribute('currencyID', $document->currency_code);
        $monetary->appendChild($taxIncl);

        $payable = $dom->createElement('cbc:PayableAmount', number_format((float) $document->total_amount, 2, '.', ''));
        $payable->setAttribute('currencyID', $document->currency_code);
        $monetary->appendChild($payable);
        $root->appendChild($monetary);

        // Document Lines
        $lineTag = match ($document->document_type) {
            ElectronicDocumentType::CreditNote => 'cac:CreditNoteLine',
            ElectronicDocumentType::DebitNote => 'cac:DebitNoteLine',
            default => 'cac:InvoiceLine',
        };
        $qtyTag = match ($document->document_type) {
            ElectronicDocumentType::CreditNote => 'cbc:CreditedQuantity',
            ElectronicDocumentType::DebitNote => 'cbc:DebitedQuantity',
            default => 'cbc:InvoicedQuantity',
        };

        foreach ($document->items as $idx => $item) {
            /** @var ElectronicDocumentItem $item */
            $this->appendLine($dom, $root, $document, $item, $idx + 1, $lineTag, $qtyTag);
        }

        return (string) $dom->saveXML();
    }

    /**
     * Build a SUNAT VoidedDocuments (RA-YYYYMMDD-#####) XML for Facturas (01) and F-series notes.
     */
    public function buildVoidedDocuments(
        ElectronicDocument $document,
        BillingSetting $settings,
        string $ticketId,
        string $reason
    ): string {
        $dom = new DOMDocument('1.0', 'UTF-8');
        $dom->formatOutput = true;

        $root = $dom->createElementNS('urn:sunat:names:specification:ubl:schema:xsd:VoidedDocuments-1', 'VoidedDocuments');
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:cac', self::NS_CAC);
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:cbc', self::NS_CBC);
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:ext', self::NS_EXT);
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:sac', self::NS_SAC);
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:ds', self::NS_DS);
        $dom->appendChild($root);

        $this->appendEmptyUblExtension($dom, $root);

        $root->appendChild($dom->createElement('cbc:UBLVersionID', '2.0'));
        $root->appendChild($dom->createElement('cbc:CustomizationID', '1.0'));
        $root->appendChild($dom->createElement('cbc:ID', $ticketId));
        $root->appendChild($dom->createElement('cbc:ReferenceDate', ($document->issued_at ?? now())->format('Y-m-d')));
        $root->appendChild($dom->createElement('cbc:IssueDate', now()->format('Y-m-d')));

        $this->appendSignatureReference($dom, $root, $settings);
        $this->appendSupplierParty($dom, $root, $settings);

        $voidLine = $dom->createElement('sac:VoidedDocumentsLine');
        $voidLine->appendChild($dom->createElement('cbc:LineID', '1'));
        $voidLine->appendChild($dom->createElement('cbc:DocumentTypeCode', $document->document_type->value));
        $voidLine->appendChild($dom->createElement('sac:DocumentSerialID', $document->series));
        $voidLine->appendChild($dom->createElement('sac:DocumentNumberID', str_pad((string) $document->correlative, 8, '0', STR_PAD_LEFT)));
        $voidLine->appendChild($dom->createElement('sac:VoidReasonDescription', $this->escapeXml($reason)));
        $root->appendChild($voidLine);

        return (string) $dom->saveXML();
    }

    /**
     * Build a SUNAT SummaryDocuments (RC-YYYYMMDD-#####) XML with ConditionCode = 3 to void a Boleta (03).
     */
    public function buildSummaryDocumentsForVoid(
        ElectronicDocument $document,
        BillingSetting $settings,
        string $ticketId
    ): string {
        $dom = new DOMDocument('1.0', 'UTF-8');
        $dom->formatOutput = true;

        $root = $dom->createElementNS('urn:sunat:names:specification:ubl:schema:xsd:SummaryDocuments-1', 'SummaryDocuments');
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:cac', self::NS_CAC);
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:cbc', self::NS_CBC);
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:ext', self::NS_EXT);
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:sac', self::NS_SAC);
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:ds', self::NS_DS);
        $dom->appendChild($root);

        $this->appendEmptyUblExtension($dom, $root);

        $root->appendChild($dom->createElement('cbc:UBLVersionID', '2.0'));
        $root->appendChild($dom->createElement('cbc:CustomizationID', '1.1'));
        $root->appendChild($dom->createElement('cbc:ID', $ticketId));
        $root->appendChild($dom->createElement('cbc:ReferenceDate', ($document->issued_at ?? now())->format('Y-m-d')));
        $root->appendChild($dom->createElement('cbc:IssueDate', now()->format('Y-m-d')));

        $this->appendSignatureReference($dom, $root, $settings);
        $this->appendSupplierParty($dom, $root, $settings);

        $line = $dom->createElement('sac:SummaryDocumentsLine');
        $line->appendChild($dom->createElement('cbc:LineID', '1'));
        $line->appendChild($dom->createElement('cbc:DocumentTypeCode', $document->document_type->value));
        $line->appendChild($dom->createElement('cbc:ID', $document->full_number));

        $custParty = $dom->createElement('cac:AccountingCustomerParty');
        $custId = $dom->createElement('cbc:CustomerAssignedAccountID', $document->customer_document_number ?: '00000000');
        $custParty->appendChild($custId);
        $custParty->appendChild($dom->createElement('cbc:AdditionalAccountID', SunatCatalogs::customerDocumentSchemeId($document->customer_document_type)));
        $line->appendChild($custParty);

        $status = $dom->createElement('cac:Status');
        $status->appendChild($dom->createElement('cbc:ConditionCode', '3'));
        $line->appendChild($status);

        $totalAmt = $dom->createElement('sac:TotalAmount', number_format((float) $document->total_amount, 2, '.', ''));
        $totalAmt->setAttribute('currencyID', $document->currency_code);
        $line->appendChild($totalAmt);

        $billingPayment = $dom->createElement('sac:BillingPayment');
        $paidAmount = $dom->createElement('cbc:PaidAmount', number_format((float) $document->subtotal, 2, '.', ''));
        $paidAmount->setAttribute('currencyID', $document->currency_code);
        $billingPayment->appendChild($paidAmount);
        $billingPayment->appendChild($dom->createElement('cbc:InstructionID', (float) $document->tax_amount > 0 ? '01' : '02'));
        $line->appendChild($billingPayment);

        $taxTotal = $dom->createElement('cac:TaxTotal');
        $taxAmt = $dom->createElement('cbc:TaxAmount', number_format((float) $document->tax_amount, 2, '.', ''));
        $taxAmt->setAttribute('currencyID', $document->currency_code);
        $taxTotal->appendChild($taxAmt);

        $taxSub = $dom->createElement('cac:TaxSubtotal');
        $subTax = $dom->createElement('cbc:TaxAmount', number_format((float) $document->tax_amount, 2, '.', ''));
        $subTax->setAttribute('currencyID', $document->currency_code);
        $taxSub->appendChild($subTax);
        $taxCat = $dom->createElement('cac:TaxCategory');
        $taxScheme = $dom->createElement('cac:TaxScheme');
        $taxScheme->appendChild($dom->createElement('cbc:ID', '1000'));
        $taxScheme->appendChild($dom->createElement('cbc:Name', 'IGV'));
        $taxScheme->appendChild($dom->createElement('cbc:TaxTypeCode', 'VAT'));
        $taxCat->appendChild($taxScheme);
        $taxSub->appendChild($taxCat);
        $taxTotal->appendChild($taxSub);
        $line->appendChild($taxTotal);

        $root->appendChild($line);

        return (string) $dom->saveXML();
    }

    protected function appendEmptyUblExtension(DOMDocument $dom, DOMElement $root): void
    {
        $extensions = $dom->createElement('ext:UBLExtensions');
        $extension = $dom->createElement('ext:UBLExtension');
        $extension->appendChild($dom->createElement('ext:ExtensionContent'));
        $extensions->appendChild($extension);
        $root->appendChild($extensions);
    }

    protected function appendSignatureReference(DOMDocument $dom, DOMElement $root, BillingSetting $settings): void
    {
        $sig = $dom->createElement('cac:Signature');
        $sig->appendChild($dom->createElement('cbc:ID', 'SignatureSUNAT'));

        $signatory = $dom->createElement('cac:SignatoryParty');
        $partyIdent = $dom->createElement('cac:PartyIdentification');
        $partyIdent->appendChild($dom->createElement('cbc:ID', $settings->issuer_ruc));
        $signatory->appendChild($partyIdent);

        $partyName = $dom->createElement('cac:PartyName');
        $partyName->appendChild($dom->createElement('cbc:Name', $this->escapeXml($settings->issuer_legal_name)));
        $signatory->appendChild($partyName);
        $sig->appendChild($signatory);

        $attachment = $dom->createElement('cac:DigitalSignatureAttachment');
        $extRef = $dom->createElement('cac:ExternalReference');
        $extRef->appendChild($dom->createElement('cbc:URI', '#SignatureSUNAT'));
        $attachment->appendChild($extRef);
        $sig->appendChild($attachment);

        $root->appendChild($sig);
    }

    protected function appendSupplierParty(DOMDocument $dom, DOMElement $root, BillingSetting $settings): void
    {
        $supplier = $dom->createElement('cac:AccountingSupplierParty');
        $supplierParty = $dom->createElement('cac:Party');

        $supplierIdent = $dom->createElement('cac:PartyIdentification');
        $supplierId = $dom->createElement('cbc:ID', $settings->issuer_ruc);
        $supplierId->setAttribute('schemeID', '6');
        $supplierIdent->appendChild($supplierId);
        $supplierParty->appendChild($supplierIdent);

        if (! empty($settings->issuer_trade_name)) {
            $partyName = $dom->createElement('cac:PartyName');
            $partyName->appendChild($dom->createElement('cbc:Name', $this->escapeXml((string) $settings->issuer_trade_name)));
            $supplierParty->appendChild($partyName);
        }

        $supplierLegal = $dom->createElement('cac:PartyLegalEntity');
        $supplierLegal->appendChild($dom->createElement('cbc:RegistrationName', $this->escapeXml($settings->issuer_legal_name)));

        $regAddress = $dom->createElement('cac:RegistrationAddress');
        $regAddress->appendChild($dom->createElement('cbc:ID', $settings->ubigeo ?: '150101'));
        $regAddress->appendChild($dom->createElement('cbc:AddressTypeCode', '0000'));
        if (! empty($settings->issuer_address)) {
            $addressLine = $dom->createElement('cac:AddressLine');
            $addressLine->appendChild($dom->createElement('cbc:Line', $this->escapeXml((string) $settings->issuer_address)));
            $regAddress->appendChild($addressLine);
        }
        $country = $dom->createElement('cac:Country');
        $country->appendChild($dom->createElement('cbc:IdentificationCode', 'PE'));
        $regAddress->appendChild($country);

        $supplierLegal->appendChild($regAddress);
        $supplierParty->appendChild($supplierLegal);
        $supplier->appendChild($supplierParty);
        $root->appendChild($supplier);
    }

    protected function appendPaymentTerms(DOMDocument $dom, DOMElement $root, ElectronicDocument $document): void
    {
        $isCredit = strtolower((string) $document->payment_terms) === 'credito';

        $terms = $dom->createElement('cac:PaymentTerms');
        $terms->appendChild($dom->createElement('cbc:ID', 'FormaPago'));
        $terms->appendChild($dom->createElement('cbc:PaymentMeansID', $isCredit ? 'Credito' : 'Contado'));

        if ($isCredit) {
            $installments = is_array($document->installments) ? $document->installments : [];
            $pendingNet = count($installments) > 0
                ? array_sum(array_map(fn ($c): float => (float) $c['amount'], $installments))
                : (float) $document->total_amount;

            $amtEl = $dom->createElement('cbc:Amount', number_format($pendingNet, 2, '.', ''));
            $amtEl->setAttribute('currencyID', $document->currency_code);
            $terms->appendChild($amtEl);
            $root->appendChild($terms);

            foreach ($installments as $idx => $quota) {
                $qTerms = $dom->createElement('cac:PaymentTerms');
                $qTerms->appendChild($dom->createElement('cbc:ID', 'FormaPago'));
                $qTerms->appendChild($dom->createElement('cbc:PaymentMeansID', sprintf('Cuota%03d', $idx + 1)));
                $qAmt = $dom->createElement('cbc:Amount', number_format((float) $quota['amount'], 2, '.', ''));
                $qAmt->setAttribute('currencyID', $document->currency_code);
                $qTerms->appendChild($qAmt);
                if (! empty($quota['due_date'])) {
                    $qTerms->appendChild($dom->createElement('cbc:PaymentDueDate', $quota['due_date']));
                }
                $root->appendChild($qTerms);
            }

            return;
        }

        $root->appendChild($terms);
    }

    protected function appendGlobalTaxTotal(DOMDocument $dom, DOMElement $root, ElectronicDocument $document): void
    {
        $taxTotal = $dom->createElement('cac:TaxTotal');
        $taxAmountEl = $dom->createElement('cbc:TaxAmount', number_format((float) $document->tax_amount, 2, '.', ''));
        $taxAmountEl->setAttribute('currencyID', $document->currency_code);
        $taxTotal->appendChild($taxAmountEl);

        $buckets = [
            'taxable_18' => ['base' => 0.0, 'tax' => 0.0, 'id' => '1000', 'name' => 'IGV', 'type' => 'VAT'],
            'exempt' => ['base' => 0.0, 'tax' => 0.0, 'id' => '9997', 'name' => 'EXO', 'type' => 'VAT'],
            'unaffected' => ['base' => 0.0, 'tax' => 0.0, 'id' => '9998', 'name' => 'INA', 'type' => 'FRE'],
        ];

        foreach ($document->items as $item) {
            /** @var ElectronicDocumentItem $item */
            $key = isset($buckets[$item->tax_classification]) ? $item->tax_classification : 'taxable_18';
            $buckets[$key]['base'] += (float) $item->subtotal;
            $buckets[$key]['tax'] += (float) $item->tax_amount;
        }

        if ($document->items->isEmpty()) {
            $fallbackKey = (float) $document->tax_amount > 0 ? 'taxable_18' : 'exempt';
            $buckets[$fallbackKey]['base'] = (float) $document->subtotal;
            $buckets[$fallbackKey]['tax'] = (float) $document->tax_amount;
        }

        foreach ($buckets as $bucket) {
            if ($bucket['base'] <= 0.0 && $bucket['tax'] <= 0.0) {
                continue;
            }

            $sub = $dom->createElement('cac:TaxSubtotal');
            $taxableEl = $dom->createElement('cbc:TaxableAmount', number_format($bucket['base'], 2, '.', ''));
            $taxableEl->setAttribute('currencyID', $document->currency_code);
            $sub->appendChild($taxableEl);

            $subTaxEl = $dom->createElement('cbc:TaxAmount', number_format($bucket['tax'], 2, '.', ''));
            $subTaxEl->setAttribute('currencyID', $document->currency_code);
            $sub->appendChild($subTaxEl);

            $cat = $dom->createElement('cac:TaxCategory');
            $scheme = $dom->createElement('cac:TaxScheme');
            $scheme->appendChild($dom->createElement('cbc:ID', $bucket['id']));
            $scheme->appendChild($dom->createElement('cbc:Name', $bucket['name']));
            $scheme->appendChild($dom->createElement('cbc:TaxTypeCode', $bucket['type']));
            $cat->appendChild($scheme);
            $sub->appendChild($cat);

            $taxTotal->appendChild($sub);
        }

        $root->appendChild($taxTotal);
    }

    protected function appendLine(
        DOMDocument $dom,
        DOMElement $root,
        ElectronicDocument $document,
        ElectronicDocumentItem $item,
        int $lineNumber,
        string $lineTag,
        string $qtyTag
    ): void {
        $lineEl = $dom->createElement($lineTag);
        $lineEl->appendChild($dom->createElement('cbc:ID', (string) $lineNumber));

        $qty = max(0.0001, (float) $item->quantity);
        $qtyEl = $dom->createElement($qtyTag, number_format($qty, 4, '.', ''));
        $qtyEl->setAttribute('unitCode', $item->unit_code ?: 'NIU');
        $lineEl->appendChild($qtyEl);

        $lineSubtotal = (float) $item->subtotal;
        $lineTax = (float) $item->tax_amount;
        $lineTotal = (float) $item->total_amount;

        $lineExtEl = $dom->createElement('cbc:LineExtensionAmount', number_format($lineSubtotal, 2, '.', ''));
        $lineExtEl->setAttribute('currencyID', $document->currency_code);
        $lineEl->appendChild($lineExtEl);

        // cac:PricingReference -> Price including IGV (PriceTypeCode = 01)
        $priceInclIgv = round($lineTotal / $qty, 4);
        $pricingRef = $dom->createElement('cac:PricingReference');
        $altPrice = $dom->createElement('cac:AlternativeConditionPrice');
        $altPriceAmt = $dom->createElement('cbc:PriceAmount', number_format($priceInclIgv, 4, '.', ''));
        $altPriceAmt->setAttribute('currencyID', $document->currency_code);
        $altPrice->appendChild($altPriceAmt);
        $altPrice->appendChild($dom->createElement('cbc:PriceTypeCode', '01'));
        $pricingRef->appendChild($altPrice);
        $lineEl->appendChild($pricingRef);

        // Line TaxTotal with Catalog 07 TaxExemptionReasonCode
        [$exemptionCode, $taxPercent, $schemeId, $schemeName, $schemeType] = match ($item->tax_classification) {
            'exempt' => ['20', '0', '9997', 'EXO', 'VAT'],
            'unaffected' => ['30', '0', '9998', 'INA', 'FRE'],
            default => ['10', '18', '1000', 'IGV', 'VAT'],
        };

        $lineTaxTotal = $dom->createElement('cac:TaxTotal');
        $lineTaxAmt = $dom->createElement('cbc:TaxAmount', number_format($lineTax, 2, '.', ''));
        $lineTaxAmt->setAttribute('currencyID', $document->currency_code);
        $lineTaxTotal->appendChild($lineTaxAmt);

        $lineTaxSub = $dom->createElement('cac:TaxSubtotal');
        $lineTaxable = $dom->createElement('cbc:TaxableAmount', number_format($lineSubtotal, 2, '.', ''));
        $lineTaxable->setAttribute('currencyID', $document->currency_code);
        $lineTaxSub->appendChild($lineTaxable);

        $lineSubTax = $dom->createElement('cbc:TaxAmount', number_format($lineTax, 2, '.', ''));
        $lineSubTax->setAttribute('currencyID', $document->currency_code);
        $lineTaxSub->appendChild($lineSubTax);

        $lineTaxCat = $dom->createElement('cac:TaxCategory');
        $lineTaxCat->appendChild($dom->createElement('cbc:Percent', $taxPercent));
        $lineTaxCat->appendChild($dom->createElement('cbc:TaxExemptionReasonCode', $exemptionCode));
        $lineTaxScheme = $dom->createElement('cac:TaxScheme');
        $lineTaxScheme->appendChild($dom->createElement('cbc:ID', $schemeId));
        $lineTaxScheme->appendChild($dom->createElement('cbc:Name', $schemeName));
        $lineTaxScheme->appendChild($dom->createElement('cbc:TaxTypeCode', $schemeType));
        $lineTaxCat->appendChild($lineTaxScheme);
        $lineTaxSub->appendChild($lineTaxCat);
        $lineTaxTotal->appendChild($lineTaxSub);
        $lineEl->appendChild($lineTaxTotal);

        // Item Description & SKU
        $itemEl = $dom->createElement('cac:Item');
        $itemEl->appendChild($dom->createElement('cbc:Description', $this->escapeXml($item->product_name)));
        if (! empty($item->product_sku)) {
            $sellersId = $dom->createElement('cac:SellersItemIdentification');
            $sellersId->appendChild($dom->createElement('cbc:ID', $this->escapeXml($item->product_sku)));
            $itemEl->appendChild($sellersId);
        }
        $lineEl->appendChild($itemEl);

        // Unit value EXCLUDING IGV
        $unitValueExclIgv = round($lineSubtotal / $qty, 4);
        $priceEl = $dom->createElement('cac:Price');
        $priceAmt = $dom->createElement('cbc:PriceAmount', number_format($unitValueExclIgv, 4, '.', ''));
        $priceAmt->setAttribute('currencyID', $document->currency_code);
        $priceEl->appendChild($priceAmt);
        $lineEl->appendChild($priceEl);

        $root->appendChild($lineEl);
    }

    protected function escapeXml(string $value): string
    {
        return htmlspecialchars($value, ENT_XML1 | ENT_QUOTES, 'UTF-8');
    }
}
