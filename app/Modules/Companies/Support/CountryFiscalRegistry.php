<?php

namespace App\Modules\Companies\Support;

use App\Modules\Companies\Support\TaxIdValidators\LatamGenericTaxIdValidator;
use App\Modules\Companies\Support\TaxIdValidators\PeruTaxIdValidator;
use App\Modules\Companies\Support\TaxIdValidators\TaxIdValidatorInterface;

class CountryFiscalRegistry
{
    /**
     * Slugs reserved by the application routing and infrastructure.
     *
     * @var list<string>
     */
    public const RESERVED_SLUGS = [
        'admin',
        'api',
        'app',
        'broadcasting',
        'dashboard',
        'invitations',
        'login',
        'logout',
        'password',
        'platform',
        'register',
        'sanctum',
        'settings',
        'storage',
        'two-factor-challenge',
        'up',
    ];

    /**
     * Official legal entity forms.
     *
     * @var list<array{code: string, label: string}>
     */
    public const LEGAL_ENTITY_TYPES = [
        ['code' => 'SAC', 'label' => 'S.A.C. — Sociedad Anónima Cerrada'],
        ['code' => 'SA', 'label' => 'S.A. — Sociedad Anónima'],
        ['code' => 'SRL', 'label' => 'S.R.L. — Sociedad Comercial de Resp. Ltda.'],
        ['code' => 'EIRL', 'label' => 'E.I.R.L. — Empresa Individual de Resp. Ltda.'],
        ['code' => 'SAA', 'label' => 'S.A.A. — Sociedad Anónima Abierta'],
        ['code' => 'PERSONA_NATURAL', 'label' => 'Persona Natural con Negocio'],
        ['code' => 'ASOCIACION', 'label' => 'Asociación / Fundación / Sin Fines de Lucro'],
        ['code' => 'OTRO', 'label' => 'Otra Forma Societaria'],
    ];

    /**
     * Declared SUNAT / fiscal registry statuses (strictly declarative unless verified via official API).
     *
     * @var list<array{code: string, label: string}>
     */
    public const TAX_STATUSES = [
        ['code' => 'UNVERIFIED', 'label' => 'Sin verificar ante entidad tributaria'],
        ['code' => 'ACTIVO', 'label' => 'Activo (Declarado)'],
        ['code' => 'SUSPENSION_TEMPORAL', 'label' => 'Suspensión Temporal (Declarado)'],
        ['code' => 'BAJA_PROVISIONAL', 'label' => 'Baja Provisional (Declarado)'],
        ['code' => 'BAJA_DEFINITIVA', 'label' => 'Baja Definitiva (Declarado)'],
        ['code' => 'BAJA_DE_OFICIO', 'label' => 'Baja de Oficio (Declarado)'],
    ];

    /**
     * Declared SUNAT / fiscal domicile conditions.
     *
     * @var list<array{code: string, label: string}>
     */
    public const TAX_CONDITIONS = [
        ['code' => 'UNVERIFIED', 'label' => 'Sin verificar ante entidad tributaria'],
        ['code' => 'HABIDO', 'label' => 'Habido (Declarado)'],
        ['code' => 'NO_HABIDO', 'label' => 'No Habido (Declarado)'],
        ['code' => 'NO_HALLADO', 'label' => 'No Hallado (Declarado)'],
    ];

