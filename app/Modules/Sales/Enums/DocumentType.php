<?php

namespace App\Modules\Sales\Enums;

enum DocumentType: string
{
    case Dni = 'dni';
    case Ruc = 'ruc';
    case Ce = 'ce';
    case Passport = 'passport';
    case Other = 'other';

    public function label(): string
    {
        return match ($this) {
            self::Dni => 'DNI',
            self::Ruc => 'RUC',
            self::Ce => 'Carné de Extranjería',
            self::Passport => 'Pasaporte',
            self::Other => 'Otro Documento',
        };
    }
}
