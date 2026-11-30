<?php

namespace App\Modules\SunatBilling\Support;

use App\Modules\SunatBilling\Enums\ElectronicDocumentType;
use App\Modules\SunatBilling\Models\BillingSetting;
use App\Modules\SunatBilling\Models\ElectronicDocument;

class SunatCatalogs
{
    /**
     * SUNAT Catalog No. 09: Credit Note Reason Codes.
     *
     * @var array<int|string, string>
     */
    public const CREDIT_NOTE_REASONS = [
        '01' => 'Anulación de la operación',
        '02' => 'Anulación por error en el RUC',
        '03' => 'Corrección por error en la descripción',
        '04' => 'Descuento global',
        '05' => 'Descuento por ítem',
        '06' => 'Devolución total',
        '07' => 'Devolución por ítem',
        '08' => 'Bonificación',
        '09' => 'Disminución en el valor',
        '10' => 'Otros conceptos',
        '11' => 'Ajustes de operaciones de exportación',
        '12' => 'Ajustes afectos al IVAP',
        '13' => 'Corrección del monto neto pendiente de pago y/o fechas de vencimiento',
    ];

    /**
     * SUNAT Catalog No. 10: Debit Note Reason Codes.
     *
     * @var array<int|string, string>
     */
    public const DEBIT_NOTE_REASONS = [
        '01' => 'Intereses por mora',
        '02' => 'Aumento en el valor',
        '03' => 'Penalidades / otros conceptos',
        '10' => 'Ajustes de operaciones de exportación',
        '11' => 'Ajustes afectos al IVAP',
    ];

    /**
     * @return list<string>
     */
    public static function creditNoteCodes(): array
    {
        return array_map(
            static fn (int|string $code): string => (string) $code,
            array_keys(self::CREDIT_NOTE_REASONS)
        );
    }

    /**
     * @return list<string>
     */
    public static function debitNoteCodes(): array
    {
        return array_map(
            static fn (int|string $code): string => (string) $code,
            array_keys(self::DEBIT_NOTE_REASONS)
        );
    }

    /**
     * Maximum days allowed to send Facturas (3 calendar days from day after issue)
     * and Boletas / Summaries / Void communications (7 calendar days).
     */
    public const FACTURA_SEND_DEADLINE_DAYS = 3;

    public const BOLETA_SUMMARY_DEADLINE_DAYS = 7;

    public const VOID_DEADLINE_DAYS = 7;

    /**
     * Map internal customer document types to SUNAT Catalog No. 06 codes.
     */
    public static function customerDocumentSchemeId(string $documentType): string
    {
        return match (strtolower($documentType)) {
            'ruc' => '6',
            'dni' => '1',
            'ce' => '4',
            'passport' => '7',
            default => '0',
        };
    }

    /**
     * Validate Peruvian SUNAT series prefix convention per document type.
     */
    public static function isValidSeriesForType(ElectronicDocumentType $type, string $series): bool
    {
        $normalized = strtoupper(trim($series));

        return match ($type) {
            ElectronicDocumentType::Invoice => preg_match('/^F[A-Z0-9]{3}$/', $normalized) === 1,
            ElectronicDocumentType::Receipt => preg_match('/^B[A-Z0-9]{3}$/', $normalized) === 1,
            ElectronicDocumentType::CreditNote,
            ElectronicDocumentType::DebitNote => preg_match('/^[FB][A-Z0-9]{3}$/', $normalized) === 1,
        };
    }

    /**
     * Build the official pipe-delimited SUNAT QR payload string.
     * Format: RUC|TIPO|SERIE|CORRELATIVO|IGV|TOTAL|FECHA_YYYY-MM-DD|TIPO_DOC_CLI|NUM_DOC_CLI|HASH|
     */
    public static function buildQrPayload(ElectronicDocument $document, BillingSetting $settings): string
    {
        $issueDate = ($document->issued_at ?? $document->created_at ?? now())->format('Y-m-d');
        $custDocType = self::customerDocumentSchemeId($document->customer_document_type);
        $custDocNum = $document->customer_document_number ?: '00000000';
        $correlative = str_pad((string) $document->correlative, 8, '0', STR_PAD_LEFT);
        $tax = number_format((float) $document->tax_amount, 2, '.', '');
        $total = number_format((float) $document->total_amount, 2, '.', '');
        $hash = $document->hash_cpe ?? '';

        return implode('|', [
            $settings->issuer_ruc,
            $document->document_type->value,
            $document->series,
            $correlative,
            $tax,
            $total,
            $issueDate,
            $custDocType,
            $custDocNum,
            $hash,
        ]).'|';
    }

    /**
     * Whether a document requires VoidedDocuments (RA) or SummaryDocuments (RC) when voided.
     * Facturas and F-series notes use RA; Boletas and B-series notes use RC.
     */
    public static function usesSummaryVoid(ElectronicDocument $document): bool
    {
        if ($document->document_type === ElectronicDocumentType::Receipt) {
            return true;
        }

        return str_starts_with(strtoupper($document->series), 'B');
    }
}
