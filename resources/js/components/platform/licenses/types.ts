export type LicenseBillingCycle = 'monthly' | 'annual' | 'one_time' | 'custom';
export type LicenseAdminStatus = 'draft' | 'active' | 'suspended' | 'cancelled';
export type LicenseValidityStatus =
    | 'active'
    | 'grace_period'
    | 'expired'
    | 'future'
    | 'none';

export interface LicenseModuleRef {
    id: number;
    name: string;
    slug: string;
    is_core: boolean;
    status: string;
}

export interface LicenseInvoiceSummary {
    id: number;
    invoice_number: string;
    concept: string;
    currency_code: string;
    total_amount: number;
    status: string;
    issued_at: string;
    due_at: string;
    paid_at: string | null;
}

export interface LicenseCompanySummary {
    id: number;
    legal_name: string;
    trade_name: string | null;
    slug: string;
    tax_id_type: string;
    tax_id: string;
    administrative_status: string;
    active_members_count: number;
    pending_invitations_count: number;
    occupied_seats: number;
    active_locations_count: number;
}

export interface LicenseItem {
    id: number;
    company_id: number;
    subscription_plan_id: number | null;
    license_key: string;
    plan_name: string;
    billing_cycle: LicenseBillingCycle;
    currency_code: string;
    price: number;
    discount_amount: number;
    net_price: number;
    mrr_equivalent: number;
    administrative_status: LicenseAdminStatus;
    validity_status: LicenseValidityStatus;
    is_read_only: boolean;
    is_indefinite: boolean;
    days_remaining: number | null;
    is_expiring_soon: boolean;
    starts_at: string;
    expires_at: string | null;
    grace_period_days: number;
    effective_ends_at: string | null;
    max_users: number;
    max_branches: number;
    notes: string | null;
    invoices_count: number;
    recent_invoices: LicenseInvoiceSummary[];
    company: LicenseCompanySummary | null;
    modules: LicenseModuleRef[];
    module_ids: number[];
    created_at: string | null;
}

export interface SubscriptionPlanOption {
    id: number;
    name: string;
    code: string;
    billing_cycle: LicenseBillingCycle;
    currency_code: string;
    price: number;
    default_max_users: number;
    default_max_branches: number;
    default_grace_days: number;
    module_ids: number[];
}

export interface CompanyLatestLicenseRef {
    id: number;
    license_key: string;
    subscription_plan_id: number | null;
    plan_name: string;
    billing_cycle: LicenseBillingCycle;
    currency_code: string;
    price: number;
    discount_amount: number;
    administrative_status: LicenseAdminStatus;
    starts_at: string;
    expires_at: string | null;
    effective_ends_at: string | null;
    grace_period_days: number;
    max_users: number;
    max_branches: number;
    module_ids: number[];
}

export interface CompanyOption {
    id: number;
    legal_name: string;
    trade_name: string | null;
    slug: string;
    tax_id_type: string;
    tax_id: string;
    administrative_status: string;
    occupied_seats: number;
    active_locations_count: number;
    effective_license: {
        validity_status: string;
        license_id: number | null;
        license_key: string | null;
        plan_name: string | null;
        expires_at: string | null;
        effective_ends_at: string | null;
        grace_period_days: number | null;
        max_users: number | null;
        max_branches: number | null;
        enabled_modules: string[];
    };
    latest_license: CompanyLatestLicenseRef | null;
}

export interface SelectableModuleItem {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    is_core: boolean;
    status: string;
    dependencies: {
        id: number;
        name: string;
        slug: string;
    }[];
    dependents: {
        id: number;
        name: string;
        slug: string;
        status: string;
    }[];
}

export interface ModuleCatalogItem extends SelectableModuleItem {
    status: 'active' | 'inactive';
    licenses_count: number;
    active_licenses_count: number;
    permissions: {
        id: number;
        name: string;
        slug: string;
        description: string | null;
    }[];
}

export interface PlatformLicensesStats {
    total_licenses: number;
    active_licenses: number;
    grace_period_licenses: number;
    expiring_soon_licenses: number;
    expired_or_suspended: number;
    companies_without_active_license: number;
    active_modules: number;
    total_modules: number;
}

export interface PlatformLicensesPermissions {
    manage_licenses: boolean;
    manage_modules: boolean;
    view_companies: boolean;
}

export interface PlatformLicensesPageProps {
    licenses: LicenseItem[];
    companies: CompanyOption[];
    modulesCatalog: ModuleCatalogItem[];
    subscriptionPlans?: SubscriptionPlanOption[];
    stats: PlatformLicensesStats;
    filters: {
        search: string;
        company: string;
        administrative_status: string;
        validity_status: string;
    };
    can: PlatformLicensesPermissions;
}

export const SELECT_CLASS =
    'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50';

export const TEXTAREA_CLASS =
    'flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50';

export function formatMoney(amount: number, currency = 'PEN'): string {
    const symbol = currency === 'USD' ? 'US$' : 'S/';

    return `${symbol} ${Number(amount || 0).toLocaleString('es-PE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

export function billingCycleLabel(cycle: string): string {
    switch (cycle) {
        case 'monthly':
            return 'Mensual';
        case 'annual':
            return 'Anual';
        case 'one_time':
            return 'Pago Único';
        default:
            return 'Personalizado';
    }
}

export function toDateInputValue(iso: string | null | undefined): string {
    if (!iso) {
        return '';
    }

    return iso.slice(0, 10);
}

export function formatDateDisplay(iso: string | null | undefined): string {
    if (!iso) {
        return 'Indefinida';
    }

    const parsed =
        iso.length === 10 ? new Date(`${iso}T12:00:00`) : new Date(iso);
    if (Number.isNaN(parsed.getTime())) {
        return iso;
    }

    return parsed.toLocaleDateString('es-PE', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
    });
}

export function todayDateInputValue(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

export function addDurationToDate(
    baseDate: string,
    monthsToAdd: number,
): string {
    const safeBase = baseDate || todayDateInputValue();
    const [y, m, d] = safeBase.split('-').map((n) => parseInt(n, 10));
    if (!y || !m || !d) {
        return safeBase;
    }

    const date = new Date(y, m - 1 + monthsToAdd, d);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}
