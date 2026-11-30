export interface TaxIdTypeSpec {
    code: string;
    label: string;
    placeholder: string;
    min_length: number;
    max_length: number;
    numeric_only: boolean;
}

export interface CodeLabelItem {
    code: string;
    label: string;
}

export interface RepDocTypeSpec {
    code: string;
    label: string;
    min_length: number;
    max_length: number;
    numeric_only: boolean;
    placeholder: string;
    hint: string;
}

export interface TerritorialLabels {
    state_region: string;
    city_province: string;
    district: string;
    ubigeo: string | null;
    postal_code: string;
}

export interface FiscalCountry {
    code: string;
    name: string;
    phone_code: string;
    phone_min_digits: number;
    phone_max_digits: number;
    phone_placeholder: string;
    phone_format_groups: number[];
    supports_sunat_fields: boolean;
    tax_id_types: TaxIdTypeSpec[];
    tax_regimes: CodeLabelItem[];
    territorial_labels: TerritorialLabels;
}

export interface FiscalCatalog {
    countries: FiscalCountry[];
    legal_entity_types: CodeLabelItem[];
    tax_statuses: CodeLabelItem[];
    tax_conditions: CodeLabelItem[];
    rep_doc_types: RepDocTypeSpec[];
    reserved_slugs: string[];
    module_names: Record<string, string>;
}

