export interface ReportCurrencySpec {
    code: string;
    symbol: string;
    locale: string;
}

export interface ReportCompany {
    id: number;
    legal_name: string;
    trade_name: string | null;
    slug: string;
    tax_id: string | null;
    currency: ReportCurrencySpec;
}

export type ReportTabKey =
    | 'sales'
    | 'profitability'
    | 'inventory'
    | 'purchases'
    | 'sunat';

export interface ReportFilters {
    date_from: string;
    date_to: string;
    warehouse_id: number | null;
    channel: 'all' | 'pos' | 'storefront_api';
    tab: ReportTabKey;
}

export interface ReportWarehouseOption {
    id: number;
    name: string;
    code: string | null;
    is_active: boolean;
}

export interface ReportsPermissions {
    can_view_sales_reports: boolean;
    can_view_inventory_reports: boolean;
}

export interface SalesReportData {
    summary: {
        orders_count: number;
        gross_sales: number;
        net_subtotal: number;
        tax_collected: number;
        discounts_total: number;
        average_ticket: number;
        previous_period_sales: number;
        growth_percent: number | null;
        cancelled_count: number;
        cancelled_total: number;
        sales_notes_count: number;
        sales_notes_total: number;
    };
    daily_trend: Array<{
        date: string;
        label: string;
        orders_count: number;
        total_amount: number;
    }>;
    by_payment_method: Array<{
        method: string;
        label: string;
        orders_count: number;
        total_amount: number;
        share_percent: number;
    }>;
    by_channel: Array<{
        channel: string;
        label: string;
        orders_count: number;
        total_amount: number;
        share_percent: number;
    }>;
    by_warehouse: Array<{
        warehouse_id: number;
        warehouse_name: string;
        orders_count: number;
        total_amount: number;
        share_percent: number;
    }>;
    top_customers: Array<{
        customer_id: number | null;
        customer_name: string;
        document_number: string | null;
        orders_count: number;
        total_amount: number;
    }>;
}

export interface ProfitabilityReportData {
    summary: {
        units_sold: number;
        net_revenue: number;
        total_billed: number;
        estimated_cost: number;
        gross_profit: number;
        margin_percent: number;
        products_without_cost_count: number;
    };
    top_products: Array<{
        product_id: number;
        sku: string;
        name: string;
        category_name: string;
        units_sold: number;
        net_revenue: number;
        estimated_cost: number;
        gross_profit: number;
        margin_percent: number;
        has_cost_price: boolean;
    }>;
    by_category: Array<{
        category_name: string;
        units_sold: number;
        net_revenue: number;
        estimated_cost: number;
        gross_profit: number;
        margin_percent: number;
    }>;
}

export interface InventoryReportData {
    summary: {
        total_skus: number;
        total_units: number;
        total_valuation: number;
        low_stock_skus: number;
        out_of_stock_skus: number;
        overstock_skus: number;
        movements_in_period: number;
        units_in_period: number;
        units_out_period: number;
    };
    by_warehouse: Array<{
        warehouse_id: number;
        warehouse_name: string;
        skus_count: number;
        total_units: number;
        valuation: number;
        low_stock_count: number;
        out_of_stock_count: number;
    }>;
    by_category: Array<{
        category_name: string;
        skus_count: number;
        total_units: number;
        valuation: number;
        share_percent: number;
    }>;
    movements_by_type: Array<{
        type: string;
        label: string;
        direction: 'in' | 'out';
        movements_count: number;
        total_quantity: number;
    }>;
    stock_rotation: Array<{
        product_id: number;
        sku: string;
        name: string;
        category_name: string;
        unit_code: string;
        current_stock: number;
        valuation: number;
        units_sold_period: number;
        daily_velocity: number;
        days_of_inventory: number | null;
        alert_status: 'healthy' | 'low_stock' | 'out_of_stock' | 'overstock';
        is_slow_moving: boolean;
    }>;
}

export interface PurchasesReportData {
    summary: {
        orders_count: number;
        subtotal: number;
        tax_amount: number;
        total_spent: number;
        received_count: number;
        pending_count: number;
        cancelled_count: number;
        net_cashflow_vs_sales: number;
    };
    by_supplier: Array<{
        supplier_id: number;
        supplier_name: string;
        document_number: string | null;
        orders_count: number;
        total_amount: number;
        share_percent: number;
    }>;
    by_status: Array<{
        status: string;
        label: string;
        orders_count: number;
        total_amount: number;
    }>;
}

export interface SunatLedgerReportData {
    summary: {
        documents_count: number;
        net_taxable_base: number;
        net_igv_payable: number;
        net_total_billed: number;
        accepted_count: number;
        pending_count: number;
        voided_count: number;
        rejected_count: number;
    };
    by_document_type: Array<{
        document_type: string;
        label: string;
        documents_count: number;
        subtotal: number;
        tax_amount: number;
        total_amount: number;
    }>;
    documents: Array<{
        id: number;
        issued_at: string | null;
        document_type: string;
        document_type_label: string;
        full_number: string;
        customer_document_type: string;
        customer_document_number: string | null;
        customer_name: string;
        currency_code: string;
        subtotal: number;
        tax_amount: number;
        total_amount: number;
        status: string;
        status_label: string;
        sunat_response_code: string | null;
    }>;
}

export const DEFAULT_REPORT_CURRENCY: ReportCurrencySpec = {
    code: 'PEN',
    symbol: 'S/',
    locale: 'es-PE',
};

export function formatReportMoney(
    amount: number | string | null | undefined,
    currency?: ReportCurrencySpec,
): string {
    const spec = currency ?? DEFAULT_REPORT_CURRENCY;
    const numeric = Number(amount ?? 0);

    return `${spec.symbol} ${numeric.toLocaleString(spec.locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

export function formatReportQty(qty: number | string | null | undefined): string {
    const numeric = Number(qty ?? 0);

    return numeric.toLocaleString('es-PE', {
        minimumFractionDigits: Number.isInteger(numeric) ? 0 : 2,
        maximumFractionDigits: 2,
    });
}

export function formatReportPercent(
    percent: number | null | undefined,
): string {
    if (percent === null || percent === undefined) {
        return '—';
    }

    return `${percent.toFixed(1)}%`;
}
