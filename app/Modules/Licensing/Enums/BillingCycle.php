<?php

namespace App\Modules\Licensing\Enums;

enum BillingCycle: string
{
    case Monthly = 'monthly';
    case Annual = 'annual';
    case Custom = 'custom';
}