export function slugify(value: string): string {
    return value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

export function sanitizeGeneralTextInput(value: string): string {
    return Array.from(value.replace(/[<>]/g, ''))
        .filter((ch) => {
            const code = ch.charCodeAt(0);
            return code >= 32 && code !== 127;
        })
        .join('');
}

export function sanitizeMultilineInput(value: string): string {
    return Array.from(value.replace(/[<>]/g, ''))
        .filter((ch) => {
            const code = ch.charCodeAt(0);
            return code === 10 || (code >= 32 && code !== 127);
        })
        .join('');
}

export function sanitizePersonNameInput(value: string): string {
    return value.replace(/[^\p{L}\s.'-]/gu, '');
}

export function sanitizeRoleTitleInput(value: string): string {
    return value.replace(/[^\p{L}\s.,/\-()]/gu, '');
}

export function sanitizeTerritorialInput(value: string): string {
    return value.replace(/[^\p{L}\p{N}\s.'-]/gu, '');
}

export function sanitizePostalCodeInput(
    value: string,
    countryCode: string,
): string {
    if (countryCode === 'PE') {
        return value.replace(/\D/g, '').slice(0, 5);
    }

    return value
        .toUpperCase()
        .replace(/[^A-Z0-9\-\s]/g, '')
        .slice(0, 12);
}

export function sanitizePhoneInput(value: string): string {
    return value.replace(/[^0-9+\-()\s]/g, '');
}

export function sanitizeDigitsInput(value: string, maxLength?: number): string {
    const digits = value.replace(/\D/g, '');
    return maxLength !== undefined ? digits.slice(0, maxLength) : digits;
}

export function sanitizeTaxIdInput(
    value: string,
    numericOnly: boolean,
): string {
    if (numericOnly) {
        return value.replace(/\D/g, '');
    }

    return value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export function sanitizeRepDocNumberInput(
    value: string,
    spec: RepDocTypeSpec | null,
): string {
    if (!spec) {
        return '';
    }

    if (spec.numeric_only) {
        return value.replace(/\D/g, '').slice(0, spec.max_length);
    }

    const pattern = spec.code === 'OTRO' ? /[^A-Z0-9-]/g : /[^A-Z0-9]/g;

    return value.toUpperCase().replace(pattern, '').slice(0, spec.max_length);
}

export function formatPhoneDigits(digits: string, groups: number[]): string {
    const clean = digits.replace(/\D/g, '');
    if (clean === '') {
        return '';
    }

    const parts: string[] = [];
    let offset = 0;

    for (const size of groups) {
        if (offset >= clean.length) {
            break;
        }
        parts.push(clean.slice(offset, offset + size));
        offset += size;
    }

    if (offset < clean.length) {
        parts.push(clean.slice(offset));
    }

    return parts.join(' ');
}

export function parseInternationalPhone(
    value: string,
    countries: FiscalCountry[],
    fallbackCountryCode: string,
): { countryCode: string; localDigits: string } {
    const trimmed = value.trim();
    if (trimmed === '') {
        return { countryCode: fallbackCountryCode, localDigits: '' };
    }

    const allDigits = trimmed.replace(/\D/g, '');
    if (trimmed.startsWith('+')) {
        const sorted = [...countries]
            .filter((c) => c.phone_code !== '+')
            .sort((a, b) => b.phone_code.length - a.phone_code.length);

        for (const country of sorted) {
            const dialDigits = country.phone_code.slice(1);
            if (dialDigits !== '' && allDigits.startsWith(dialDigits)) {
                return {
                    countryCode: country.code,
                    localDigits: allDigits.slice(dialDigits.length),
                };
            }
        }

        return { countryCode: 'OT', localDigits: allDigits };
    }

    return { countryCode: fallbackCountryCode, localDigits: allDigits };
}

export function buildNormalizedPhone(
    country: FiscalCountry,
    localDigits: string,
): string {
    const clean = localDigits.replace(/\D/g, '');
    if (clean === '') {
        return '';
    }

    const formatted = formatPhoneDigits(clean, country.phone_format_groups);
    if (country.phone_code === '+') {
        return `+${formatted}`;
    }

    return `${country.phone_code} ${formatted}`;
}

export function validatePhoneClient(
    value: string,
    countries: FiscalCountry[],
    fallbackCountryCode: string,
): string | null {
    const trimmed = value.trim();
    if (trimmed === '') {
        return null;
    }

    if (/[A-Za-z]/.test(trimmed)) {
        return 'El teléfono no debe contener letras.';
    }

    const parsed = parseInternationalPhone(
        trimmed,
        countries,
        fallbackCountryCode,
    );
    const country =
        countries.find((c) => c.code === parsed.countryCode) ?? countries[0];
    const len = parsed.localDigits.length;

    if (len < country.phone_min_digits || len > country.phone_max_digits) {
        return `Para ${country.name} (${country.phone_code}), ingrese entre ${country.phone_min_digits} y ${country.phone_max_digits} dígitos.`;
    }

    if (
        country.code === 'PE' &&
        len === 9 &&
        !parsed.localDigits.startsWith('9')
    ) {
        return 'Un número celular peruano de 9 dígitos debe iniciar con 9 (ej. +51 999 999 999).';
    }

    return null;
}

export function validateSlugClient(
    slug: string,
    reservedSlugs: string[],
): string | null {
    const trimmed = slug.trim();
    if (trimmed === '') {
        return 'El identificador de ruta (slug) es obligatorio.';
    }
    if (trimmed.length < 2) {
        return 'El identificador (slug) debe tener al menos 2 caracteres.';
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trimmed)) {
        return 'El slug solo puede contener letras minúsculas, números y guiones.';
    }
    if (reservedSlugs.includes(trimmed)) {
        return 'El identificador (slug) utiliza una palabra reservada del sistema.';
    }
    return null;
}

export function validateEmailClient(email: string): string | null {
    const trimmed = email.trim();
    if (trimmed === '') {
        return 'El correo electrónico es obligatorio.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        return 'Ingrese un correo electrónico válido.';
    }
    return null;
}

export interface RucHintResult {
    valid: boolean;
    taxpayerType: 'legal_entity' | 'natural_business' | 'special_entity' | null;
    badgeLabel: string | null;
    message: string;
}

export function evaluatePeruvianRucHint(ruc: string): RucHintResult | null {
    const clean = ruc.trim();
    if (clean === '') {
        return null;
    }

    if (!/^\d{11}$/.test(clean)) {
        return {
            valid: false,
            taxpayerType: null,
            badgeLabel: null,
            message: `Debe tener 11 dígitos numéricos (${clean.length}/11).`,
        };
    }

    const prefix = clean.slice(0, 2);
    const prefixInfo: Record<
        string,
        {
            type: 'legal_entity' | 'natural_business' | 'special_entity';
            label: string;
        }
    > = {
        '20': { type: 'legal_entity', label: 'RUC 20 — Persona Jurídica' },
        '10': {
            type: 'natural_business',
            label: 'RUC 10 — Persona Natural con Negocio',
        },
        '15': { type: 'special_entity', label: 'RUC 15 — Entidad Especial' },
        '17': { type: 'special_entity', label: 'RUC 17 — Entidad Especial' },
    };

    const meta = prefixInfo[prefix];
    if (!meta) {
        return {
            valid: false,
            taxpayerType: null,
            badgeLabel: null,
            message:
                'Prefijo inválido: en Perú el RUC inicia con 20, 10, 15 o 17.',
        };
    }

    const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < 10; i++) {
        sum += Number(clean[i]) * weights[i];
    }

    let expected = 11 - (sum % 11);
    if (expected === 11) {
        expected = 0;
    } else if (expected === 10) {
        expected = 1;
    }

    if (expected !== Number(clean[10])) {
        return {
            valid: false,
            taxpayerType: meta.type,
            badgeLabel: meta.label,
            message:
                'Dígito verificador inválido (no supera Módulo 11 de SUNAT).',
        };
    }

    return {
        valid: true,
        taxpayerType: meta.type,
        badgeLabel: meta.label,
        message:
            'Formato y dígito verificador Módulo 11 válidos (no verifica estado activo ante SUNAT).',
    };
}

export function validateTaxIdClient(
    countryCode: string,
    taxIdType: string,
    taxId: string,
    catalog: FiscalCatalog,
): string | null {
    const trimmed = taxId.trim().toUpperCase();
    if (trimmed === '') {
        return 'El número fiscal es obligatorio.';
    }

    const country = catalog.countries.find((c) => c.code === countryCode);
    const spec = country?.tax_id_types.find((t) => t.code === taxIdType);

    if (countryCode === 'PE' && taxIdType === 'RUC') {
        const hint = evaluatePeruvianRucHint(trimmed);
        return hint && !hint.valid ? hint.message : null;
    }
    if (countryCode === 'PE' && taxIdType === 'DNI') {
        return /^\d{8}$/.test(trimmed)
            ? null
            : 'El DNI peruano debe contener exactamente 8 dígitos numéricos.';
    }
    if (countryCode === 'CL' && taxIdType === 'RUT') {
        const clean = trimmed.replace(/[.-]/g, '');
        if (!/^\d{7,8}[0-9K]$/.test(clean)) {
            return 'El RUT chileno debe tener 7 u 8 dígitos seguidos de dígito verificador (0-9 o K).';
        }
        const body = clean.slice(0, -1);
        const dv = clean.slice(-1);
        let sum = 0;
        let mult = 2;
        for (let i = body.length - 1; i >= 0; i--) {
            sum += Number(body[i]) * mult;
            mult = mult === 7 ? 2 : mult + 1;
        }
        const rem = 11 - (sum % 11);
        const expected = rem === 11 ? '0' : rem === 10 ? 'K' : String(rem);
        return dv === expected
            ? null
            : 'El RUT chileno no supera la validación Módulo 11.';
    }
    if (countryCode === 'AR' && taxIdType === 'CUIT') {
        if (!/^\d{11}$/.test(trimmed)) {
            return 'El CUIT argentino debe contener exactamente 11 dígitos numéricos.';
        }
        const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
        let sum = 0;
        for (let i = 0; i < 10; i++) {
            sum += Number(trimmed[i]) * weights[i];
        }
        const mod = 11 - (sum % 11);
        const expected = mod === 11 ? 0 : mod === 10 ? 9 : mod;
        return Number(trimmed[10]) === expected
            ? null
            : 'El CUIT argentino no supera la validación Módulo 11.';
    }
    if (countryCode === 'EC' && taxIdType === 'RUC') {
        return /^\d{10}(?:00[1-9]|[0-9]{2}[1-9])$/.test(trimmed)
            ? null
            : 'El RUC ecuatoriano debe tener 13 dígitos numéricos terminados en establecimiento (ej. 001).';
    }
    if (countryCode === 'MX' && taxIdType === 'RFC') {
        return /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/u.test(trimmed)
            ? null
            : 'El RFC mexicano debe tener 12 caracteres (Moral) o 13 caracteres (Física).';
    }

    if (spec) {
        if (spec.numeric_only && !/^\d+$/.test(trimmed)) {
            return `El ${spec.code} solo admite dígitos numéricos.`;
        }
        if (
            trimmed.length < spec.min_length ||
            trimmed.length > spec.max_length
        ) {
            return spec.min_length === spec.max_length
                ? `El ${spec.code} debe tener exactamente ${spec.max_length} caracteres.`
                : `El ${spec.code} debe tener entre ${spec.min_length} y ${spec.max_length} caracteres.`;
        }
    }

    return null;
}

export function validateRepDocNumberClient(
    docType: string,
    docNumber: string,
    catalog: FiscalCatalog,
): string | null {
    const typeTrimmed = docType.trim().toUpperCase();
    const numTrimmed = docNumber.trim().toUpperCase();

    if (typeTrimmed === '' && numTrimmed === '') {
        return null;
    }

    if (typeTrimmed !== '' && numTrimmed === '') {
        return 'Ingrese el número de documento del representante legal o limpie el tipo de documento.';
    }

    const spec = catalog.rep_doc_types.find((d) => d.code === typeTrimmed);
    if (!spec) {
        return null;
    }

    if (spec.numeric_only && !/^\d+$/.test(numTrimmed)) {
        return `El documento ${spec.code} solo admite dígitos numéricos (sin letras ni espacios).`;
    }

    if (
        numTrimmed.length < spec.min_length ||
        numTrimmed.length > spec.max_length
    ) {
        return `Para ${spec.code}: ${spec.hint.toLowerCase()}.`;
    }

    if (spec.code === 'PASAPORTE' && !/^[A-Z0-9]{6,12}$/.test(numTrimmed)) {
        return 'El Pasaporte solo admite entre 6 y 12 caracteres alfanuméricos.';
    }

    if (spec.code === 'OTRO' && !/^[A-Z0-9-]{4,20}$/.test(numTrimmed)) {
        return 'El documento debe tener entre 4 y 20 caracteres alfanuméricos o guiones.';
    }

    return null;
}

export interface CompanyValidationInput {
    country_code: string;
    tax_id_type: string;
    tax_id: string;
    legal_name: string;
    trade_name?: string;
    slug?: string;
    contact_email: string;
    contact_phone: string;
    owner_email: string;
    owner_name: string;
    fiscal_address?: string;
    ubigeo: string;
    state_region?: string;
    city_province?: string;
    district?: string;
    postal_code?: string;
    legal_rep_doc_type: string;
    legal_rep_doc_number: string;
    legal_rep_name?: string;
    legal_rep_position?: string;
    economic_activity?: string;
    website_url: string;
}

export interface LocationValidationInput {
    name: string;
    code: string;
    is_primary: boolean;
    address: string;
    reference: string;
    ubigeo: string;
    state_region: string;
    city_province: string;
    district: string;
    postal_code: string;
    phone: string;
    latitude: string;
    longitude: string;
}

const PERSON_NAME_REGEX = /^(?=.*\p{L})[\p{L}\s.'-]{2,200}$/u;
const ROLE_TITLE_REGEX = /^(?=.*\p{L})[\p{L}\s.,/\-()]{2,100}$/u;
const TERRITORIAL_REGEX = /^(?=.*\p{L})[\p{L}\p{N}\s.'-]{2,100}$/u;
const HAS_ALNUM_REGEX = /(?=.*[\p{L}\p{N}])/u;

export function validateCompanyFormClient(
    data: CompanyValidationInput,
    catalog: FiscalCatalog,
    options: { requireSlug: boolean; validateFiscalIdentity: boolean },
): Record<string, string> {
    const errors: Record<string, string> = {};

    if (!data.country_code.trim()) {
        errors.country_code = 'El país fiscal es obligatorio.';
    }

    if (options.validateFiscalIdentity) {
        if (!data.tax_id_type.trim()) {
            errors.tax_id_type = 'El tipo de documento fiscal es obligatorio.';
        }

        const taxErr = validateTaxIdClient(
            data.country_code,
            data.tax_id_type,
            data.tax_id,
            catalog,
        );
        if (taxErr) {
            errors.tax_id = taxErr;
        }
    }

    const legalName = data.legal_name.trim();
    if (legalName === '') {
        errors.legal_name = 'La razón social es obligatoria.';
    } else if (legalName.length < 2 || !HAS_ALNUM_REGEX.test(legalName)) {
        errors.legal_name =
            'Ingrese una razón social válida de al menos 2 caracteres.';
    }

    const tradeName = (data.trade_name ?? '').trim();
    if (
        tradeName !== '' &&
        (tradeName.length < 2 || !HAS_ALNUM_REGEX.test(tradeName))
    ) {
        errors.trade_name =
            'El nombre comercial debe tener al menos 2 caracteres válidos.';
    }

    if (options.requireSlug) {
        const slugError = validateSlugClient(
            data.slug ?? '',
            catalog.reserved_slugs,
        );
        if (slugError) {
            errors.slug = slugError;
        }
    }

    const emailError = validateEmailClient(data.contact_email);
    if (emailError) {
        errors.contact_email = emailError;
    }

    const phoneError = validatePhoneClient(
        data.contact_phone,
        catalog.countries,
        data.country_code,
    );
    if (phoneError) {
        errors.contact_phone = phoneError;
    }

    const ownerName = data.owner_name.trim();
    if (ownerName !== '' && !PERSON_NAME_REGEX.test(ownerName)) {
        errors.owner_name =
            'El nombre del propietario solo admite letras y espacios (sin números ni símbolos).';
    }

    if (data.owner_email.trim() !== '') {
        const ownerEmailErr = validateEmailClient(data.owner_email);
        if (ownerEmailErr) {
            errors.owner_email = ownerEmailErr;
        }
    } else if (ownerName !== '') {
        errors.owner_email =
            'Debe indicar el correo del propietario cuando ingresa su nombre.';
    }

    const fiscalAddress = (data.fiscal_address ?? '').trim();
    if (
        fiscalAddress !== '' &&
        (fiscalAddress.length < 5 || !HAS_ALNUM_REGEX.test(fiscalAddress))
    ) {
        errors.fiscal_address =
            'El domicilio fiscal debe tener al menos 5 caracteres.';
    }

    if (data.ubigeo.trim() !== '') {
        if (data.country_code === 'PE' && !/^\d{6}$/.test(data.ubigeo.trim())) {
            errors.ubigeo =
                'El Ubigeo para Perú debe tener exactamente 6 dígitos numéricos INEI.';
        } else if (
            data.country_code !== 'PE' &&
            !/^[A-Za-z0-9-]{2,12}$/.test(data.ubigeo.trim())
        ) {
            errors.ubigeo = 'El código territorial no tiene un formato válido.';
        }
    }

    for (const [key, label] of [
        ['state_region', 'La región/departamento'],
        ['city_province', 'La provincia/ciudad'],
        ['district', 'El distrito/localidad'],
    ] as const) {
        const val = (data[key] ?? '').trim();
        if (val !== '' && !TERRITORIAL_REGEX.test(val)) {
            errors[key] =
                `${label} debe tener al menos 2 caracteres y contener letras válidas.`;
        }
    }

    const postalCode = (data.postal_code ?? '').trim();
    if (postalCode !== '') {
        if (data.country_code === 'PE' && !/^\d{5}$/.test(postalCode)) {
            errors.postal_code =
                'El código postal para Perú debe tener exactamente 5 dígitos numéricos (ej. 15023).';
        } else if (
            data.country_code !== 'PE' &&
            !/^[A-Za-z0-9\-\s]{3,12}$/.test(postalCode)
        ) {
            errors.postal_code =
                'El código postal debe tener entre 3 y 12 caracteres alfanuméricos.';
        }
    }

    if (
        data.legal_rep_doc_type.trim() === '' &&
        data.legal_rep_doc_number.trim() !== ''
    ) {
        errors.legal_rep_doc_type =
            'Seleccione el tipo de documento del representante legal.';
    }

    const repDocErr = validateRepDocNumberClient(
        data.legal_rep_doc_type,
        data.legal_rep_doc_number,
        catalog,
    );
    if (repDocErr) {
        errors.legal_rep_doc_number = repDocErr;
    }

    const repName = (data.legal_rep_name ?? '').trim();
    if (repName !== '' && !PERSON_NAME_REGEX.test(repName)) {
        errors.legal_rep_name =
            'El nombre del representante solo admite letras y espacios (mín. 2 caracteres).';
    }

    const repPosition = (data.legal_rep_position ?? '').trim();
    if (repPosition !== '' && !ROLE_TITLE_REGEX.test(repPosition)) {
        errors.legal_rep_position =
            'El cargo legal debe tener al menos 2 caracteres y no incluir números.';
    }

    const economicActivity = (data.economic_activity ?? '').trim();
    if (
        economicActivity !== '' &&
        (economicActivity.length < 3 || !/\p{L}/u.test(economicActivity))
    ) {
        errors.economic_activity =
            'La actividad económica debe describir el giro del negocio (mín. 3 caracteres).';
    }

    if (
        data.website_url.trim() !== '' &&
        !/^https?:\/\/\S+\.\S+$/i.test(data.website_url.trim())
    ) {
        errors.website_url =
            'El sitio web debe ser una URL válida iniciando con http:// o https://.';
    }

    return errors;
}

export function validateCompanyLocationsClient(
    locations: LocationValidationInput[],
    countryCode: string,
    countries: FiscalCountry[],
): Record<string, string> {
    const errors: Record<string, string> = {};
    if (locations.length === 0) {
        return errors;
    }

    const primaryCount = locations.filter((l) => l.is_primary).length;
    if (primaryCount > 1) {
        errors.locations = 'Solo puede existir una Sede Principal por empresa.';
    }

    const seenCodes = new Map<string, number>();

    locations.forEach((loc, idx) => {
        const name = loc.name.trim();
        if (name.length < 2 || !HAS_ALNUM_REGEX.test(name)) {
            errors[`locations.${idx}.name`] =
                'El nombre de la sede es obligatorio (mín. 2 caracteres).';
        }

        const code = loc.code.trim().toUpperCase();
        if (code !== '') {
            if (!/^[A-Z0-9_-]{1,30}$/.test(code)) {
                errors[`locations.${idx}.code`] =
                    'El código solo admite letras, números, guiones y guion bajo.';
            } else if (seenCodes.has(code)) {
                errors[`locations.${idx}.code`] =
                    'El código de establecimiento está duplicado en otra sede.';
            } else {
                seenCodes.set(code, idx);
            }
        }

        const address = loc.address.trim();
        if (address.length < 5 || !HAS_ALNUM_REGEX.test(address)) {
            errors[`locations.${idx}.address`] =
                'La dirección de la sede es obligatoria (mín. 5 caracteres).';
        }

        const reference = loc.reference.trim();
        if (
            reference !== '' &&
            (reference.length < 2 || !HAS_ALNUM_REGEX.test(reference))
        ) {
            errors[`locations.${idx}.reference`] =
                'La referencia debe tener al menos 2 caracteres válidos.';
        }

        const ubigeo = loc.ubigeo.trim();
        if (ubigeo !== '') {
            if (countryCode === 'PE' && !/^\d{6}$/.test(ubigeo)) {
                errors[`locations.${idx}.ubigeo`] =
                    'El Ubigeo para Perú debe tener exactamente 6 dígitos.';
            } else if (
                countryCode !== 'PE' &&
                !/^[A-Za-z0-9-]{2,12}$/.test(ubigeo)
            ) {
                errors[`locations.${idx}.ubigeo`] =
                    'El código territorial de la sede no tiene un formato válido.';
            }
        }

        for (const [key, label] of [
            ['state_region', 'La región/departamento'],
            ['city_province', 'La provincia/ciudad'],
            ['district', 'El distrito/localidad'],
        ] as const) {
            const val = loc[key].trim();
            if (val !== '' && !TERRITORIAL_REGEX.test(val)) {
                errors[`locations.${idx}.${key}`] =
                    `${label} de la sede debe contener letras válidas (mín. 2 caracteres).`;
            }
        }

        const postalCode = loc.postal_code.trim();
        if (postalCode !== '') {
            if (countryCode === 'PE' && !/^\d{5}$/.test(postalCode)) {
                errors[`locations.${idx}.postal_code`] =
                    'El código postal en Perú debe tener 5 dígitos numéricos.';
            } else if (
                countryCode !== 'PE' &&
                !/^[A-Za-z0-9\-\s]{3,12}$/.test(postalCode)
            ) {
                errors[`locations.${idx}.postal_code`] =
                    'El código postal debe tener entre 3 y 12 caracteres.';
            }
        }

        const phoneErr = validatePhoneClient(loc.phone, countries, countryCode);
        if (phoneErr) {
            errors[`locations.${idx}.phone`] = phoneErr;
        }

        const hasLat = loc.latitude.trim() !== '';
        const hasLng = loc.longitude.trim() !== '';
        if (hasLat !== hasLng) {
            errors[`locations.${idx}.${hasLat ? 'longitude' : 'latitude'}`] =
                'Debe ingresar tanto latitud como longitud.';
        } else if (hasLat && hasLng) {
            const lat = Number(loc.latitude);
            const lng = Number(loc.longitude);
            if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
                errors[`locations.${idx}.latitude`] =
                    'La latitud debe estar entre -90 y 90.';
            }
            if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
                errors[`locations.${idx}.longitude`] =
                    'La longitud debe estar entre -180 y 180.';
            }
        }
    });

    return errors;
}

export function formatLocalDateTime(iso: string | null | undefined): string {
    if (!iso) {
        return '—';
    }

    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
        return iso;
    }

    return date.toLocaleString('es-PE', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });
}

export function formatTaxpayerTypeLabel(
    type: string | null | undefined,
): string {
    switch (type) {
        case 'legal_entity':
            return 'Persona Jurídica';
        case 'natural_business':
            return 'Persona Natural con Negocio';
        case 'special_entity':
            return 'Contribuyente Especial';
        default:
            return 'No especificado';
    }
}