    /**
     * Legal representative identity document types.
     *
     * @var list<array{
     *     code: string,
     *     label: string,
     *     min_length: int,
     *     max_length: int,
     *     numeric_only: bool,
     *     placeholder: string,
     *     hint: string
     * }>
     */
    public const REP_DOC_TYPES = [
        [
            'code' => 'DNI',
            'label' => 'DNI (8 dígitos)',
            'min_length' => 8,
            'max_length' => 8,
            'numeric_only' => true,
            'placeholder' => '41234567',
            'hint' => 'Exactamente 8 dígitos numéricos',
        ],
        [
            'code' => 'CE',
            'label' => 'Carné de Extranjería (9–12 dígitos)',
            'min_length' => 9,
            'max_length' => 12,
            'numeric_only' => true,
            'placeholder' => '001234567',
            'hint' => 'Entre 9 y 12 dígitos numéricos',
        ],
        [
            'code' => 'PASAPORTE',
            'label' => 'Pasaporte (6–12 alfanumérico)',
            'min_length' => 6,
            'max_length' => 12,
            'numeric_only' => false,
            'placeholder' => 'AB1234567',
            'hint' => 'Entre 6 y 12 letras/números en mayúscula',
        ],
        [
            'code' => 'CEDULA',
            'label' => 'Cédula / ID Nacional (6–15 dígitos)',
            'min_length' => 6,
            'max_length' => 15,
            'numeric_only' => true,
            'placeholder' => '1012345678',
            'hint' => 'Entre 6 y 15 dígitos numéricos',
        ],
        [
            'code' => 'OTRO',
            'label' => 'Otro Documento (4–20 alfanumérico)',
            'min_length' => 4,
            'max_length' => 20,
            'numeric_only' => false,
            'placeholder' => 'DOC-12345',
            'hint' => 'Entre 4 y 20 caracteres alfanuméricos o guión',
        ],
    ];

