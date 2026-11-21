<?php

namespace App\Modules\Sales\Enums;

enum DiscountType: string
{
    case None = 'none';
    case Percentage = 'percentage';
    case Fixed = 'fixed';

    public function label(): string
    {
        return match ($this) {
            self::None => 'Sin Descuento',
            self::Percentage => 'Porcentaje (%)',
            self::Fixed => 'Monto Fijo',
        };
    }
}
