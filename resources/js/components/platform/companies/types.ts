import { type CompanyLegalFormValues } from '@/components/platform/company-legal-fields';
import {
    type FiscalCatalog,
    type FiscalCountry,
} from '@/lib/fiscal-validation';

export interface ProvisioningLogItem {
    id: number;
    stage: string;
    status: string;
    error_message: string | null;
    executed_by: {
        name: string;
        email: string;
    } | null;
    started_at: string | null;
    finished_at: string | null;
}

export interface CompanyLocationItem {
    id: number;
    name: string;
    code: string | null;
    is_primary: boolean;
    address: string;
    reference: string | null;
    ubigeo: string | null;
    state_region: string | null;
    city_province: string | null;
    district: string | null;
    postal_code: string | null;
    phone: string | null;
    latitude: number | null;
    longitude: number | null;
    is_active: boolean;
}

export interface CompanyLocationFormItem {
    localKey: string;
    id: number | null;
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
    is_active: boolean;
}

export interface CompanyItem {
    id: number;
    legal_name: string;
    trade_name: string | null;
    country_code: string;
    tax_id_type: string;
    tax_id: string;
    taxpayer_type: string | null;
    legal_entity_type: string | null;
    tax_regime: string | null;
    tax_status: string | null;
    tax_condition: string | null;
    fiscal_address: string | null;
    ubigeo: string | null;
    state_region: string | null;
    city_province: string | null;
    district: string | null;
    postal_code: string | null;
    legal_rep_doc_type: string | null;
    legal_rep_doc_number: string | null;
    legal_rep_name: string | null;
    legal_rep_position: string | null;
    economic_activity: string | null;
    website_url: string | null;
    notes: string | null;
    logo_url: string | null;
    cover_image_url: string | null;
    legal_rep_photo_url: string | null;
    locations: CompanyLocationItem[];
    slug: string;
    contact_email: string;
    contact_phone: string | null;
    administrative_status: 'pending' | 'active' | 'suspended' | 'cancelled';
    status_reason: string | null;
    technical_provisioning_status:
        | 'pending'
        | 'in_progress'
        | 'ready'
        | 'failed';
    can_edit_fiscal_identity: boolean;
    active_members_count: number;
    roles_count: number;
    storefront_api_keys_count: number;
    owner: {
        id: number;
        name: string;
        email: string;
        email_verified: boolean;
    } | null;
    license: {
        validity_status: string;
        is_read_only: boolean;
        plan_name: string | null;
        license_key: string | null;
        expires_at: string | null;
        effective_ends_at: string | null;
        max_users: number | null;
        max_branches?: number | null;
        enabled_modules: string[];
    };
    billing?: {
        currency_code: string;
        mrr: number;
        ltv_paid: number;
        pending_balance: number;
        overdue_balance: number;
        invoices_count: number;
        recent_invoices: Array<{
            id: number;
            invoice_number: string;
            concept: string;
            currency_code: string;
            total_amount: number;
            status: string;
            issued_at: string;
            due_at: string;
            paid_at: string | null;
        }>;
    };
    provisioning: {
        status: string;
        is_ready: boolean;
        database: string | null;
        host: string | null;
        port: number | null;
        app_username: string | null;
        database_size_bytes?: number | null;
        database_size_pretty?: string | null;
        logs: ProvisioningLogItem[];
    };
    created_at: string | null;
}

export interface PlatformCompaniesPermissions {
    manage_companies: boolean;
    correct_fiscal_identity: boolean;
    view_provisioning: boolean;
    manage_provisioning: boolean;
    retry_provisioning: boolean;
    view_licenses: boolean;
    view_billing?: boolean;
    view_audit?: boolean;
}

export interface LiveProvisioningStatus {
    status: string;
    is_ready: boolean;
    database: string | null;
    host: string | null;
    port: number | null;
    app_username: string | null;
    last_log: {
        stage: string;
        status: string;
        started_at: string | null;
        finished_at: string | null;
        error_message: string | null;
    } | null;
    logs_count: number;
}