    /**
     * Centralized multi-country fiscal & international phone catalog (Perú first, extensible for LATAM & global).
     *
     * @return array<string, array{
     *     code: string,
     *     name: string,
     *     phone_code: string,
     *     phone_min_digits: int,
     *     phone_max_digits: int,
     *     phone_placeholder: string,
     *     phone_format_groups: list<int>,
     *     supports_sunat_fields: bool,
     *     tax_id_types: list<array{code: string, label: string, placeholder: string, min_length: int, max_length: int, numeric_only: bool}>,
     *     tax_regimes: list<array{code: string, label: string}>,
     *     territorial_labels: array{state_region: string, city_province: string, district: string, ubigeo: string|null, postal_code: string}
     * }>
     */
    public static function countries(): array
    {
        return [
            'PE' => [
                'code' => 'PE',
                'name' => 'Perú',
                'phone_code' => '+51',
                'phone_min_digits' => 6,
                'phone_max_digits' => 9,
                'phone_placeholder' => '999 999 999',
                'phone_format_groups' => [3, 3, 3],
                'supports_sunat_fields' => true,
                'tax_id_types' => [
                    ['code' => 'RUC', 'label' => 'RUC (Registro Único de Contribuyentes — 11 dígitos)', 'placeholder' => '20601234565', 'min_length' => 11, 'max_length' => 11, 'numeric_only' => true],
                    ['code' => 'DNI', 'label' => 'DNI (Documento Nacional de Identidad — 8 dígitos)', 'placeholder' => '12345678', 'min_length' => 8, 'max_length' => 8, 'numeric_only' => true],
                ],
                'tax_regimes' => [
                    ['code' => 'RG', 'label' => 'Régimen General (RG)'],
                    ['code' => 'RMT', 'label' => 'Régimen MYPE Tributario (RMT)'],
                    ['code' => 'RER', 'label' => 'Régimen Especial de Renta (RER)'],
                    ['code' => 'NRUS', 'label' => 'Nuevo Régimen Único Simplificado (NRUS)'],
                ],
                'territorial_labels' => [
                    'state_region' => 'Departamento',
                    'city_province' => 'Provincia',
                    'district' => 'Distrito',
                    'ubigeo' => 'Ubigeo INEI (6 dígitos)',
                    'postal_code' => 'Código Postal',
                ],
            ],
            'CO' => [
                'code' => 'CO',
                'name' => 'Colombia',
                'phone_code' => '+57',
                'phone_min_digits' => 7,
                'phone_max_digits' => 10,
                'phone_placeholder' => '300 123 4567',
                'phone_format_groups' => [3, 3, 4],
                'supports_sunat_fields' => false,
                'tax_id_types' => [
                    ['code' => 'NIT', 'label' => 'NIT (Número de Identificación Tributaria)', 'placeholder' => '9001234567', 'min_length' => 9, 'max_length' => 10, 'numeric_only' => true],
                    ['code' => 'CC', 'label' => 'Cédula de Ciudadanía', 'placeholder' => '1012345678', 'min_length' => 6, 'max_length' => 10, 'numeric_only' => true],
                ],
                'tax_regimes' => [
                    ['code' => 'ORDINARIO', 'label' => 'Régimen Ordinario (DIAN)'],
                    ['code' => 'SIMPLE', 'label' => 'Régimen Simple de Tributación (RST)'],
                    ['code' => 'GRAN_CONT', 'label' => 'Gran Contribuyente'],
                ],
                'territorial_labels' => [
                    'state_region' => 'Departamento',
                    'city_province' => 'Municipio / Ciudad',
                    'district' => 'Localidad / Comuna',
                    'ubigeo' => 'Código DANE (Opcional)',
                    'postal_code' => 'Código Postal',
                ],
            ],
            'CL' => [
                'code' => 'CL',
                'name' => 'Chile',
                'phone_code' => '+56',
                'phone_min_digits' => 8,
                'phone_max_digits' => 9,
                'phone_placeholder' => '9 1234 5678',
                'phone_format_groups' => [1, 4, 4],
                'supports_sunat_fields' => false,
                'tax_id_types' => [
                    ['code' => 'RUT', 'label' => 'RUT (Rol Único Tributario)', 'placeholder' => '76123456K', 'min_length' => 8, 'max_length' => 12, 'numeric_only' => false],
                ],
                'tax_regimes' => [
                    ['code' => 'PRO_PYME', 'label' => 'Régimen Pro Pyme General (14 D3)'],
                    ['code' => 'GENERAL', 'label' => 'Régimen General Semi-Integrado (14 A)'],
                    ['code' => 'TRANSPARENTE', 'label' => 'Pro Pyme Transparente (14 D8)'],
                ],
                'territorial_labels' => [
                    'state_region' => 'Región',
                    'city_province' => 'Provincia',
                    'district' => 'Comuna',
                    'ubigeo' => null,
                    'postal_code' => 'Código Postal',
                ],
            ],
            'MX' => [
                'code' => 'MX',
                'name' => 'México',
                'phone_code' => '+52',
                'phone_min_digits' => 10,
                'phone_max_digits' => 10,
                'phone_placeholder' => '55 1234 5678',
                'phone_format_groups' => [2, 4, 4],
                'supports_sunat_fields' => false,
                'tax_id_types' => [
                    ['code' => 'RFC', 'label' => 'RFC (Registro Federal de Contribuyentes)', 'placeholder' => 'XAXX010101000', 'min_length' => 12, 'max_length' => 13, 'numeric_only' => false],
                ],
                'tax_regimes' => [
                    ['code' => 'GENERAL_PM', 'label' => 'General de Ley Personas Morales (601)'],
                    ['code' => 'RESICO', 'label' => 'Régimen Simplificado de Confianza (626)'],
                    ['code' => 'PF_ACT_EMP', 'label' => 'Personas Físicas con Actividad Empresarial (612)'],
                ],
                'territorial_labels' => [
                    'state_region' => 'Estado',
                    'city_province' => 'Municipio / Alcaldía',
                    'district' => 'Colonia',
                    'ubigeo' => null,
                    'postal_code' => 'Código Postal (CP)',
                ],
            ],
            'EC' => [
                'code' => 'EC',
                'name' => 'Ecuador',
                'phone_code' => '+593',
                'phone_min_digits' => 8,
                'phone_max_digits' => 9,
                'phone_placeholder' => '99 123 4567',
                'phone_format_groups' => [2, 3, 4],
                'supports_sunat_fields' => false,
                'tax_id_types' => [
                    ['code' => 'RUC', 'label' => 'RUC (13 dígitos)', 'placeholder' => '1790012345001', 'min_length' => 13, 'max_length' => 13, 'numeric_only' => true],
                    ['code' => 'CEDULA', 'label' => 'Cédula (10 dígitos)', 'placeholder' => '1712345678', 'min_length' => 10, 'max_length' => 10, 'numeric_only' => true],
                ],
                'tax_regimes' => [
                    ['code' => 'GENERAL', 'label' => 'Régimen General (SRI)'],
                    ['code' => 'RIMPE_EMP', 'label' => 'RIMPE Emprendedor'],
                    ['code' => 'RIMPE_POP', 'label' => 'RIMPE Negocio Popular'],
                ],
                'territorial_labels' => [
                    'state_region' => 'Provincia',
                    'city_province' => 'Cantón',
                    'district' => 'Parroquia',
                    'ubigeo' => null,
                    'postal_code' => 'Código Postal',
                ],
            ],
            'AR' => [
                'code' => 'AR',
                'name' => 'Argentina',
                'phone_code' => '+54',
                'phone_min_digits' => 10,
                'phone_max_digits' => 11,
                'phone_placeholder' => '11 1234 5678',
                'phone_format_groups' => [2, 4, 4],
                'supports_sunat_fields' => false,
                'tax_id_types' => [
                    ['code' => 'CUIT', 'label' => 'CUIT (11 dígitos)', 'placeholder' => '30712345671', 'min_length' => 11, 'max_length' => 11, 'numeric_only' => true],
                ],
                'tax_regimes' => [
                    ['code' => 'RESP_INSCRIPTO', 'label' => 'Responsable Inscripto'],
                    ['code' => 'MONOTRIBUTO', 'label' => 'Monotributo'],
                    ['code' => 'EXENTO', 'label' => 'IVA Exento'],
                ],
                'territorial_labels' => [
                    'state_region' => 'Provincia',
                    'city_province' => 'Partido / Departamento',
                    'district' => 'Localidad / Barrio',
                    'ubigeo' => null,
                    'postal_code' => 'Código Postal (CPA)',
                ],
            ],
            'BO' => [
                'code' => 'BO',
                'name' => 'Bolivia',
                'phone_code' => '+591',
                'phone_min_digits' => 7,
                'phone_max_digits' => 8,
                'phone_placeholder' => '7123 4567',
                'phone_format_groups' => [4, 4],
                'supports_sunat_fields' => false,
                'tax_id_types' => [
                    ['code' => 'NIT', 'label' => 'NIT (Número de Identificación Tributaria)', 'placeholder' => '1020304050', 'min_length' => 7, 'max_length' => 13, 'numeric_only' => true],
                ],
                'tax_regimes' => [
                    ['code' => 'GENERAL', 'label' => 'Régimen General (SIN)'],
                    ['code' => 'SIMPLIFICADO', 'label' => 'Régimen Tributario Simplificado'],
                ],
                'territorial_labels' => [
                    'state_region' => 'Departamento',
                    'city_province' => 'Provincia / Municipio',
                    'district' => 'Zona / Distrito',
                    'ubigeo' => null,
                    'postal_code' => 'Código Postal',
                ],
            ],
            'ES' => [
                'code' => 'ES',
                'name' => 'España',
                'phone_code' => '+34',
                'phone_min_digits' => 9,
                'phone_max_digits' => 9,
                'phone_placeholder' => '612 345 678',
                'phone_format_groups' => [3, 3, 3],
                'supports_sunat_fields' => false,
                'tax_id_types' => [
                    ['code' => 'NIF', 'label' => 'NIF / CIF', 'placeholder' => 'B12345678', 'min_length' => 9, 'max_length' => 9, 'numeric_only' => false],
                ],
                'tax_regimes' => [
                    ['code' => 'GENERAL', 'label' => 'Régimen General (AEAT)'],
                    ['code' => 'SIMPLIFICADO', 'label' => 'Régimen Simplificado'],
                ],
                'territorial_labels' => [
                    'state_region' => 'Comunidad Autónoma',
                    'city_province' => 'Provincia',
                    'district' => 'Municipio',
                    'ubigeo' => null,
                    'postal_code' => 'Código Postal',
                ],
            ],
            'US' => [
                'code' => 'US',
                'name' => 'Estados Unidos',
                'phone_code' => '+1',
                'phone_min_digits' => 10,
                'phone_max_digits' => 10,
                'phone_placeholder' => '202 555 0143',
                'phone_format_groups' => [3, 3, 4],
                'supports_sunat_fields' => false,
                'tax_id_types' => [
                    ['code' => 'EIN', 'label' => 'EIN (Employer Identification Number)', 'placeholder' => '123456789', 'min_length' => 9, 'max_length' => 10, 'numeric_only' => true],
                ],
                'tax_regimes' => [
                    ['code' => 'LLC', 'label' => 'LLC / Pass-through'],
                    ['code' => 'CORP', 'label' => 'C-Corp / S-Corp'],
                ],
                'territorial_labels' => [
                    'state_region' => 'State',
                    'city_province' => 'County / City',
                    'district' => 'Suite / Neighborhood',
                    'ubigeo' => null,
                    'postal_code' => 'ZIP Code',
                ],
            ],
            'OT' => [
                'code' => 'OT',
                'name' => 'Otro País (Internacional)',
                'phone_code' => '+',
                'phone_min_digits' => 7,
                'phone_max_digits' => 15,
                'phone_placeholder' => '123 456 7890',
                'phone_format_groups' => [3, 3, 3, 3],
                'supports_sunat_fields' => false,
                'tax_id_types' => [
                    ['code' => 'TAX_ID', 'label' => 'TAX ID / Registro Fiscal Genérico', 'placeholder' => 'TAX-123456', 'min_length' => 5, 'max_length' => 20, 'numeric_only' => false],
                    ['code' => 'VAT', 'label' => 'VAT Number', 'placeholder' => 'VAT123456', 'min_length' => 5, 'max_length' => 20, 'numeric_only' => false],
                ],
                'tax_regimes' => [
                    ['code' => 'GENERAL', 'label' => 'Régimen General'],
                ],
                'territorial_labels' => [
                    'state_region' => 'Estado / Región',
                    'city_province' => 'Ciudad / Provincia',
                    'district' => 'Distrito / Localidad',
                    'ubigeo' => null,
                    'postal_code' => 'Código Postal',
                ],
            ],
        ];
    }

