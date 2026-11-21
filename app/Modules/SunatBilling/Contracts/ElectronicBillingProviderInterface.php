<?php

namespace App\Modules\SunatBilling\Contracts;

use App\Modules\SunatBilling\DTOs\BillingEmissionResult;
use App\Modules\SunatBilling\Models\BillingSetting;
use App\Modules\SunatBilling\Models\ElectronicDocument;

interface ElectronicBillingProviderInterface
{
    /**
     * Emit an electronic document using the configured provider transport.
     */
    public function emit(
        ElectronicDocument $document,
        BillingSetting $settings,
        string $xmlContent
    ): BillingEmissionResult;

    /**
     * Query the current acceptance status (CDR / ticket) of a previously sent document.
     */
    public function queryStatus(
        ElectronicDocument $document,
        BillingSetting $settings
    ): BillingEmissionResult;
}
