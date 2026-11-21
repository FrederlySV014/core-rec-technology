<?php

namespace App\Modules\Catalog\Enums;

enum ItemType: string
{
    case Standard = 'standard';
    case Service = 'service';

    public function label(): string
    {
        return match ($this) {
            self::Standard => 'Producto Físico (Inventariable)',
            self::Service => 'Servicio (Intangible / Sin Stock)',
        };
    }

    public function isPhysical(): bool
    {
        return $this === self::Standard;
    }
}