    /**
     * Find the legal representative identity document specification by code.
     *
     * @return array{
     *     code: string,
     *     label: string,
     *     min_length: int,
     *     max_length: int,
     *     numeric_only: bool,
     *     placeholder: string,
     *     hint: string
     * }|null
     */
    public static function repDocTypeSpec(string $code): ?array
    {
        $normalized = strtoupper(trim($code));
        foreach (self::REP_DOC_TYPES as $spec) {
            if ($spec['code'] === $normalized) {
                return $spec;
            }
        }

        return null;
    }

    /**
     * @return list<string>
     */
    public static function countryCodes(): array
    {
        return array_keys(self::countries());
    }

    /**
     * @return list<string>
     */
    public static function taxIdTypesForCountry(string $countryCode): array
    {
        $country = self::countries()[strtoupper(trim($countryCode))] ?? null;
        if ($country === null) {
            return [];
        }

        return array_map(
            static fn (array $item): string => $item['code'],
            $country['tax_id_types']
        );
    }

    /**
     * @return list<string>
     */
    public static function taxRegimeCodesForCountry(string $countryCode): array
    {
        $country = self::countries()[strtoupper(trim($countryCode))] ?? null;
        if ($country === null) {
            return [];
        }

        return array_map(
            static fn (array $item): string => $item['code'],
            $country['tax_regimes']
        );
    }

