import { useState } from 'react';
import {
    buildNormalizedPhone,
    type FiscalCountry,
    formatPhoneDigits,
    parseInternationalPhone,
} from '@/lib/fiscal-validation';
import { cn } from '@/lib/utils';

interface Props {
    id: string;
    value: string;
    countries: FiscalCountry[];
    defaultCountryCode: string;
    invalid?: boolean;
    disabled?: boolean;
    onChange: (formattedInternationalValue: string) => void;
}

export function InternationalPhoneInput({
    id,
    value,
    countries,
    defaultCountryCode,
    invalid = false,
    disabled = false,
    onChange,
}: Props) {
    const [manualCountryOverride, setManualCountryOverride] = useState<
        string | null
    >(null);

    const parsed = parseInternationalPhone(
        value,
        countries,
        manualCountryOverride ?? defaultCountryCode,
    );

    const activeCountryCode =
        value.trim() === ''
            ? (manualCountryOverride ?? defaultCountryCode)
            : parsed.countryCode;

    const activeCountry =
        countries.find((c) => c.code === activeCountryCode) ?? countries[0];

    const formattedLocal = formatPhoneDigits(
        parsed.localDigits,
        activeCountry.phone_format_groups,
    );

    const handleCountrySelect = (nextCode: string) => {
        setManualCountryOverride(nextCode);
        const nextCountry =
            countries.find((c) => c.code === nextCode) ?? countries[0];
        if (parsed.localDigits !== '') {
            onChange(buildNormalizedPhone(nextCountry, parsed.localDigits));
        }
    };

    const handleDigitsChange = (rawInput: string) => {
        const digitsOnly = rawInput
            .replace(/\D/g, '')
            .slice(0, activeCountry.phone_max_digits);

        if (digitsOnly === '') {
            onChange('');
            return;
        }

        onChange(buildNormalizedPhone(activeCountry, digitsOnly));
    };

    return (
        <div
            data-invalid={invalid ? 'true' : undefined}
            className={cn(
                'flex h-9 w-full min-w-0 items-center overflow-hidden rounded-md border border-input bg-transparent shadow-xs transition-[color,box-shadow]',
                'focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50',
                invalid &&
                    'border-destructive ring-[3px] ring-destructive/20 dark:ring-destructive/40',
                disabled && 'pointer-events-none opacity-50',
            )}
        >
            <select
                aria-label="Código telefónico de país"
                disabled={disabled}
                value={activeCountry.code}
                onChange={(e) => handleCountrySelect(e.target.value)}
                className="h-full shrink-0 border-r border-input bg-muted/40 px-2 text-xs font-medium text-foreground outline-none"
            >
                {countries.map((c) => (
                    <option key={c.code} value={c.code}>
                        {c.code} {c.phone_code}
                    </option>
                ))}
            </select>

            <input
                id={id}
                type="tel"
                inputMode="numeric"
                disabled={disabled}
                aria-invalid={invalid}
                value={formattedLocal}
                onChange={(e) => handleDigitsChange(e.target.value)}
                placeholder={activeCountry.phone_placeholder}
                className="h-full w-full min-w-0 bg-transparent px-3 py-1 text-base outline-none placeholder:text-muted-foreground md:text-sm"
            />
        </div>
    );
}
