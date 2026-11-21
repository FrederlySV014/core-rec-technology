<?php

namespace App\Modules\SunatBilling\Services;

use App\Modules\SunatBilling\Contracts\ElectronicBillingProviderInterface;
use App\Modules\SunatBilling\Enums\BillingProvider;
use App\Modules\SunatBilling\Providers\PseOseRestProvider;
use App\Modules\SunatBilling\Providers\SunatDirectProvider;

class ElectronicBillingProviderResolver
{
    public function __construct(
        protected SunatDirectProvider $sunatDirect,
        protected PseOseRestProvider $pseOseRest
    ) {}

    public function resolve(BillingProvider $provider): ElectronicBillingProviderInterface
    {
        return match ($provider) {
            BillingProvider::SunatDirect => $this->sunatDirect,
            BillingProvider::PseOseRest => $this->pseOseRest,
        };
    }
}
