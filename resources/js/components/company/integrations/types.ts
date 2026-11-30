export interface CurrencyInfo {
    code: string;
    symbol: string;
}

export const DEFAULT_STOREFRONT_CURRENCY: CurrencyInfo = {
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
    fallbackSymbol: string = DEFAULT_STOREFRONT_CURRENCY.symbol,
): string {
    if (!code) {
        return fallbackSymbol;
    }

    return CURRENCY_SYMBOLS[code.toUpperCase()] ?? code;
}

export function formatIntegrationMoney(
    amount: number,
    currency: CurrencyInfo = DEFAULT_STOREFRONT_CURRENCY,
): string {
    return `${currency.symbol} ${Number(amount || 0).toFixed(2)}`;
}

export interface StorefrontCompany {
    legal_name: string;
    trade_name: string | null;
    slug: string;
    currency?: CurrencyInfo;
}

export interface ApiKeyItem {
    id: number;
    name: string;
    key_prefix: string;
    default_warehouse_id: number | null;
    default_warehouse_name: string | null;
    default_price_list_id: number | null;
    default_price_list_name: string | null;
    is_active: boolean;
    is_expired: boolean;
    last_used_at: string | null;
    expires_at: string | null;
    created_at: string | null;
}

export interface OnlineOrderSummary {
    id: number;
    order_number: string;
    external_reference: string | null;
    customer_name: string;
    warehouse_name: string;
    currency_code: string;
    total_amount: number;
    status: string;
    status_label: string;
    electronic_document_number: string | null;
    created_at: string | null;
}

export interface StorefrontStats {
    active_keys_count: number;
    total_keys_count: number;
    online_orders_count: number;
    online_orders_month_total: number;
}

export interface StorefrontWarehouseOption {
    id: number;
    name: string;
    code: string;
}

export interface StorefrontPriceListOption {
    id: number;
    name: string;
    currency_code: string;
}
