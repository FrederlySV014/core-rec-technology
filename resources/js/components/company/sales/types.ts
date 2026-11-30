export interface CurrencyInfo {
    code: string;
    symbol: string;
}

export const DEFAULT_SALES_CURRENCY: CurrencyInfo = {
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
    fallbackSymbol: string = DEFAULT_SALES_CURRENCY.symbol,
): string {
    if (!code) {
        return fallbackSymbol;
    }

    return CURRENCY_SYMBOLS[code.toUpperCase()] ?? code;
}

export function formatSalesMoney(
    amount: number,
    currency: CurrencyInfo = DEFAULT_SALES_CURRENCY,
): string {
    return `${currency.symbol} ${Number(amount || 0).toFixed(2)}`;
}

export interface SalesCompany {
    legal_name: string;
    trade_name: string | null;
    slug: string;
    currency?: CurrencyInfo;
}

export interface PosProductPrice {
    price_list_id: number;
    min_quantity: number;
    unit_price: number;
}

export interface PosProduct {
    id: number;
    sku: string;
    name: string;
    barcode: string | null;
    primary_image_url?: string | null;
    item_type: string;
    is_physical: boolean;
    tax_classification: string;
    price_includes_tax: boolean;
    unit_of_measure: {
        id: number;
        code: string;
        name: string;
    };
    cost_price: number | null;
    total_stock: number;
    prices: PosProductPrice[];
    stocks: Record<number, number>;
}

export interface WarehouseOption {
    id: number;
    name: string;
    code: string;
    is_default: boolean;
}

export interface CustomerOption {
    id: number;
    name: string;
    trade_name: string | null;
    document_type: string;
    document_number: string | null;
    phone: string | null;
    address: string | null;
}

export interface PriceListOption {
    id: number;
    name: string;
    code: string;
    currency_code: string;
    is_default: boolean;
}

export type OperationMode = 'direct_sale' | 'sales_note' | 'draft' | 'quote';

export type PaymentMethodValue =
    | 'cash'
    | 'card'
    | 'transfer'
    | 'yape_plin'
    | 'credit';

export interface SalesOrderSummary {
    id: number;
    order_number: string;
    customer: {
        id: number;
        name: string;
        document_type: string;
        document_number: string | null;
    } | null;
    warehouse: {
        id: number;
        name: string;
        code: string;
    };
    price_list: {
        id: number;
        name: string;
    } | null;
    currency_code: string;
    discount_type?: string;
    discount_amount?: number;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    payment_method: string;
    payment_method_label: string;
    status: string;
    status_label: string;
    stock_deducted?: boolean;
    has_active_electronic_document?: boolean;
    items_count: number;
    notes: string | null;
    created_at: string;
}

export interface SalesNoteSummary {
    id: number;
    note_number: string;
    customer: {
        id: number;
        name: string;
        document_type: string;
        document_number: string | null;
    } | null;
    warehouse: {
        id: number;
        name: string;
        code: string;
    };
    price_list: {
        id: number;
        name: string;
    } | null;
    currency_code: string;
    discount_amount: number;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    payment_method: string;
    payment_method_label: string;
    status: string;
    status_label: string;
    stock_deducted: boolean;
    items_count: number;
    notes: string | null;
    cancellation_reason: string | null;
    created_at: string;
}

export interface SalesQuoteSummary {
    id: number;
    quote_number: string;
    customer: {
        id: number;
        name: string;
        document_type?: string;
        document_number?: string | null;
    } | null;
    warehouse: {
        id: number;
        name: string;
        code: string;
    };
    currency_code: string;
    valid_until: string | null;
    is_expired?: boolean;
    discount_amount: number;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    status: string;
    status_label: string;
    items_count: number;
    notes?: string | null;
    created_at: string;
}

export interface SalesStats {
    today_total: number;
    today_count: number;
    month_total: number;
    total_orders: number;
    notes_count?: number;
    quotes_count?: number;
}

