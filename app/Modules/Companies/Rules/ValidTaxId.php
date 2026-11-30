<?php

namespace App\Modules\Companies\Rules;

use App\Modules\Companies\Support\CountryFiscalRegistry;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

class ValidTaxId implements ValidationRule
{
    public function __construct(
        protected string $countryCode,
        protected string $taxIdType
    ) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value) || trim($value) === '') {
            $fail('El número fiscal es obligatorio.');

            return;
        }

        $allowedTypes = CountryFiscalRegistry::taxIdTypesForCountry($this->countryCode);
        if ($allowedTypes === [] || ! in_array(strtoupper(trim($this->taxIdType)), $allowedTypes, true)) {
            $fail("El tipo de documento [{$this->taxIdType}] no corresponde al país [{$this->countryCode}].");

            return;
        }

        $validator = CountryFiscalRegistry::validatorFor($this->countryCode);
        $error = $validator->validate($this->taxIdType, $value);

        if ($error !== null) {
            $fail($error);
        }
    }
}
