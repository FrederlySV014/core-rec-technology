<?php

namespace App\Modules\SunatBilling\Enums;

enum BillingProvider: string
{
    case SunatDirect = 'sunat_direct';
    case PseOseRest = 'pse_ose_rest';

    public function label(): string
    {
        return match ($this) {
            self::SunatDirect => 'SUNAT Directo (UBL 2.1 + Certificado)',
            self::PseOseRest => 'Proveedor Externo PSE / OSE (API REST)',
        };
    }
}
