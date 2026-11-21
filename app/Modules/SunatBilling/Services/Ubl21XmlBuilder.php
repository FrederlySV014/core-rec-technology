<?php

namespace App\Modules\SunatBilling\Services;

use App\Modules\SunatBilling\Enums\ElectronicDocumentType;
use App\Modules\SunatBilling\Models\BillingSetting;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use App\Modules\SunatBilling\Models\ElectronicDocumentItem;
use DOMDocument;

class Ubl21XmlBuilder
{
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
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:cac', 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2');
        $root->setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:cbc', 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2');
        $dom->appendChild($root);

        $root->appendChild($dom->createElement('cbc:UBLVersionID', '2.1'));
        $root->appendChild($dom->createElement('cbc:CustomizationID', '2.0'));
        $root->appendChild($dom->createElement('cbc:ID', $document->full_number));
        $root->appendChild($dom->createElement('cbc:IssueDate', ($document->issued_at ?? now())->format('Y-m-d')));
        $root->appendChild($dom->createElement('cbc:IssueTime', ($document->issued_at ?? now())->format('H:i:s')));

        if (in_array($document->document_type, [ElectronicDocumentType::Invoice, ElectronicDocumentType::Receipt], true)) {
            $typeCode = $dom->createElement('cbc:InvoiceTypeCode', $document->document_type->value);
            $typeCode->setAttribute('listID', '0101');
            $root->appendChild($typeCode);
        }

        $root->appendChild($dom->createElement('cbc:DocumentCurrencyCode', $document->currency_code));

        // Discrepancy & BillingReference for Credit / Debit Notes
        if (in_array($document->document_type, [ElectronicDocumentType::CreditNote, ElectronicDocumentType::DebitNote], true) && $document->relatedDocument) {
            $discrepancy = $dom->createElement('cac:DiscrepancyResponse');
            $discrepancy->appendChild($dom->createElement('cbc:ReferenceID', $document->relatedDocument->full_number));
            $discrepancy->appendChild($dom->createElement('cbc:ResponseCode', $document->correction_reason_code ?? '01'));
            $discrepancy->appendChild($dom->createElement('cbc:Description', htmlspecialchars($document->correction_reason_description ?? 'Corrección de comprobante', ENT_XML1)));
            $root->appendChild($discrepancy);

            $billingRef = $dom->createElement('cac:BillingReference');
            $invRef = $dom->createElement('cac:InvoiceDocumentReference');
            $invRef->appendChild($dom->createElement('cbc:ID', $document->relatedDocument->full_number));
            $invRef->appendChild($dom->createElement('cbc:DocumentTypeCode', $document->relatedDocument->document_type->value));
            $billingRef->appendChild($invRef);
            $root->appendChild($billingRef);
        }

        // Supplier Party (Issuer)
        $supplier = $dom->createElement('cac:AccountingSupplierParty');
        $supplierParty = $dom->createElement('cac:Party');
        $supplierIdent = $dom->createElement('cac:PartyIdentification');
        $supplierId = $dom->createElement('cbc:ID', $settings->issuer_ruc);
        $supplierId->setAttribute('schemeID', '6');
        $supplierIdent->appendChild($supplierId);
        $supplierParty->appendChild($supplierIdent);
        $supplierLegal = $dom->createElement('cac:PartyLegalEntity');
        $supplierLegal->appendChild($dom->createElement('cbc:RegistrationName', htmlspecialchars($settings->issuer_legal_name, ENT_XML1)));
        $supplierParty->appendChild($supplierLegal);
        $supplier->appendChild($supplierParty);
        $root->appendChild($supplier);

        // Customer Party
        $customer = $dom->createElement('cac:AccountingCustomerParty');
        $customerParty = $dom->createElement('cac:Party');
        $customerIdent = $dom->createElement('cac:PartyIdentification');
        $custSchemeId = match ($document->customer_document_type) {
            'ruc' => '6',
            'dni' => '1',
            'ce' => '4',
            'passport' => '7',
            default => '0',
        };
        $customerId = $dom->createElement('cbc:ID', $document->customer_document_number ?: '00000000');
        $customerId->setAttribute('schemeID', $custSchemeId);
        $customerIdent->appendChild($customerId);
        $customerParty->appendChild($customerIdent);
        $customerLegal = $dom->createElement('cac:PartyLegalEntity');
        $customerLegal->appendChild($dom->createElement('cbc:RegistrationName', htmlspecialchars($document->customer_name, ENT_XML1)));
        $customerParty->appendChild($customerLegal);
        $customer->appendChild($customerParty);
        $root->appendChild($customer);

        // Tax Total
        $taxTotal = $dom->createElement('cac:TaxTotal');
        $taxAmountEl = $dom->createElement('cbc:TaxAmount', number_format((float) $document->tax_amount, 2, '.', ''));
        $taxAmountEl->setAttribute('currencyID', $document->currency_code);
        $taxTotal->appendChild($taxAmountEl);
        $root->appendChild($taxTotal);

        // Legal Monetary Total
        $monetaryTag = $document->document_type === ElectronicDocumentType::DebitNote
            ? 'cac:RequestedMonetaryTotal'
            : 'cac:LegalMonetaryTotal';
        $monetary = $dom->createElement($monetaryTag);
        $lineExt = $dom->createElement('cbc:LineExtensionAmount', number_format((float) $document->subtotal, 2, '.', ''));
        $lineExt->setAttribute('currencyID', $document->currency_code);
        $monetary->appendChild($lineExt);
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
            $lineEl = $dom->createElement($lineTag);
            $lineEl->appendChild($dom->createElement('cbc:ID', (string) ($idx + 1)));

            $qtyEl = $dom->createElement($qtyTag, number_format((float) $item->quantity, 4, '.', ''));
            $qtyEl->setAttribute('unitCode', $item->unit_code ?: 'NIU');
            $lineEl->appendChild($qtyEl);

            $lineExtEl = $dom->createElement('cbc:LineExtensionAmount', number_format((float) $item->subtotal, 2, '.', ''));
            $lineExtEl->setAttribute('currencyID', $document->currency_code);
            $lineEl->appendChild($lineExtEl);

            $itemEl = $dom->createElement('cac:Item');
            $itemEl->appendChild($dom->createElement('cbc:Description', htmlspecialchars($item->product_name, ENT_XML1)));
            $lineEl->appendChild($itemEl);

            $priceEl = $dom->createElement('cac:Price');
            $priceAmt = $dom->createElement('cbc:PriceAmount', number_format((float) $item->unit_price, 4, '.', ''));
            $priceAmt->setAttribute('currencyID', $document->currency_code);
            $priceEl->appendChild($priceAmt);
            $lineEl->appendChild($priceEl);

            $root->appendChild($lineEl);
        }

        return (string) $dom->saveXML();
    }
}