    /**
     * Resolve country metadata by matching the longest international dial code prefix (e.g. +593 before +51).
     *
     * @return array{
     *     code: string,
     *     name: string,
     *     phone_code: string,
     *     phone_min_digits: int,
     *     phone_max_digits: int,
     *     phone_placeholder: string,
     *     phone_format_groups: list<int>,
     *     supports_sunat_fields: bool,
     *     tax_id_types: list<array{code: string, label: string, placeholder: string, max_length: int, numeric_only: bool}>,
     *     tax_regimes: list<array{code: string, label: string}>,
     *     territorial_labels: array{state_region: string, city_province: string, district: string, ubigeo: string|null, postal_code: string}
     * }|null
     */
    public static function countryByDialCode(string $phone): ?array
    {
        $trimmed = trim($phone);
        if (! str_starts_with($trimmed, '+')) {
            return null;
        }

        $digits = preg_replace('/\D/', '', $trimmed) ?? '';
        if ($digits === '') {
            return null;
        }

        $candidates = array_values(array_filter(
            self::countries(),
            static fn (array $c): bool => $c['phone_code'] !== '+'
        ));

        usort(
            $candidates,
            static fn (array $a, array $b): int => strlen($b['phone_code']) <=> strlen($a['phone_code'])
        );

        foreach ($candidates as $country) {
            $dialDigits = substr($country['phone_code'], 1);
            if ($dialDigits !== '' && str_starts_with($digits, $dialDigits) && strlen($digits) > strlen($dialDigits)) {
                return $country;
            }
        }

        return null;
    }

