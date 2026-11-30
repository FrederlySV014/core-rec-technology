export interface InventoryCurrency {
    code: string;
    symbol: string;
    locale: string;
}

export interface InventoryCompany {
    legal_name: string;
    trade_name?: string | null;
    slug: string;
    currency?: InventoryCurrency;
}

export interface WarehouseItem {
    id: number;
    name: string;
    code: string;
    address: string | null;
    is_default: boolean;
    is_active: boolean;
    stocks_count: number;
    movements_count?: number;
    can_delete?: boolean;
}

export interface StockBreakdown {
    id: number;
    warehouse_id: number;
    warehouse_name: string;
    warehouse_code: string;
    current_quantity: number;
    min_quantity: number;
    max_quantity: number | null;
    is_low_stock: boolean;
    is_out_of_stock: boolean;
    is_over_stock: boolean;
    alert_level: 'out_of_stock' | 'low_stock' | 'over_stock' | null;
}

export interface StockItem {
    id: number;
    sku: string;
    name: string;
    item_type: string;
    cost_price: number | null;
    category: { id: number; name: string } | null;
    unit_of_measure: { id: number; code: string; name: string };
    total_stock: number;
    has_low_stock: boolean;
    has_over_stock: boolean;
    is_out_of_stock: boolean;
    stocks: StockBreakdown[];
    is_active: boolean;
}

export interface StockAlertItem {
    id: number;
    alert_level: 'out_of_stock' | 'low_stock' | 'over_stock';
    product_id: number;
    product_sku: string;
    product_name: string;
    unit_code: string;
    warehouse_id: number;
    warehouse_name: string;
    warehouse_code: string;
    current_quantity: number;
    min_quantity: number;
    max_quantity: number | null;
}

export interface CountActor {
    id: number;
    name: string;
}

export interface CountSummary {
    id: number;
    count_number: string;
    warehouse: { id: number; name: string; code: string };
    status: 'in_progress' | 'completed' | 'cancelled';
    status_label: string;
    items_count: number;
    notes: string | null;
    creator?: CountActor | null;
    completer?: CountActor | null;
    completed_at: string | null;
    created_at: string | null;
}

export interface CountDetailItem {
    id: number;
    product_id: number;
    product_sku: string;
    product_name: string;
    unit_code: string;
    system_quantity: number;
    counted_quantity: number | null;
    difference: number | null;
    notes: string | null;
}

export interface CountDetail {
    id: number;
    count_number: string;
    warehouse: { id: number; name: string; code: string };
    status: 'in_progress' | 'completed' | 'cancelled';
    status_label: string;
    notes: string | null;
    creator?: CountActor | null;
    completer?: CountActor | null;
    completed_at: string | null;
    created_at: string | null;
    items: CountDetailItem[];
}

export interface ConsistencyDiscrepancy {
    product_id: number;
    warehouse_id: number;
    issue: string;
    expected_quantity: number;
    recorded_quantity: number;
    movement_id: number | null;
}

export interface ConsistencyReport {
    is_consistent: boolean;
    checked_pairs: number;
    checked_movements: number;
    discrepancies: ConsistencyDiscrepancy[];
}

export interface KardexMovement {
    id: number;
    type: string;
    type_label: string;
    is_addition: boolean;
    warehouse: { id: number; name: string; code: string };
    quantity: number;
    previous_quantity: number;
    new_quantity: number;
    unit_cost: number | null;
    reference_type: string | null;
    reference_id: number | null;
    notes: string | null;
    user: { id: number; name: string; email: string } | null;
    created_at: string;
}

export interface InventoryFilters {
    search: string;
    warehouse_id: string | number | null;
    status: string;
}

export interface InventoryStats {
    total_quantity: number;
    total_warehouses: number;
    low_stock_count: number;
    over_stock_count: number;
    out_of_stock_count: number;
    active_counts_count: number;
    inventory_valuation: number;
}

export interface InventoryPermissions {
    can_adjust_stock: boolean;
    can_manage_warehouses: boolean;
}

export const DEFAULT_INVENTORY_CURRENCY: InventoryCurrency = {
    code: 'PEN',
    symbol: 'S/',
    locale: 'es-PE',
};

export function formatInventoryMoney(
    amount: number | null | undefined,
    currency?: InventoryCurrency,
): string {
    const spec = currency ?? DEFAULT_INVENTORY_CURRENCY;

    return `${spec.symbol} ${Number(amount ?? 0).toLocaleString(spec.locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

export function formatInventoryQty(
    qty: number,
    locale = 'es-PE',
    maxDecimals = 2,
): string {
    return qty.toLocaleString(locale, {
        minimumFractionDigits: 0,
        maximumFractionDigits: maxDecimals,
    });
}
