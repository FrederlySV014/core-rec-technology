<?php

namespace App\Modules\Companies\Support\TaxIdValidators;

interface TaxIdValidatorInterface
{
    /**
     * Validate the given tax identifier format and check digit (when applicable).
     * Returns an explicit error message on failure, or null when valid.
     */
    public function validate(string $taxIdType, string $taxId): ?string;

    /**
     * Infer standardized taxpayer type ('legal_entity', 'natural_business', 'special_entity') from the tax ID.
     */
    public function inferTaxpayerType(string $taxIdType, string $taxId): ?string;
}