    /**
     * Format a local digit string into space-separated chunks using the country's phone_format_groups.
     *
     * @param  list<int>  $groups
     */
    public static function formatPhoneDigits(string $digits, array $groups): string
    {
        $clean = preg_replace('/\D/', '', $digits) ?? '';
        if ($clean === '') {
            return '';
        }

        $parts = [];
        $offset = 0;
        $totalLen = strlen($clean);

        foreach ($groups as $size) {
            if ($offset >= $totalLen) {
                break;
            }
            $parts[] = substr($clean, $offset, $size);
            $offset += $size;
        }

        if ($offset < $totalLen) {
            $parts[] = substr($clean, $offset);
        }

        return implode(' ', $parts);
    }

    public static function validatorFor(string $countryCode): TaxIdValidatorInterface
    {
        $normalized = strtoupper(trim($countryCode));

        return match ($normalized) {
            'PE' => new PeruTaxIdValidator,
            default => new LatamGenericTaxIdValidator($normalized),
        };
    }

    /**
     * Resolve currency formatting metadata for a country code.
     *
     * @return array{code: string, symbol: string, locale: string}
     */
    public static function currencyForCountry(string $countryCode): array
    {
        return match (strtoupper(trim($countryCode))) {
            'CO' => ['code' => 'COP', 'symbol' => '$', 'locale' => 'es-CO'],
            'CL' => ['code' => 'CLP', 'symbol' => '$', 'locale' => 'es-CL'],
            'MX' => ['code' => 'MXN', 'symbol' => '$', 'locale' => 'es-MX'],
            'EC' => ['code' => 'USD', 'symbol' => '$', 'locale' => 'es-EC'],
            'AR' => ['code' => 'ARS', 'symbol' => '$', 'locale' => 'es-AR'],
            'BO' => ['code' => 'BOB', 'symbol' => 'Bs', 'locale' => 'es-BO'],
            'PY' => ['code' => 'PYG', 'symbol' => '₲', 'locale' => 'es-PY'],
            'UY' => ['code' => 'UYU', 'symbol' => '$U', 'locale' => 'es-UY'],
            'US' => ['code' => 'USD', 'symbol' => '$', 'locale' => 'en-US'],
            default => ['code' => 'PEN', 'symbol' => 'S/', 'locale' => 'es-PE'],
        };
    }

    /**
     * Export the single-source-of-truth catalog for the Inertia/React frontend.
     *
     * @param  array<string, string>  $moduleNames
     * @return array<string, mixed>
     */
    public static function toFrontendCatalog(array $moduleNames = []): array
    {
        return [
            'countries' => array_values(self::countries()),
            'legal_entity_types' => self::LEGAL_ENTITY_TYPES,
            'tax_statuses' => self::TAX_STATUSES,
            'tax_conditions' => self::TAX_CONDITIONS,
            'rep_doc_types' => self::REP_DOC_TYPES,
            'reserved_slugs' => self::RESERVED_SLUGS,
            'module_names' => $moduleNames,
        ];
    }
}
