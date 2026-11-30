<?php

namespace App\Modules\Companies\Support\TaxIdValidators;

class LatamGenericTaxIdValidator implements TaxIdValidatorInterface
{
    public function __construct(
        protected string $countryCode
    ) {}

    public function validate(string $taxIdType, string $taxId): ?string
    {
        $country = strtoupper(trim($this->countryCode));
        $type = strtoupper(trim($taxIdType));
        $value = strtoupper(trim($taxId));

        return match ($country) {
            'CO' => $this->validateColombia($type, $value),
            'CL' => $this->validateChile($type, $value),
            'MX' => $this->validateMexico($type, $value),
            'EC' => $this->validateEcuador($type, $value),
            'AR' => $this->validateArgentina($type, $value),
            'BO' => $this->validateBolivia($type, $value),
            'ES' => $this->validateSpain($type, $value),
            'US' => $this->validateUnitedStates($type, $value),
            default => $this->validateGeneric($value),
        };
    }

    public function inferTaxpayerType(string $taxIdType, string $taxId): ?string
    {
        $country = strtoupper(trim($this->countryCode));
        $value = strtoupper(trim($taxId));

        if ($country === 'MX' && $taxIdType === 'RFC') {
            return strlen($value) === 12 ? 'legal_entity' : (strlen($value) === 13 ? 'natural_business' : null);
        }

        if ($country === 'AR' && $taxIdType === 'CUIT' && strlen($value) >= 2) {
            return str_starts_with($value, '3') ? 'legal_entity' : 'natural_business';
        }

        return null;
    }

    protected function validateColombia(string $type, string $value): ?string
    {
        if ($type === 'NIT' && ! preg_match('/^\d{9,10}$/', $value)) {
            return 'El NIT colombiano debe contener entre 9 y 10 dígitos numéricos (incluyendo dígito de verificación, sin guiones).';
        }

        if ($type === 'CC' && ! preg_match('/^\d{6,10}$/', $value)) {
            return 'La Cédula de Ciudadanía colombiana debe contener entre 6 y 10 dígitos numéricos.';
        }

        return null;
    }

    protected function validateChile(string $type, string $value): ?string
    {
        if ($type !== 'RUT') {
            return $this->validateGeneric($value);
        }

        $clean = str_replace(['.', '-'], '', $value);
        if (! preg_match('/^\d{7,8}[0-9K]$/', $clean)) {
            return 'El RUT chileno debe tener 7 u 8 dígitos seguidos de su dígito verificador (0-9 o K), sin puntos ni guiones.';
        }

        $body = substr($clean, 0, -1);
        $providedDv = substr($clean, -1);

        $sum = 0;
        $multiplier = 2;
        for ($i = strlen($body) - 1; $i >= 0; $i--) {
            $sum += ((int) $body[$i]) * $multiplier;
            $multiplier = $multiplier === 7 ? 2 : $multiplier + 1;
        }

        $remainder = 11 - ($sum % 11);
        $expectedDv = match ($remainder) {
            11 => '0',
            10 => 'K',
            default => (string) $remainder,
        };

        if ($providedDv !== $expectedDv) {
            return 'El RUT chileno ingresado no supera la validación de dígito verificador (Módulo 11).';
        }

        return null;
    }

    protected function validateMexico(string $type, string $value): ?string
    {
        if ($type === 'RFC' && ! preg_match('/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/u', $value)) {
            return 'El RFC mexicano debe tener 12 caracteres (Persona Moral) o 13 caracteres (Persona Física) con formato oficial válido.';
        }

        return null;
    }

    protected function validateEcuador(string $type, string $value): ?string
    {
        if ($type === 'RUC' && ! preg_match('/^\d{10}(?:00[1-9]|[0-9]{2}[1-9])$/', $value)) {
            return 'El RUC ecuatoriano debe contener exactamente 13 dígitos numéricos terminados en establecimiento (ej. 001).';
        }

        if ($type === 'CEDULA' && ! preg_match('/^\d{10}$/', $value)) {
            return 'La Cédula ecuatoriana debe contener exactamente 10 dígitos numéricos.';
        }

        return null;
    }

    protected function validateArgentina(string $type, string $value): ?string
    {
        if ($type !== 'CUIT') {
            return $this->validateGeneric($value);
        }

        if (! preg_match('/^\d{11}$/', $value)) {
            return 'El CUIT argentino debe contener exactamente 11 dígitos numéricos sin guiones.';
        }

        $weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
        $sum = 0;
        for ($i = 0; $i < 10; $i++) {
            $sum += ((int) $value[$i]) * $weights[$i];
        }

        $mod = 11 - ($sum % 11);
        $expected = match ($mod) {
            11 => 0,
            10 => 9,
            default => $mod,
        };

        if ((int) $value[10] !== $expected) {
            return 'El CUIT argentino ingresado no supera la validación matemática Módulo 11.';
        }

        return null;
    }

    protected function validateBolivia(string $type, string $value): ?string
    {
        if ($type === 'NIT' && ! preg_match('/^\d{7,13}$/', $value)) {
            return 'El NIT boliviano debe contener entre 7 y 13 dígitos numéricos.';
        }

        return null;
    }

    protected function validateSpain(string $type, string $value): ?string
    {
        if (! preg_match('/^[A-Z0-9]{9}$/', $value)) {
            return "El {$type} español debe contener exactamente 9 caracteres alfanuméricos.";
        }

        return null;
    }

    protected function validateUnitedStates(string $type, string $value): ?string
    {
        $clean = str_replace('-', '', $value);
        if ($type === 'EIN' && ! preg_match('/^\d{9}$/', $clean)) {
            return 'El EIN estadounidense debe contener exactamente 9 dígitos numéricos.';
        }

        return null;
    }

    protected function validateGeneric(string $value): ?string
    {
        if (! preg_match('/^[A-Z0-9\-]{5,20}$/', $value)) {
            return 'El identificador fiscal debe tener entre 5 y 20 caracteres alfanuméricos (o guiones).';
        }

        return null;
    }
}
