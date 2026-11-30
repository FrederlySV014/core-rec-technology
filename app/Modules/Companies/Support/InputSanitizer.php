<?php

namespace App\Modules\Companies\Support;

class InputSanitizer
{
    /**
     * Strip HTML tags, control characters, and collapse multiple whitespace into single spaces.
     */
    public static function cleanText(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $stripped = strip_tags($value);
        $noControls = preg_replace('/[\x00-\x1F\x7F]/u', ' ', $stripped) ?? $stripped;
        $collapsed = preg_replace('/\s+/u', ' ', $noControls) ?? $noControls;
        $trimmed = trim($collapsed);

        return $trimmed !== '' ? $trimmed : null;
    }

    /**
     * Sanitize multiline text (such as internal notes), preserving line breaks safely.
     */
    public static function cleanMultiline(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $stripped = strip_tags($value);
        $noControls = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $stripped) ?? $stripped;
        $trimmed = trim($noControls);

        return $trimmed !== '' ? $trimmed : null;
    }

    /**
     * Sanitize phone numbers by stripping HTML/control chars and collapsing internal spaces.
     */
    public static function cleanPhone(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $cleaned = self::cleanText($value);
        if ($cleaned === null) {
            return null;
        }

        $normalized = preg_replace('/\s+/', ' ', $cleaned) ?? $cleaned;

        return trim($normalized);
    }

    /**
     * Normalize a validated phone number to canonical international format (e.g. "+51 987 654 321").
     * Leaves malformed strings containing letters/invalid symbols untouched so validators reject them cleanly.
     */
    public static function normalizeInternationalPhone(?string $value, string $defaultCountryCode = 'PE'): ?string
    {
        $cleaned = self::cleanPhone($value);
        if ($cleaned === null) {
            return null;
        }

        if (preg_match('/[A-Za-z]/', $cleaned) === 1 || preg_match('/^\+?[0-9\s\-()]{6,25}$/', $cleaned) !== 1) {
            return $cleaned;
        }

        $allDigits = preg_replace('/\D/', '', $cleaned) ?? '';
        if ($allDigits === '') {
            return null;
        }

        if (str_starts_with($cleaned, '+')) {
            $matched = CountryFiscalRegistry::countryByDialCode($cleaned);
            if ($matched !== null) {
                $dialDigitsLen = strlen(substr($matched['phone_code'], 1));
                $localDigits = substr($allDigits, $dialDigitsLen);

                return $matched['phone_code'].' '.CountryFiscalRegistry::formatPhoneDigits($localDigits, $matched['phone_format_groups']);
            }

            return '+'.CountryFiscalRegistry::formatPhoneDigits($allDigits, [3, 3, 3, 3]);
        }

        $country = CountryFiscalRegistry::countries()[strtoupper(trim($defaultCountryCode))] ?? null;
        if ($country !== null && $country['phone_code'] !== '+') {
            return $country['phone_code'].' '.CountryFiscalRegistry::formatPhoneDigits($allDigits, $country['phone_format_groups']);
        }

        return '+'.CountryFiscalRegistry::formatPhoneDigits($allDigits, [3, 3, 3, 3]);
    }

    /**
     * Keep only ASCII digits from a value (useful for Ubigeo or numeric document identifiers).
     */
    public static function cleanDigits(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim(strip_tags($value));
        if ($trimmed === '') {
            return null;
        }

        return preg_replace('/\s+/', '', $trimmed) ?? $trimmed;
    }

    /**
     * Normalize a tax identifier (trim, uppercase, strip internal whitespace).
     */
    public static function cleanTaxId(?string $value): string
    {
        if ($value === null) {
            return '';
        }

        $cleaned = strtoupper(trim(strip_tags($value)));

        return preg_replace('/\s+/', '', $cleaned) ?? $cleaned;
    }

    /**
     * Normalize email address.
     */
    public static function cleanEmail(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $cleaned = strtolower(trim(strip_tags($value)));

        return $cleaned !== '' ? $cleaned : null;
    }

    /**
     * Normalize website URL.
     */
    public static function cleanUrl(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $cleaned = trim(strip_tags($value));
        if ($cleaned === '') {
            return null;
        }

        return $cleaned;
    }
}
