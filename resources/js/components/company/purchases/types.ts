export interface PurchaseCurrency {
    code: string;
    symbol: string;
    locale: string;
}

export interface PurchaseCompany {
    legal_name: string;
    trade_name?: string | null;
    slug: string;
    currency?: PurchaseCurrency;
}

export interface PurchaseActor {
    id: number;
    name: string;
}

export interface SupplierItem {
    id: number;
    document_type: string;
    document_type_label: string;
    document_number: string | null;
    name: string;
    trade_name: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    contact_name: string | null;
    payment_terms_days: number;
    is_active: boolean;
    orders_count?: number;
    quotes_count?: number;
    can_delete?: boolean;
}

export interface WarehouseOption {
    id: number;
    name: string;
    code: string;
    is_default: boolean;
    is_active: boolean;
}

export interface ProductOption {
    id: number;
    sku: string;
    name: string;
    item_type?: string;
    tax_classification?: string;
    cost_price: number;
    unit_code: string;
}

export interface PurchaseOrderLine {
    id: number;
    product_id: number;
    product_sku: string;
    product_name: string;
    unit_code: string;
    ordered_quantity: number;
    received_quantity: number;
    pending_quantity: number;
    unit_cost: number;
    total_amount: number;
}

export interface PurchaseOrderReceiptSummary {
    id: number;
    receipt_number: string;
    warehouse: { id: number; name: string; code: string };
    supplier_document_number: string | null;
    received_at: string;
    total_units: number;
    notes: string | null;
}

export interface PurchaseOrderSummary {
    id: number;
    order_number: string;
    source_quote_number?: string | null;
    supplier: { id: number; name: string };
    warehouse: { id: number; name: string; code: string };
    currency_code: string;
    expected_date: string | null;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    status: string;
    status_label: string;
    can_receive: boolean;
    total_ordered: number;
    total_received: number;
    notes: string | null;
    creator?: PurchaseActor | null;
    approver?: PurchaseActor | null;
    approved_at?: string | null;
    created_at: string | null;
    items: PurchaseOrderLine[];
    receipts?: PurchaseOrderReceiptSummary[];
}

export interface PurchaseQuoteLine {
    id: number;
    product_sku: string;
    product_name: string;
    unit_code: string;
    quantity: number;
    unit_cost: number;
    total_amount: number;
}

export interface PurchaseQuoteSummary {
    id: number;
    quote_number: string;
    supplier: { id: number; name: string };
    warehouse: { id: number; name: string; code: string };
    currency_code: string;
    valid_until: string | null;
    is_expired?: boolean;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    status: string;
    status_label: string;
    items_count: number;
    items?: PurchaseQuoteLine[];
    creator?: PurchaseActor | null;
    notes: string | null;
    created_at: string | null;
}

export interface PurchaseReceiptLine {
    id: number;
    product_sku: string;
    product_name: string;
    received_quantity: number;
    unit_cost: number;
}

export interface PurchaseReceiptSummary {
    id: number;
    receipt_number: string;
    order_number: string;
    supplier_name: string;
    warehouse: { id: number; name: string; code: string };
    supplier_document_number: string | null;
    received_at: string;
    total_units: number;
    items_count: number;
    creator?: PurchaseActor | null;
    items?: PurchaseReceiptLine[];
    notes: string | null;
}

export interface PurchasesStats {
    suppliers_count: number;
    pending_orders_count: number;
    quotes_count: number;
    receipts_count: number;
}

export interface PurchasesPermissions {
    can_manage_purchases: boolean;
}

export const DEFAULT_PURCHASE_CURRENCY: PurchaseCurrency = {
    code: 'PEN',
    symbol: 'S/',
    locale: 'es-PE',
};

export function formatPurchaseMoney(
    amount: number | null | undefined,
    currencyCode: string,
    companyCurrency?: PurchaseCurrency,
): string {
    const spec = companyCurrency ?? DEFAULT_PURCHASE_CURRENCY;
    const prefix =
        currencyCode === spec.code
            ? spec.symbol
            : currencyCode === 'USD'
              ? 'US$'
              : currencyCode;

    return `${prefix} ${Number(amount ?? 0).toLocaleString(spec.locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}
