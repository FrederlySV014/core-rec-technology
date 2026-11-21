<?php

namespace App\Modules\Sales\Enums;

enum PaymentMethod: string
{
    case Cash = 'cash';
    case Card = 'card';
    case Transfer = 'transfer';
    case YapePlin = 'yape_plin';
    case Credit = 'credit';

    public function label(): string
    {
        return match ($this) {
            self::Cash => 'Efectivo',
            self::Card => 'Tarjeta de Débito / Crédito',
            self::Transfer => 'Transferencia Bancaria',
            self::YapePlin => 'Billetera Digital (Yape / Plin)',
            self::Credit => 'Crédito Comercial',
        };
    }
}
