<?php

namespace App\Modules\Licensing\Enums;

enum InvoiceType: string
{
    case Subscription = 'subscription';
    case Extraordinary = 'extraordinary';
}
