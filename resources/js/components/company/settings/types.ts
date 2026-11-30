import type { FiscalCountry } from '@/lib/fiscal-validation';

export interface CompanyProfileData {
    id: number;
    legal_name: string;
    trade_name: string | null;
    slug: string;
    country_code: string;
    tax_id_type: string;
    tax_id: string;
    legal_entity_type: string | null;
    tax_regime: string | null;
    contact_email: string;
    contact_phone: string | null;
    website_url: string | null;
    economic_activity: string | null;
    fiscal_address: string | null;
    ubigeo: string | null;
    state_region: string | null;
    city_province: string | null;
    district: string | null;
    postal_code: string | null;
    logo_url: string | null;
    cover_image_url: string | null;
}

export interface EligibleManager {
    user_id: number;
    name: string;
    email: string;
    is_owner: boolean;
}

export interface CompanyLocationItem {
    id: number;
    name: string;
    code: string | null;
    sunat_establishment_code: string | null;
    is_primary: boolean;
    is_active: boolean;
    address: string;
    reference: string | null;
    ubigeo: string | null;
    state_region: string | null;
    city_province: string | null;
    district: string | null;
    postal_code: string | null;
    phone: string | null;
    email: string | null;
    manager_user_id: number | null;
    manager_name: string | null;
    manager_user: {
        id: number;
        name: string;
        email: string;
    } | null;
    opening_hours: string | null;
    latitude: number | null;
    longitude: number | null;
}

export interface LocationLimits {
    active_locations_count: number;
    total_locations_count: number;
    max_branches: number | null;
    can_add_active_location: boolean;
}

export type CountryMeta = FiscalCountry;

export interface CompanySettingsPermissions {
    can_update: boolean;
    is_read_only: boolean;
}
