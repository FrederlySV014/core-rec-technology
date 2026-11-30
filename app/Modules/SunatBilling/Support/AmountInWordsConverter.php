<?php

namespace App\Modules\SunatBilling\Support;

class AmountInWordsConverter
{
    /**
     * @var array<int, string>
     */
    private const UNITS = [
        '',
        'UN',
        'DOS',
        'TRES',
        'CUATRO',
        'CINCO',
        'SEIS',
        'SIETE',
        'OCHO',
        'NUEVE',
        'DIEZ',
        'ONCE',
        'DOCE',
        'TRECE',
        'CATORCE',
        'QUINCE',
        'DIECISEIS',
        'DIECISIETE',
        'DIECIOCHO',
        'DIECINUEVE',
        'VEINTE',
        'VEINTIUN',
        'VEINTIDOS',
        'VEINTITRES',
        'VEINTICUATRO',
        'VEINTICINCO',
        'VEINTISEIS',
        'VEINTISIETE',
        'VEINTIOCHO',
        'VEINTINUEVE',
    ];

    /**
     * @var array<int, string>
     */
    private const TENS = [
        '',
        '',
        '',
        'TREINTA',
        'CUARENTA',
        'CINCUENTA',
        'SESENTA',
        'SETENTA',
        'OCHENTA',
        'NOVENTA',
    ];

    /**
     * @var array<int, string>
     */
    private const HUNDREDS = [
        '',
        'CIENTO',
        'DOSCIENTOS',
        'TRESCIENTOS',
        'CUATROCIENTOS',
        'QUINIENTOS',
        'SEISCIENTOS',
        'SETECIENTOS',
        'OCHOCIENTOS',
        'NOVECIENTOS',
    ];

    /**
     * Convert a monetary amount into official SUNAT Catalog 52 legend (code 1000).
     */
    public static function convert(float $amount, string $currencyCode = 'PEN'): string
    {
        $rounded = round(max(0.0, $amount), 2);
        $integerPart = (int) floor($rounded);
        $cents = (int) round(($rounded - $integerPart) * 100);
        if ($cents === 100) {
            $integerPart++;
            $cents = 0;
        }

        $words = $integerPart === 0 ? 'CERO' : self::convertInteger($integerPart);
        $currencyName = self::currencyLabel($currencyCode, $integerPart);

        return sprintf('SON %s CON %02d/100 %s', $words, $cents, $currencyName);
    }

    protected static function currencyLabel(string $code, int $integerPart): string
    {
        return match (strtoupper($code)) {
            'USD' => $integerPart === 1 ? 'DÓLAR AMERICANO' : 'DÓLARES AMERICANOS',
            'EUR' => $integerPart === 1 ? 'EURO' : 'EUROS',
            default => $integerPart === 1 ? 'SOL' : 'SOLES',
        };
    }

    protected static function convertInteger(int $number): string
    {
        if ($number === 0) {
            return '';
        }

        $parts = [];

        if ($number >= 1000000) {
            $millions = intdiv($number, 1000000);
            $parts[] = $millions === 1
                ? 'UN MILLON'
                : self::convertInteger($millions).' MILLONES';
            $number %= 1000000;
        }

        if ($number >= 1000) {
            $thousands = intdiv($number, 1000);
            $parts[] = $thousands === 1
                ? 'MIL'
                : self::convertBelowThousand($thousands).' MIL';
            $number %= 1000;
        }

        if ($number > 0) {
            $parts[] = self::convertBelowThousand($number);
        }

        return trim(implode(' ', $parts));
    }

    protected static function convertBelowThousand(int $number): string
    {
        if ($number === 0) {
            return '';
        }

        if ($number === 100) {
            return 'CIEN';
        }

        $parts = [];
        $hundreds = intdiv($number, 100);
        if ($hundreds > 0) {
            $parts[] = self::HUNDREDS[$hundreds];
            $number %= 100;
        }

        if ($number > 0) {
            if ($number < 30) {
                $parts[] = self::UNITS[$number];
            } else {
                $tens = intdiv($number, 10);
                $unit = $number % 10;
                $parts[] = $unit > 0
                    ? self::TENS[$tens].' Y '.self::UNITS[$unit]
                    : self::TENS[$tens];
            }
        }

        return implode(' ', $parts);
    }
}
