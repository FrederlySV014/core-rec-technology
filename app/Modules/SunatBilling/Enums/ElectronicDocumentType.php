<?php

namespace App\Modules\SunatBilling\Enums;

enum ElectronicDocumentType: string
{
    case Invoice = '01';
    case Receipt = '03';
    case CreditNote = '07';
    case DebitNote = '08';

    public function label(): string
    {
        return match ($this) {
            self::Invoice => 'Factura Electrónica',
            self::Receipt => 'Boleta de Venta Electrónica',
            self::CreditNote => 'Nota de Crédito Electrónica',
            self::DebitNote => 'Nota de Débito Electrónica',
        };
    }

    public function defaultSeriesPrefix(): string
    {
        return match ($this) {
            self::Invoice => 'F001',
            self::Receipt => 'B001',
            self::CreditNote => 'FC01',
            self::DebitNote => 'FD01',
        };
    }
}
