<?php

namespace App\Modules\SunatBilling\DTOs;

use App\Modules\SunatBilling\Enums\ElectronicDocumentStatus;

readonly class BillingEmissionResult
{
    /**
     * @param  array<string, mixed>  $rawResponse
     */
    public function __construct(
        public ElectronicDocumentStatus $status,
        public string $responseCode,
        public string $responseDescription,
        public ?string $hashCpe = null,
        public ?string $cdrContent = null,
        public ?string $ticket = null,
        public array $rawResponse = [],
    ) {}
}
