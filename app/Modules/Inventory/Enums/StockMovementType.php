<?php

namespace App\Modules\Inventory\Enums;

enum StockMovementType: string
{
    case Initial = 'initial';
    case Purchase = 'purchase';
    case Sale = 'sale';
    case TransferIn = 'transfer_in';
    case TransferOut = 'transfer_out';
    case AdjustmentIn = 'adjustment_in';
    case AdjustmentOut = 'adjustment_out';

    /**
     * Determine if this movement adds stock to the warehouse.
     */
    public function isAddition(): bool
    {
        return in_array($this, [
            self::Initial,
            self::Purchase,
            self::TransferIn,
            self::AdjustmentIn,
        ], true);
    }

    /**
     * Determine if this movement subtracts stock from the warehouse.
     */
    public function isSubtraction(): bool
    {
        return in_array($this, [
            self::Sale,
            self::TransferOut,
            self::AdjustmentOut,
        ], true);
    }

    /**
     * Human-readable label in Spanish.
     */
    public function label(): string
    {
        return match ($this) {
            self::Initial => 'Saldo Inicial',
            self::Purchase => 'Entrada por Compra',
            self::Sale => 'Salida por Venta',
            self::TransferIn => 'Entrada por Transferencia',
            self::TransferOut => 'Salida por Transferencia',
            self::AdjustmentIn => 'Ajuste Positivo (Sobrante)',
            self::AdjustmentOut => 'Ajuste Negativo (Merma/Faltante)',
        };
    }
}