export interface SalesFilters {
    search: string;
    warehouse_id: string | null;
    payment_method: string | null;
    status?: string | null;
    date: string | null;
}

export interface SalesPermissions {
    can_create_order: boolean;
    can_cancel_order?: boolean;
    can_manage_customers: boolean;
}

export interface CartItem {
    product: PosProduct;
    quantity: number;
    unit_price: number;
    price_overridden: boolean;
    has_configured_price: boolean;
    discount_percent: number;
    discount_amount: number;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
}

export interface ReceiptDetail {
    kind: 'order' | 'note';
    id: number;
    document_number: string;
    created_at: string;
    customer: {
        name: string;
        document_type: string;
        document_number: string | null;
        address: string | null;
    } | null;
    warehouse: {
        name: string;
        code: string;
        address: string | null;
    };
    price_list: string | null;
    currency_code: string;
    discount_amount?: number;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    payment_method: string;
    status: string;
    status_label?: string;
    notes: string | null;
    cancellation_reason?: string | null;
    user_name: string;
    items: Array<{
        id: number;
        product_sku: string;
        product_name: string;
        unit_code: string;
        quantity: number;
        unit_price: number;
        discount_percent?: number;
        discount_amount?: number;
        subtotal: number;
        tax_amount: number;
        total_amount: number;
    }>;
}

/**
 * Resolve unit price strictly from configured price list tiers for a given quantity.
 * Never invents arbitrary margins when a price list tier is missing.
 */
export function resolveTierUnitPrice(
    product: PosProduct,
    qty: number,
    priceListId: number | null,
): { unitPrice: number; hasConfiguredPrice: boolean } {
    if (!priceListId) {
        return { unitPrice: 0, hasConfiguredPrice: false };
    }

    const tierMatches = product.prices
        .filter((p) => p.price_list_id === priceListId && p.min_quantity <= qty)
        .sort((a, b) => b.min_quantity - a.min_quantity);

    if (tierMatches.length > 0) {
        return {
            unitPrice: tierMatches[0].unit_price,
            hasConfiguredPrice: true,
        };
    }

    const fallbackListTier = product.prices
        .filter((p) => p.price_list_id === priceListId)
        .sort((a, b) => a.min_quantity - b.min_quantity)[0];

    if (fallbackListTier) {
        return {
            unitPrice: fallbackListTier.unit_price,
            hasConfiguredPrice: true,
        };
    }

    return { unitPrice: 0, hasConfiguredPrice: false };
}

/**
 * Compute line subtotal, tax, discount amount, and total matching SalesCalculationService.
 */
export function computeLineBreakdown(
    product: PosProduct,
    qty: number,
    unitPrice: number,
    discountPercent: number = 0,
): {
    discount_amount: number;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
} {
    const safeQty = Math.max(0, qty);
    const safePrice = Math.max(0, unitPrice);
    const clampedPct = Math.min(100, Math.max(0, discountPercent));

    const grossLine = Number((safePrice * safeQty).toFixed(4));
    const discountAmount =
        clampedPct > 0
            ? Number((grossLine * (clampedPct / 100)).toFixed(4))
            : 0;
    const netBase = Math.max(0, Number((grossLine - discountAmount).toFixed(4)));

    let subtotal = 0;
    let taxAmount = 0;
    let totalAmount = 0;

    if (product.tax_classification === 'taxable_18') {
        if (product.price_includes_tax) {
            totalAmount = netBase;
            subtotal = Number((totalAmount / 1.18).toFixed(4));
            taxAmount = Number((totalAmount - subtotal).toFixed(4));
        } else {
            subtotal = netBase;
            taxAmount = Number((subtotal * 0.18).toFixed(4));
            totalAmount = Number((subtotal + taxAmount).toFixed(4));
        }
    } else {
        subtotal = netBase;
        taxAmount = 0;
        totalAmount = netBase;
    }

    return {
        discount_amount: discountAmount,
        subtotal,
        tax_amount: taxAmount,
        total_amount: totalAmount,
    };
}
