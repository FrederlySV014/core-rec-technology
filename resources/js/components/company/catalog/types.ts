export interface CatalogCurrency {
    code: string;
    symbol: string;
    locale: string;
}

export interface CatalogCompany {
    legal_name: string;
    trade_name?: string | null;
    slug: string;
    currency?: CatalogCurrency;
}

export interface CategoryItem {
    id: number;
    name: string;
    description: string | null;
    parent_id: number | null;
    parent?: { id: number; name: string } | null;
    full_path: string;
    sort_order: number;
    is_active: boolean;
    products_count?: number;
    children_count?: number;
}

export interface BrandItem {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    website: string | null;
    is_active: boolean;
    products_count?: number;
}

export interface PriceListItem {
    id: number;
    name: string;
    code: string;
    currency_code: string;
    description: string | null;
    is_default: boolean;
    is_active: boolean;
    prices_count?: number;
}

export interface ProductPriceItem {
    id?: number;
    price_list_id: number;
    min_quantity: number;
    unit_price: number;
    price_list?: {
        id: number;
        name: string;
        code: string;
        currency_code: string;
    };
}

export interface ProductImageItem {
    id: number;
    file_path: string;
    file_name?: string | null;
    file_size?: number | null;
    mime_type?: string | null;
    is_primary: boolean;
    sort_order: number;
    alt_text?: string | null;
    url: string;
}

export interface ProductPresentationItem {
    id?: number;
    name: string;
    barcode?: string | null;
    conversion_factor: number;
    unit_price?: number | null;
    unit_of_measure_id: number;
    unit_of_measure?: {
        id: number;
        code: string;
        name: string;
    };
    is_active: boolean;
}

export interface UnitItem {
    id: number;
    code: string;
    name: string;
    allows_decimal: boolean;
    is_active: boolean;
    products_count?: number;
}

export interface ProductItem {
    id: number;
    sku: string;
    name: string;
    item_type: 'standard' | 'service';
    tax_classification: 'taxable_18' | 'exempt' | 'unaffected';
    price_includes_tax: boolean;
    cost_price: number | null;
    description: string | null;
    attributes?: Record<string, string | number | boolean | null> | null;
    barcode: string | null;
    category_id: number | null;
    category: {
        id: number;
        name: string;
        full_path?: string;
        is_active: boolean;
    } | null;
    brand_id: number | null;
    brand: {
        id: number;
        name: string;
        slug: string;
        is_active: boolean;
    } | null;
    unit_of_measure_id: number;
    unit_of_measure: {
        id: number;
        code: string;
        name: string;
        allows_decimal: boolean;
        is_active: boolean;
    };
    prices: ProductPriceItem[];
    images: ProductImageItem[];
    primary_image_url?: string | null;
    presentations: ProductPresentationItem[];
    default_price: number | null;
    total_stock?: number;
    is_active: boolean;
    created_at: string | null;
}

export interface CatalogStats {
    total_products: number;
    active_products: number;
    total_categories: number;
    active_categories: number;
    total_brands: number;
    active_brands: number;
    total_price_lists: number;
    active_price_lists: number;
    total_units: number;
    active_units: number;
}

export interface CatalogFilters {
    search: string;
    status: string;
    item_type?: string;
    category_id: number | null;
    brand_id: number | null;
}

export interface CatalogPermissions {
    manage_products: boolean;
    manage_categories: boolean;
    manage_brands: boolean;
    manage_prices: boolean;
    manage_units: boolean;
    bootstrap_defaults?: boolean;
}

export const DEFAULT_CATALOG_CURRENCY: CatalogCurrency = {
    code: 'PEN',
    symbol: 'S/',
    locale: 'es-PE',
};

export function formatCatalogMoney(
    amount: number | null | undefined,
    currency?: CatalogCurrency,
): string {
    const spec = currency ?? DEFAULT_CATALOG_CURRENCY;

    return `${spec.symbol} ${Number(amount ?? 0).toLocaleString(spec.locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}
