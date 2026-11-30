export interface FinancialAgingBucket {
    amount: number;
    count: number;
}

export interface CurrencyTotalsItem {
    currency_code: string;
    collected_total: number;
    pending_receivables: number;
    overdue_receivables: number;
}

export interface FinancialSummary {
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
    voided_invoices_count: number;
    collection_rate: number;
    aging: {
        days_1_15: FinancialAgingBucket;
        days_16_30: FinancialAgingBucket;
        days_over_30: FinancialAgingBucket;
    };
    totals_by_currency: CurrencyTotalsItem[];
    revenue_by_plan: {
        plan_name: string;
        companies_count: number;
        mrr: number;
    }[];
}

export type InvoiceType = 'subscription' | 'extraordinary';
export type PaymentSource = 'gateway_webhook' | 'manual_reconciliation';

export interface InvoiceItem {
    id: number;
    company_id: number;
    license_id: number | null;
    invoice_number: string;
    invoice_type: InvoiceType;
    extraordinary_category: string | null;
    billing_period_start: string | null;
    billing_period_end: string | null;
    concept: string;
    currency_code: string;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    status: 'pending' | 'paid' | 'overdue' | 'voided';
    days_overdue: number | null;
    issued_at: string;
    due_at: string;
    paid_at: string | null;
    payment_source: PaymentSource | null;
    payment_gateway: string | null;
    gateway_transaction_id: string | null;
    payment_token: string | null;
    payment_method: string | null;
    payment_reference: string | null;
    has_evidence: boolean;
    evidence_original_name: string | null;
    evidence_url: string | null;
    notes: string | null;
    created_by: {
        name: string;
        email: string;
    } | null;
    reconciled_by: {
        name: string;
        email: string;
    } | null;
    company: {
        id: number;
        legal_name: string;
        trade_name: string | null;
        slug: string;
        tax_id_type: string;
        tax_id: string;
    } | null;
    license: {
        id: number;
        license_key: string;
        plan_name: string;
    } | null;
}

export const EXTRAORDINARY_CATEGORIES: { value: string; label: string }[] = [
    { value: 'implementation', label: 'Implementación / Puesta en marcha' },
    { value: 'data_migration', label: 'Migración histórica de datos' },
    { value: 'training', label: 'Capacitación especializada' },
    {
        value: 'custom_development',
        label: 'Desarrollo o integración a medida',
    },
    { value: 'onsite_support', label: 'Soporte técnico extraordinario' },
    { value: 'addon_overage', label: 'Excedente o paquete adicional' },
    { value: 'other', label: 'Otro cargo extraordinario' },
];

export function invoiceTypeLabel(type: string): string {
    return type === 'extraordinary'
        ? 'Cargo Extraordinario'
        : 'Suscripción Automática';
}

export function extraordinaryCategoryLabel(category: string | null): string {
    if (!category) return 'Cargo Extraordinario';
    return (
        EXTRAORDINARY_CATEGORIES.find((c) => c.value === category)?.label ??
        category
    );
}

export function paymentSourceLabel(source: string | null): string {
    switch (source) {
        case 'gateway_webhook':
            return 'Pasarela Digital (Automático)';
        case 'manual_reconciliation':
            return 'Conciliación Bancaria (Excepción)';
        default:
            return 'No especificado';
    }
}

export interface PlanItem {
    id: number;
    name: string;
    code: string;
    description: string | null;
    billing_cycle: 'monthly' | 'annual' | 'one_time';
    currency_code: string;
    price: number;
    mrr_equivalent: number;
    default_max_users: number;
    default_max_branches: number;
    default_grace_days: number;
    is_active: boolean;
    licenses_count: number;
    active_licenses_count: number;
    modules: {
        id: number;
        name: string;
        slug: string;
        is_core: boolean;
    }[];
    module_ids: number[];
}

export interface BillingCompanyOption {
    id: number;
    legal_name: string;
    trade_name: string | null;
    slug: string;
    tax_id_type: string;
    tax_id: string;
    administrative_status: string;
    licenses: {
        id: number;
        license_key: string;
        plan_name: string;
        net_price: number;
        currency_code: string;
    }[];
}

export interface BillingModuleCatalogItem {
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

export interface BillingPagination {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
}

export interface PlatformBillingPermissions {
    manage_billing: boolean;
    view_licenses: boolean;
    view_companies: boolean;
}

export interface PlatformBillingPageProps {
    summary: FinancialSummary;
    invoices: InvoiceItem[];
    pagination: BillingPagination;
    plans: PlanItem[];
    companies: BillingCompanyOption[];
    modulesCatalog: BillingModuleCatalogItem[];
    filters: {
        search: string;
        status: string;
        invoice_type: string;
        company: string;
        currency: string;
        date_from: string;
        date_to: string;
    };
    can: PlatformBillingPermissions;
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

export function formatPaymentMethod(method: string | null): string {
    switch (method) {
        case 'transfer':
            return 'Transferencia Bancaria';
        case 'card':
            return 'Tarjeta Corporativa';
        case 'yape_plin':
            return 'Yape / Plin Empresarial';
        case 'cash':
            return 'Efectivo / Depósito';
        case 'other':
            return 'Otro Medio Verificado';
        default:
            return method || '—';
    }
}

export function billingCycleLabel(cycle: string): string {
    switch (cycle) {
        case 'annual':
            return 'Anual';
        case 'one_time':
            return 'Pago Único';
        default:
            return 'Mensual';
    }
}

export function formatDateDisplay(iso: string | null | undefined): string {
    if (!iso) {
        return '—';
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

export function todayInputValue(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');

    return `${y}-${m}-${d}`;
}

export function addDaysInputValue(days: number): string {
    const now = new Date();
    now.setDate(now.getDate() + days);
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');

    return `${y}-${m}-${d}`;
}
