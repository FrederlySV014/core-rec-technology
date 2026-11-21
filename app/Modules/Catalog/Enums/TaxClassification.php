<?php

namespace App\Modules\Catalog\Enums;

enum TaxClassification: string
{
    case Taxable18 = 'taxable_18';
    case Exempt = 'exempt';
    case Unaffected = 'unaffected';

    public function label(): string
    {
        return match ($this) {
            self::Taxable18 => 'Gravado (IGV 18%)',
            self::Exempt => 'Exonerado (Apéndice I/II Ley IGV)',
            self::Unaffected => 'Inafecto de IGV',
        };
    }

    /**
     * Applicable tax rate percentage (0.18 or 0.00).
     */
    public function taxRate(): float
    {
        return match ($this) {
            self::Taxable18 => 0.18,
            self::Exempt, self::Unaffected => 0.0,
        };
    }

    /**
     * SUNAT Catalog 07 / UBL Tax Type code.
     */
    public function sunatTaxTypeCode(): string
    {
        return match ($this) {
            self::Taxable18 => '1000', // IGV
            self::Exempt => '9997',    // EXONERADO
            self::Unaffected => '9998', // INAFECTO
        };
    }
}
