<?php

namespace App\Modules\Inventory\Enums;

enum InventoryCountStatus: string
{
    case InProgress = 'in_progress';
    case Completed = 'completed';
    case Cancelled = 'cancelled';

    /**
     * Human-readable label in Spanish.
     */
    public function label(): string
    {
        return match ($this) {
            self::InProgress => 'En Progreso',
            self::Completed => 'Completado',
            self::Cancelled => 'Anulado',
        };
    }
}
