<?php

namespace App\Modules\Sales\Enums;

enum SalesOrderStatus: string
{
    case Completed = 'completed';
    case Cancelled = 'cancelled';

    public function label(): string
    {
        return match ($this) {
            self::Completed => 'Completada',
            self::Cancelled => 'Anulada',
        };
    }
}
