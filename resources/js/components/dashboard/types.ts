export interface CompanyMembershipRole {
    id: number;
    name: string;
    slug: string;
}

export interface CompanyMembership {
    id: number;
    is_owner?: boolean;
    requires_two_factor_setup?: boolean;
    company: {
        id: number;
        legal_name: string;
        trade_name?: string | null;
        slug: string;
        country_code: string;
        tax_id_type?: string;
        tax_id?: string;
        logo_url?: string | null;
        provisioning_status?: string;
        is_provisioned?: boolean;
    };
    roles: CompanyMembershipRole[];
    license: {
        status: string;
        is_read_only: boolean;
        enabled_modules: string[];
        enabled_module_names?: string[];
        plan_name?: string | null;
        expires_at?: string | null;
        effective_ends_at?: string | null;
    };
}

export interface RestrictedCompanyMembership {
    id: number;
    is_owner: boolean;
    restriction_type:
        | 'membership_suspended'
        | 'company_suspended_dunning'
        | 'company_suspended'
        | 'company_pending'
        | 'company_cancelled';
    restriction_reason: string;
    company: {
        id: number;
        legal_name: string;
        trade_name?: string | null;
        slug: string;
        country_code: string;
        tax_id_type: string;
        tax_id: string;
        logo_url?: string | null;
    };
    roles: CompanyMembershipRole[];
    checkout_url: string | null;
    pending_invoice_number: string | null;
    pending_invoice_amount: number | null;
    pending_invoice_currency: string | null;
}

export interface SaasFinancialSummary {
    currency_code: string;
    mrr: number;
    arr: number;
    arpu: number;
    active_paying_companies: number;
    collected_total: number;
    collected_last_30_days: number;
    pending_receivables: number;
    overdue_receivables: number;
    paid_invoices_count: number;
    pending_invoices_count: number;
    overdue_invoices_count: number;
    revenue_by_plan: Array<{
        plan_name: string;
        companies_count: number;
        mrr: number;
    }>;
}

export interface SaasOperationalSummary {
    companies_total: number;
    companies_active: number;
    companies_suspended: number;
    companies_pending: number;
    licenses_active: number;
    licenses_grace_period: number;
    licenses_expiring_30d: number;
    licenses_expired_or_none: number;
    tenants_ready: number;
    tenants_pending: number;
    tenants_failed: number;
    platform_staff_active: number;
    commercial_members_active: number;
}

export interface ModuleAdoptionItem {
    id: number;
    name: string;
    slug: string;
    is_core: boolean;
    active_companies_count: number;
    adoption_percent: number;
}

export interface ActionAlertItem {
    type:
        | 'grace_period'
        | 'expiring_soon'
        | 'tenant_unprovisioned'
        | 'tenant_failed'
        | 'invoice_overdue';
    severity: 'critical' | 'warning' | 'info';
    title: string;
    description: string;
    company_slug?: string | null;
    action_label: string;
    action_href: string;
}

export interface RecentActivityItem {
    id: number;
    action: string;
    actor_name: string;
    actor_email?: string | null;
    company_name?: string | null;
    company_slug?: string | null;
    created_at?: string | null;
}

export interface SaasOverview {
    financial: SaasFinancialSummary;
    operational: SaasOperationalSummary;
    module_adoption: ModuleAdoptionItem[];
    action_alerts: ActionAlertItem[];
    recent_activity: RecentActivityItem[];
}

export interface DashboardProps {
    memberships: CompanyMembership[];
    restrictedMemberships?: RestrictedCompanyMembership[];
    canAccessPlatform: boolean;
    saasOverview?: SaasOverview | null;
}

export function formatMoney(amount: number, currency = 'PEN'): string {
    const symbol = currency === 'USD' ? 'US$' : 'S/';

    return `${symbol} ${Number(amount || 0).toLocaleString('es-PE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

export function formatDateTime(iso: string | null | undefined): string {
    if (!iso) {
        return '—';
    }

    return new Date(iso).toLocaleString('es-PE', {
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });
}

export function licenseStatusLabel(status: string): string {
    switch (status) {
        case 'active':
            return 'Licencia Activa';
        case 'grace_period':
            return 'Periodo de Gracia';
        case 'expired':
            return 'Licencia Vencida';
        case 'suspended':
            return 'Licencia Suspendida';
        case 'none':
            return 'Sin Licencia';
        default:
            return status.replace('_', ' ');
    }
}

export function provisioningStatusLabel(status?: string): string {
    switch (status) {
        case 'ready':
            return 'Base Lista';
        case 'failed':
            return 'Base con Error';
        case 'provisioning':
            return 'Aprovisionando';
        default:
            return 'Base Pendiente';
    }
}
