export interface CurrencyInfo {
    code: string;
    symbol: string;
}

export const DEFAULT_BILLING_CURRENCY: CurrencyInfo = {
    code: 'PEN',
    symbol: 'S/',
};

export const CURRENCY_SYMBOLS: Record<string, string> = {
    PEN: 'S/',
    USD: '$',
    EUR: '€',
    MXN: '$',
    COP: '$',
    CLP: '$',
    BRL: 'R$',
    BOB: 'Bs',
    ARS: '$',
    PYG: '₲',
    UYU: '$U',
};

export function currencySymbolFor(
    code?: string | null,
    fallbackSymbol: string = DEFAULT_BILLING_CURRENCY.symbol,
): string {
    if (!code) {
        return fallbackSymbol;
    }

    return CURRENCY_SYMBOLS[code.toUpperCase()] ?? code;
}

export function formatBillingMoney(
    amount: number,
    currency: CurrencyInfo = DEFAULT_BILLING_CURRENCY,
): string {
    return `${currency.symbol} ${Number(amount || 0).toFixed(2)}`;
}

export interface BillingCompany {
    legal_name: string;
    trade_name: string | null;
    slug: string;
    tax_id: string;
    currency?: CurrencyInfo;
}

export interface CertificateInfo {
    subject_cn: string | null;
    issuer_cn: string | null;
    valid_from: string | null;
    valid_to: string | null;
    is_expired: boolean;
}

export interface BillingSettingsData {
    provider: 'sunat_direct' | 'pse_ose_rest';
    environment: 'beta' | 'production';
    issuer_ruc: string;
    issuer_legal_name: string;
    issuer_trade_name: string | null;
    issuer_address: string | null;
    ubigeo: string | null;
    sol_user: string | null;
    has_sol_password: boolean;
    has_certificate: boolean;
    certificate_info: CertificateInfo | null;
    pse_endpoint_url: string | null;
    has_pse_token: boolean;
    is_active: boolean;
}

export interface BillingSeriesItem {
    id: number;
    document_type: string;
    document_type_label: string;
    series: string;
    current_correlative: number;
    is_default: boolean;
    is_active: boolean;
}

export type BillingInstallment = {
    amount: number;
    due_date: string;
};

export interface ElectronicDocSummary {
    id: number;
    document_type: string;
    document_type_label: string;
    series: string;
    full_number: string;
    customer_name: string;
    customer_document_type: string;
    customer_document_number: string | null;
    currency_code: string;
    payment_terms: string;
    installments: BillingInstallment[];
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    amount_in_words: string;
    credited_amount: number;
    remaining_creditable_amount: number;
    provider: string;
    environment: string;
    status: string;
    status_label: string;
    sunat_response_code: string | null;
    sunat_response_description: string | null;
    sunat_ticket: string | null;
    hash_cpe: string | null;
    qr_payload: string;
    has_xml: boolean;
    has_cdr: boolean;
    has_summary_xml: boolean;
    days_since_issue: number;
    deadline_days: number;
    is_near_deadline: boolean;
    can_void: boolean;
    source_label: string;
    issued_at: string | null;
}

export interface PendingSalesOrderSummary {
    id: number;
    order_number: string;
    customer_name: string;
    customer_doc_type: string | null;
    customer_doc_number: string | null;
    warehouse_name: string;
    currency_code: string;
    payment_method_label: string;
    total_amount: number;
    created_at: string | null;
}

export interface BillingSalesNoteSummary {
    id: number;
    note_number: string;
    customer_name: string;
    customer_doc_type: string | null;
    customer_doc_number: string | null;
    warehouse_name: string;
    currency_code: string;
    total_amount: number;
    status: string;
    status_label: string;
    created_at: string | null;
}

export interface CatalogReasonOption {
    code: string;
    label: string;
}

export interface BillingCatalogs {
    credit_note_reasons: CatalogReasonOption[];
    debit_note_reasons: CatalogReasonOption[];
}

export interface BillingStats {
    accepted_count: number;
    pending_rejected_count: number;
    voided_count: number;
    month_billed_total: number;
    pending_orders_count: number;
    pending_notes_count: number;
}

export interface BillingFilters {
    search: string;
    document_type: string;
    status: string;
    date: string;
}

export interface BillingPermissions {
    can_issue: boolean;
    can_cancel: boolean;
}

export interface PrintableDocumentDetail {
    id: number;
    document_type: string;
    document_type_label: string;
    series: string;
    correlative: number;
    full_number: string;
    issued_at: string | null;
    issued_date: string | null;
    currency_code: string;
    payment_terms: string;
    installments: BillingInstallment[];
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    amount_in_words: string;
    status: string;
    status_label: string;
    sunat_response_code: string | null;
    sunat_response_description: string | null;
    sunat_ticket: string | null;
    hash_cpe: string | null;
    qr_payload: string;
    correction_reason_code: string | null;
    correction_reason_description: string | null;
    related_document_number: string | null;
    source_number: string | null;
    issuer: {
        ruc: string;
        legal_name: string;
        trade_name: string | null;
        address: string | null;
        ubigeo: string | null;
    };
    customer: {
        document_type: string;
        document_type_code: string;
        document_number: string | null;
        name: string;
        address: string | null;
    };
    items: Array<{
        id: number;
        product_sku: string;
        product_name: string;
        unit_code: string;
        tax_classification: string;
        quantity: number;
        unit_price: number;
        discount_amount: number;
        subtotal: number;
        tax_amount: number;
        total_amount: number;
    }>;
}
