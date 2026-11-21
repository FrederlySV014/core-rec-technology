<?php

namespace App\Modules\SunatBilling\Enums;

enum ElectronicDocumentStatus: string
{
    case Pending = 'pending';
    case Sent = 'sent';
    case Accepted = 'accepted';
    case Observed = 'observed';
    case Rejected = 'rejected';
    case Voided = 'voided';

    public function label(): string
    {
        return match ($this) {
            self::Pending => 'Pendiente',
            self::Sent => 'Enviado',
            self::Accepted => 'Aceptado SUNAT',
            self::Observed => 'Aceptado con Observaciones',
            self::Rejected => 'Rechazado',
            self::Voided => 'Comunicado de Baja',
        };
    }
}
