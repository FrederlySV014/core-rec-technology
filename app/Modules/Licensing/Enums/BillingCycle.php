<?php

namespace App\Modules\Licensing\Enums;

enum BillingCycle: string
{
    case Monthly = 'monthly';
    case Annual = 'annual';
    case OneTime = 'one_time';
    case Custom = 'custom';
}
