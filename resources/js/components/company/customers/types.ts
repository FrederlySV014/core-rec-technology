export interface CustomerCurrency {
    code: string;
    symbol: string;
    locale: string;
}

export interface CustomerCompany {
    legal_name: string;
    trade_name?: string | null;
    slug: string;
    currency?: CustomerCurrency;
}

export interface CustomerItem {
    id: number;
    document_type: string;
    document_type_label: string;
    document_number: string | null;
    name: string;
    trade_name: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    is_active: boolean;
    sales_orders_count: number;
    sales_quotes_count?: number;
    sales_notes_count?: number;
    total_spent?: number;
    can_delete?: boolean;
    created_at?: string | null;
}

export interface CustomerDocumentSummary {
    id: number;
    number: string;
    warehouse_name: string;
    currency_code: string;
    total_amount: number;
    status: string;
    status_label: string;
    created_at: string | null;
}

export interface CustomerDetailPayload {
    customer: CustomerItem;
    recent_orders: CustomerDocumentSummary[];
    recent_quotes: CustomerDocumentSummary[];
    recent_notes: CustomerDocumentSummary[];
}

export interface CustomerFilters {
    search: string;
    document_type: string | null;
    status: string;
}

export interface CustomerStats {
    total_customers: number;
    active_customers: number;
    with_orders_count: number;
}

export interface CustomerPermissions {
    can_manage_customers: boolean;
}

export const DEFAULT_CUSTOMER_CURRENCY: CustomerCurrency = {
    code: 'PEN',
    symbol: 'S/',
    locale: 'es-PE',
};

export function formatCustomerMoney(
    amount: number | null | undefined,
    currency?: CustomerCurrency,
    overrideCode?: string,
): string {
    const spec = currency ?? DEFAULT_CUSTOMER_CURRENCY;
    const prefix =
        !overrideCode || overrideCode === spec.code
            ? spec.symbol
            : overrideCode === 'USD'
              ? 'US$'
              : overrideCode;

    return `${prefix} ${Number(amount ?? 0).toLocaleString(spec.locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}
