<?php

namespace App\Modules\Companies\Rules;

use App\Modules\Companies\Support\CountryFiscalRegistry;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

class ValidPhoneNumber implements ValidationRule
{
    public function __construct(
        protected string $countryCode = 'PE'
    ) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if ($value === null || $value === '') {
            return;
        }

        if (! is_string($value)) {
            $fail('El teléfono de contacto debe ser una cadena de texto válida.');

            return;
        }

        $trimmed = trim($value);
        if ($trimmed === '') {
            return;
        }

        if (preg_match('/[A-Za-z]/', $trimmed) === 1) {
            $fail('El teléfono de contacto no debe contener letras.');

            return;
        }

        if (preg_match('/^\+?[0-9\s\-()]{6,25}$/', $trimmed) !== 1) {
            $fail('El teléfono de contacto solo puede contener dígitos, espacios, guiones, paréntesis y un prefijo + inicial.');

            return;
        }

        $digitsOnly = preg_replace('/\D/', '', $trimmed) ?? '';
        $digitCount = strlen($digitsOnly);

        if ($digitCount < 6 || $digitCount > 15) {
            $fail('El teléfono de contacto debe tener entre 6 y 15 dígitos numéricos.');

            return;
        }

        if (str_starts_with($trimmed, '+')) {
            $matched = CountryFiscalRegistry::countryByDialCode($trimmed);

            if ($matched !== null) {
                $dialLen = strlen(substr($matched['phone_code'], 1));
                $localDigits = substr($digitsOnly, $dialLen);
                $this->validateLocalDigitsForCountry($matched, $localDigits, $fail);

                return;
            }

            if ($digitCount < 7) {
                $fail('El teléfono internacional debe incluir al menos 7 dígitos numéricos.');
            }

            return;
        }

        $country = CountryFiscalRegistry::countries()[strtoupper(trim($this->countryCode))] ?? null;
        if ($country !== null && $country['code'] !== 'OT') {
            $this->validateLocalDigitsForCountry($country, $digitsOnly, $fail);

            return;
        }

        if ($digitCount < 7) {
            $fail('El teléfono de contacto debe tener entre 7 y 15 dígitos numéricos.');
        }
    }

    /**
     * @param  array{code: string, name: string, phone_code: string, phone_min_digits: int, phone_max_digits: int}  $country
     */
    protected function validateLocalDigitsForCountry(array $country, string $localDigits, Closure $fail): void
    {
        $len = strlen($localDigits);

        if ($len < $country['phone_min_digits'] || $len > $country['phone_max_digits']) {
            $fail("Para {$country['name']} ({$country['phone_code']}), el número local debe tener entre {$country['phone_min_digits']} y {$country['phone_max_digits']} dígitos.");

            return;
        }

        if ($country['code'] === 'PE' && $len === 9 && ! str_starts_with($localDigits, '9')) {
            $fail('Un número celular peruano de 9 dígitos debe iniciar con 9 (ej. +51 999 999 999).');
        }
    }
}
