<?php

namespace App\Modules\Companies\Support\TaxIdValidators;

class PeruTaxIdValidator implements TaxIdValidatorInterface
{
    /**
     * Official SUNAT Modulo 11 weights for the first 10 digits of a Peruvian RUC.
     *
     * @var list<int>
     */
    protected const RUC_WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

    /**
     * Official SUNAT RUC prefixes.
     *
     * @var list<string>
     */
    protected const VALID_RUC_PREFIXES = ['10', '15', '17', '20'];

    public function validate(string $taxIdType, string $taxId): ?string
    {
        $type = strtoupper(trim($taxIdType));
        $value = trim($taxId);

        if ($type === 'RUC') {
            return $this->validateRuc($value);
        }

        if ($type === 'DNI') {
            if (! preg_match('/^\d{8}$/', $value)) {
                return 'El DNI peruano debe contener exactamente 8 dígitos numéricos.';
            }

            return null;
        }

        return "El tipo de documento [{$type}] no es válido para Perú (PE).";
    }

    public function inferTaxpayerType(string $taxIdType, string $taxId): ?string
    {
        $type = strtoupper(trim($taxIdType));
        $value = trim($taxId);

        if ($type === 'DNI') {
            return 'natural_business';
        }

        if ($type !== 'RUC' || strlen($value) < 2) {
            return null;
        }

        return match (substr($value, 0, 2)) {
            '20' => 'legal_entity',
            '10' => 'natural_business',
            '15', '17' => 'special_entity',
            default => null,
        };
    }

    /**
     * Validate Peruvian RUC length, official prefix (10, 15, 17, 20), and SUNAT Modulo 11 check digit.
     */
    protected function validateRuc(string $ruc): ?string
    {
        if (! preg_match('/^\d{11}$/', $ruc)) {
            return 'El RUC peruano debe contener exactamente 11 dígitos numéricos sin espacios ni guiones.';
        }

        $prefix = substr($ruc, 0, 2);
        if (! in_array($prefix, self::VALID_RUC_PREFIXES, true)) {
            return 'El RUC peruano debe iniciar con un prefijo oficial SUNAT (20 Persona Jurídica, 10 Persona Natural, 15 o 17 Especial).';
        }

        $sum = 0;
        for ($i = 0; $i < 10; $i++) {
            $sum += ((int) $ruc[$i]) * self::RUC_WEIGHTS[$i];
        }

        $remainder = $sum % 11;
        $computedDigit = 11 - $remainder;

        if ($computedDigit === 11) {
            $computedDigit = 0;
        } elseif ($computedDigit === 10) {
            $computedDigit = 1;
        }

        $providedDigit = (int) $ruc[10];
        if ($computedDigit !== $providedDigit) {
            return 'El RUC ingresado no supera la validación matemática Módulo 11 de SUNAT (dígito verificador incorrecto).';
        }

        return null;
    }
}