export interface PlatformCompaniesPageProps {
    companies: CompanyItem[];
    stats: {
        total: number;
        active: number;
        suspended: number;
        provisioned_ready: number;
        provisioning_failed: number;
    };
    filters: {
        search: string;
        administrative_status: string;
        provisioning_status: string;
    };
    fiscalCatalog: FiscalCatalog;
    can: PlatformCompaniesPermissions;
}

export const SELECT_CLASS =
    'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50';

export const COUNTRY_MAP_DEFAULTS: Record<
    string,
    { lat: number; lng: number; zoom: number }
> = {
    PE: { lat: -12.0464, lng: -77.0428, zoom: 12 },
    CO: { lat: 4.711, lng: -74.0721, zoom: 12 },
    CL: { lat: -33.4489, lng: -70.6693, zoom: 12 },
    MX: { lat: 19.4326, lng: -99.1332, zoom: 12 },
    AR: { lat: -34.6037, lng: -58.3816, zoom: 12 },
    EC: { lat: -0.1807, lng: -78.4678, zoom: 12 },
    ES: { lat: 40.4168, lng: -3.7038, zoom: 12 },
    US: { lat: 25.7617, lng: -80.1918, zoom: 11 },
};

export const IDENTITY_MEDIA_FIELDS = [
    'logo',
    'cover_image',
    'legal_rep_photo',
    'remove_logo',
    'remove_cover_image',
    'remove_legal_rep_photo',
];

export const LEGAL_ADDRESS_FIELDS = [
    'legal_entity_type',
    'tax_regime',
    'tax_status',
    'tax_condition',
    'fiscal_address',
    'ubigeo',
    'state_region',
    'city_province',
    'district',
    'postal_code',
];

export const REP_NOTES_FIELDS = [
    'legal_rep_photo',
    'legal_rep_doc_type',
    'legal_rep_doc_number',
    'legal_rep_name',
    'legal_rep_position',
    'economic_activity',
    'website_url',
    'notes',
];

export const EMPTY_LEGAL_FIELDS: CompanyLegalFormValues = {
    legal_entity_type: '',
    tax_regime: '',
    tax_status: '',
    tax_condition: '',
    fiscal_address: '',
    ubigeo: '',
    state_region: '',
    city_province: '',
    district: '',
    postal_code: '',
    legal_rep_doc_type: '',
    legal_rep_doc_number: '',
    legal_rep_name: '',
    legal_rep_position: '',
    economic_activity: '',
    website_url: '',
    notes: '',
};

export function mapLocationsToForm(
    locations: CompanyLocationItem[],
): CompanyLocationFormItem[] {
    return locations.map((loc, idx) => ({
        localKey: `loc-${loc.id}-${idx}`,
        id: loc.id,
        name: loc.name,
        code: loc.code ?? '',
        is_primary: loc.is_primary,
        address: loc.address,
        reference: loc.reference ?? '',
        ubigeo: loc.ubigeo ?? '',
        state_region: loc.state_region ?? '',
        city_province: loc.city_province ?? '',
        district: loc.district ?? '',
        postal_code: loc.postal_code ?? '',
        phone: loc.phone ?? '',
        latitude: loc.latitude !== null ? String(loc.latitude) : '',
        longitude: loc.longitude !== null ? String(loc.longitude) : '',
        is_active: loc.is_active,
    }));
}

export function createEmptyLocationForm(
    isPrimary: boolean,
    indexSeed: number,
): CompanyLocationFormItem {
    return {
        localKey: `new-${Date.now()}-${indexSeed}`,
        id: null,
        name: isPrimary ? 'Sede Principal' : `Sede ${indexSeed + 1}`,
        code: isPrimary ? '0000' : '',
        is_primary: isPrimary,
        address: '',
        reference: '',
        ubigeo: '',
        state_region: '',
        city_province: '',
        district: '',
        postal_code: '',
        phone: '',
        latitude: '',
        longitude: '',
        is_active: true,
    };
}

export function formatMoney(amount: number, currency = 'PEN'): string {
    const symbol = currency === 'USD' ? 'US$' : 'S/';

    return `${symbol} ${Number(amount || 0).toLocaleString('es-PE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

export function getCountryConfig(
    catalog: FiscalCatalog,
    code: string,
): FiscalCountry {
    return (
        catalog.countries.find((c) => c.code === code) ?? catalog.countries[0]
    );
}
