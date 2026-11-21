<?php

namespace App\Modules\Sales\Enums;

enum SalesQuoteStatus: string
{
    case Draft = 'draft';
    case Sent = 'sent';
    case Accepted = 'accepted';
    case Rejected = 'rejected';
    case Converted = 'converted';
    case Expired = 'expired';

    public function label(): string
    {
        return match ($this) {
            self::Draft => 'Borrador',
            self::Sent => 'Emitida',
            self::Accepted => 'Aceptada',
            self::Rejected => 'Rechazada',
            self::Converted => 'Convertida',
            self::Expired => 'Vencida',
        };
    }
}
