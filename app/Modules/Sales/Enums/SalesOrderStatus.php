<?php

namespace App\Modules\Sales\Enums;

enum SalesOrderStatus: string
{
    case Draft = 'draft';
    case Confirmed = 'confirmed';
    case Completed = 'completed';
    case Cancelled = 'cancelled';

    public function label(): string
    {
        return match ($this) {
            self::Draft => 'Pedido (Borrador)',
            self::Confirmed => 'Confirmado',
            self::Completed => 'Completada',
            self::Cancelled => 'Anulada',
        };
    }
}
