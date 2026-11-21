<?php

namespace App\Modules\Sales\Enums;

enum SalesNoteStatus: string
{
    case Issued = 'issued';
    case Formalized = 'formalized';
    case Cancelled = 'cancelled';

    public function label(): string
    {
        return match ($this) {
            self::Issued => 'Emitida',
            self::Formalized => 'Formalizada',
            self::Cancelled => 'Anulada',
        };
    }
}
