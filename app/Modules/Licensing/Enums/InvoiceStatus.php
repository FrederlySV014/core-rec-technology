<?php

namespace App\Modules\Licensing\Enums;

enum InvoiceStatus: string
{
    case Pending = 'pending';
    case Paid = 'paid';
    case Overdue = 'overdue';
    case Voided = 'voided';
}
