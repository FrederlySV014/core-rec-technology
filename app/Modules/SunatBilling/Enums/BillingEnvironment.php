<?php

namespace App\Modules\SunatBilling\Enums;

enum BillingEnvironment: string
{
    case Beta = 'beta';
    case Production = 'production';

    public function label(): string
    {
        return match ($this) {
            self::Beta => 'Beta / Homologación',
            self::Production => 'Producción',
        };
    }
}
