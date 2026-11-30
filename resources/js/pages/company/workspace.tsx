import { Head, Link, setLayoutProps } from '@inertiajs/react';
import {
    AlertCircle,
    AlertTriangle,
    ArrowUpRight,
    BarChart3,
    Boxes,
    Building2,
    CheckCircle2,
    Coins,
    DollarSign,
    FileCheck2,
    Globe,
    MapPin,
    Package,
    Phone,
    Receipt,
    ShieldCheck,
    ShoppingCart,
    Store,
    Truck,
    UserCheck,
    Users,
    Warehouse,
    WifiOff,
} from 'lucide-react';
import { useEffect } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { dashboard } from '@/routes';
import { workspace } from '@/routes/company';
import { index as billingIndex } from '@/routes/company/billing';
import { index as catalogIndex } from '@/routes/company/catalog';
import { index as customersIndex } from '@/routes/company/customers';
import { index as storefrontIndex } from '@/routes/company/integrations/storefront';
import { index as inventoryIndex } from '@/routes/company/inventory';
import { index as membersIndex } from '@/routes/company/members';
import { index as purchasesIndex } from '@/routes/company/purchases';
import { index as reportsIndex } from '@/routes/company/reports';
import { index as salesIndex } from '@/routes/company/sales';
import { index as companySettingsIndex } from '@/routes/company/settings';

interface CurrencySpec {
    code: string;
    symbol: string;
    locale: string;
}

interface CriticalStockAlert {
    id: number;
    sku: string;
    name: string;
    unit_code: string;
    total_stock: number;
    is_out_of_stock: boolean;
}

interface RecentSaleSummary {
    id: number;
    order_number: string;
    customer_name: string;
    warehouse_name: string;
    total_amount: number;
    payment_method_label: string;
    source_channel?: string;
    created_at: string;
}

interface PrimaryLocationSummary {
    id: number;
    name: string;
    code: string | null;
    sunat_establishment_code: string | null;
    address: string;
    district: string | null;
    city_province: string | null;
    phone: string | null;
    manager_display: string | null;
}

interface WorkspaceProps {
    company: {
        legal_name: string;
        trade_name?: string | null;
        slug: string;
        country_code?: string;
        tax_id?: string | null;
        tax_id_type?: string | null;
        logo_url?: string | null;
        cover_image_url?: string | null;
        currency?: CurrencySpec;
    };
    license: {
        status: string;
        is_read_only: boolean;
        plan_name?: string | null;
        expires_at?: string | null;
        days_remaining?: number | null;
        max_users?: number | null;
        max_branches?: number | null;
        grace_period_days?: number;
        enabled_modules: string[];
    };
    capacity?: {
        active_users_count: number;
        max_users: number | null;
        active_locations_count: number;
        total_locations_count: number;
        max_branches: number | null;
    };
    primary_location?: PrimaryLocationSummary | null;
    is_database_provisioned: boolean;
    database_connection_error?: boolean;
    database_status: string;
    metrics: {
        today_sales_total: number;
        today_sales_count: number;
        month_sales_total: number;
        total_orders_count: number;
        inventory_valuation: number;
        total_stock_units: number;
        low_stock_count: number;
        out_of_stock_count: number;
        warehouses_count: number;
        products_count: number;
        customers_count: number;
    };
    critical_stock_alerts: CriticalStockAlert[];
    recent_sales: RecentSaleSummary[];
    permissions: {
        can_view_company?: boolean;
        can_update_company?: boolean;
        can_manage_products: boolean;
        can_view_catalog: boolean;
        can_adjust_stock: boolean;
        can_view_inventory: boolean;
        can_view_purchases?: boolean;
        can_create_sale: boolean;
        can_view_sales: boolean;
        can_manage_customers: boolean;
        can_view_customers: boolean;
        can_view_billing?: boolean;
        can_manage_storefront?: boolean;
        can_view_reports?: boolean;
        can_manage_members: boolean;
        can_manage_roles?: boolean;
    };
}

const DEFAULT_CURRENCY: CurrencySpec = {
    code: 'PEN',
    symbol: 'S/',
    locale: 'es-PE',
};

const MODULE_LABELS: Record<string, string> = {
    core_commercial: 'Núcleo Comercial',
    inventory: 'Catálogo e Inventario',
    purchases: 'Compras y Proveedores',
    sales: 'Ventas y POS',
    sunat_billing: 'Facturación SUNAT',
    storefront_api: 'API Tienda Virtual',
    reports: 'Reportes Analíticos',
};

function formatCurrency(amount: number, currency?: CurrencySpec): string {
    const spec = currency ?? DEFAULT_CURRENCY;

    return `${spec.symbol} ${Number(amount || 0).toLocaleString(spec.locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

export default function Workspace({
    company,
    license,
    capacity,
    primary_location,
    is_database_provisioned,
    database_connection_error = false,
    database_status,
    metrics,
    critical_stock_alerts,
    recent_sales,
    permissions,
}: WorkspaceProps) {
    const currency = company.currency ?? DEFAULT_CURRENCY;
    const displayName = company.trade_name || company.legal_name;

    useEffect(() => {
        setLayoutProps({
            breadcrumbs: [
                {
                    title: displayName,
                    href: workspace.url(company.slug),
                },
                {
                    title: 'Espacio Comercial',
                    href: workspace.url(company.slug),
                },
            ],
        });
    }, [company.slug, displayName]);

    const licenseExpiryFormatted = license.expires_at
        ? new Date(license.expires_at).toLocaleDateString('es-PE', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
          })
        : 'Sin vencimiento';

    return (
        <>
            <Head title={`Centro de Mando - ${displayName}`} />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3.5">
                        {company.logo_url ? (
                            <img
                                src={company.logo_url}
                                alt={displayName}
                                className="h-12 w-12 shrink-0 rounded-lg border object-cover"
                            />
                        ) : (
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border bg-muted">
                                <Building2 className="h-6 w-6 text-muted-foreground" />
                            </div>
                        )}
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-2xl font-bold tracking-tight">
                                    {company.legal_name}
                                </h1>
                                <Badge
                                    variant="outline"
                                    className="font-mono text-xs"
                                >
                                    {currency.code}
                                </Badge>
                                {primary_location && (
                                    <Badge
                                        variant="secondary"
                                        className="gap-1 text-xs"
                                    >
                                        <MapPin className="h-3 w-3 text-emerald-600" />
                                        {primary_location.name}
                                    </Badge>
                                )}
                                {license.is_read_only && (
                                    <Badge
                                        variant="destructive"
                                        className="text-xs"
                                    >
                                        Solo Lectura
                                    </Badge>
                                )}
                            </div>
                            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                                {company.trade_name
                                    ? `${company.trade_name} • `
                                    : ''}
                                {company.tax_id_type && company.tax_id
                                    ? `${company.tax_id_type}: ${company.tax_id} • `
                                    : ''}
                                <span className="font-mono">
                                    {company.slug}
                                </span>
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" asChild>
                            <Link href={dashboard()}>Cambiar de Empresa</Link>
                        </Button>
                        {permissions.can_view_company && (
                            <Button
                                variant="outline"
                                size="sm"
                                className="gap-1.5"
                                asChild
                            >
                                <Link href={companySettingsIndex(company.slug)}>
                                    <MapPin className="h-4 w-4" />
                                    Sedes y Empresa
                                </Link>
                            </Button>
                        )}
                        {permissions.can_create_sale &&
                            !license.is_read_only &&
                            is_database_provisioned &&
                            !database_connection_error && (
                                <Button
                                    size="sm"
                                    className="gap-1.5 shadow-xs"
                                    asChild
                                >
                                    <Link href={salesIndex(company.slug)}>
                                        <Store className="h-4 w-4" />
                                        Terminal POS
                                    </Link>
                                </Button>
                            )}
                    </div>
                </div>

                {/* Notifications & Connection Degradation Alerts */}
                {license.is_read_only && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-amber-900 dark:text-amber-200">
                        <p className="flex items-center gap-2 font-medium">
                            <AlertTriangle className="h-4 w-4" />
                            Modo Solo Lectura (Período de Gracia)
                        </p>
                        <p className="mt-0.5 text-sm">
                            La licencia de la empresa se encuentra en período de
                            gracia. Solo se permiten consultas; las
                            transacciones y modificaciones operativas están
                            pausadas hasta la regularización de la suscripción.
                        </p>
                    </div>
                )}

                {!is_database_provisioned && (
                    <div className="rounded-lg border border-blue-500/40 bg-blue-500/10 p-4 text-blue-900 dark:text-blue-200">
                        <p className="flex items-center gap-2 font-medium">
                            <AlertCircle className="h-4 w-4" />
                            Aprovisionamiento de Base de Datos en Proceso (
                            {database_status})
                        </p>
                        <p className="mt-0.5 text-sm">
                            La base de datos aislada PostgreSQL de esta empresa
                            se encuentra en preparación. Las métricas operativas
                            se activarán automáticamente tan pronto concluya el
                            aprovisionamiento.
                        </p>
                    </div>
                )}

                {is_database_provisioned && database_connection_error && (
                    <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-destructive">
                        <p className="flex items-center gap-2 font-medium">
                            <WifiOff className="h-4 w-4" />
                            Conexión Comercial Temporalmente No Disponible
                        </p>
                        <p className="mt-0.5 text-sm">
                            No pudimos leer las métricas en tiempo real desde la
                            base comercial de la empresa. La gestión central de
                            sedes, empresa y accesos sigue operativa mientras se
                            restablece la conexión.
                        </p>
                    </div>
                )}

                {/* 4 Primary Operational Metrics */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card className="transition-colors hover:border-primary/50">
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Ventas de Hoy
                            </CardTitle>
                            <Coins className="h-4 w-4 text-emerald-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                {formatCurrency(
                                    metrics.today_sales_total,
                                    currency,
                                )}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {metrics.today_sales_count} ventas realizadas
                                hoy
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="transition-colors hover:border-primary/50">
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Facturación del Mes
                            </CardTitle>
                            <DollarSign className="h-4 w-4 text-primary" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {formatCurrency(
                                    metrics.month_sales_total,
                                    currency,
                                )}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {metrics.total_orders_count} órdenes históricas
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="transition-colors hover:border-primary/50">
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Inventario Valorado
                            </CardTitle>
                            <Boxes className="h-4 w-4 text-blue-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {formatCurrency(
                                    metrics.inventory_valuation,
                                    currency,
                                )}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {metrics.total_stock_units.toLocaleString(
                                    currency.locale,
                                    { maximumFractionDigits: 2 },
                                )}{' '}
                                unidades • {metrics.warehouses_count}{' '}
                                almacén(es)
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className={`transition-colors hover:border-primary/50 ${metrics.low_stock_count > 0 || metrics.out_of_stock_count > 0 ? 'border-amber-400/50 bg-amber-50/10' : ''}`}
                    >
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Alertas de Stock
                            </CardTitle>
                            <AlertTriangle
                                className={`h-4 w-4 ${metrics.low_stock_count > 0 || metrics.out_of_stock_count > 0 ? 'text-amber-500' : 'text-muted-foreground'}`}
                            />
                        </CardHeader>
                        <CardContent>
                            <div
                                className={`text-2xl font-bold ${metrics.low_stock_count > 0 || metrics.out_of_stock_count > 0 ? 'text-amber-600 dark:text-amber-400' : ''}`}
                            >
                                {metrics.low_stock_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {metrics.out_of_stock_count > 0
                                    ? `${metrics.out_of_stock_count} producto(s) agotado(s)`
                                    : 'Sin productos agotados'}
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Quick Actions Hub */}
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <h2 className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">
                            Acciones Rápidas
                        </h2>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
                        {permissions.can_view_company && (
                            <Link
                                href={companySettingsIndex(company.slug)}
                                className="group flex flex-col items-center justify-center rounded-lg border bg-card p-3 text-center transition-all hover:border-primary hover:bg-muted/40"
                            >
                                <MapPin className="mb-1.5 h-5 w-5 text-emerald-600 transition-transform group-hover:scale-110" />
                                <span className="text-xs font-semibold text-foreground">
                                    Sedes y Empresa
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                    Sucursales y Perfil
                                </span>
                            </Link>
                        )}

                        {permissions.can_create_sale && (
                            <Link
                                href={salesIndex(company.slug)}
                                className="group flex flex-col items-center justify-center rounded-lg border bg-card p-3 text-center transition-all hover:border-primary hover:bg-muted/40"
                            >
                                <ShoppingCart className="mb-1.5 h-5 w-5 text-primary transition-transform group-hover:scale-110" />
                                <span className="text-xs font-semibold text-foreground">
                                    Nueva Venta
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                    Terminal POS
                                </span>
                            </Link>
                        )}

                        {permissions.can_view_catalog && (
                            <Link
                                href={catalogIndex(company.slug)}
                                className="group flex flex-col items-center justify-center rounded-lg border bg-card p-3 text-center transition-all hover:border-primary hover:bg-muted/40"
                            >
                                <Package className="mb-1.5 h-5 w-5 text-blue-500 transition-transform group-hover:scale-110" />
                                <span className="text-xs font-semibold text-foreground">
                                    Catálogo
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                    {metrics.products_count} productos
                                </span>
                            </Link>
                        )}

                        {permissions.can_view_inventory && (
                            <Link
                                href={inventoryIndex(company.slug)}
                                className="group flex flex-col items-center justify-center rounded-lg border bg-card p-3 text-center transition-all hover:border-primary hover:bg-muted/40"
                            >
                                <Warehouse className="mb-1.5 h-5 w-5 text-amber-500 transition-transform group-hover:scale-110" />
                                <span className="text-xs font-semibold text-foreground">
                                    Inventario
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                    Kardex & Almacenes
                                </span>
                            </Link>
                        )}

                        {permissions.can_view_purchases && (
                            <Link
                                href={purchasesIndex(company.slug)}
                                className="group flex flex-col items-center justify-center rounded-lg border bg-card p-3 text-center transition-all hover:border-primary hover:bg-muted/40"
                            >
                                <Truck className="mb-1.5 h-5 w-5 text-orange-500 transition-transform group-hover:scale-110" />
                                <span className="text-xs font-semibold text-foreground">
                                    Compras
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                    Proveedores y Órdenes
                                </span>
                            </Link>
                        )}

                        {permissions.can_view_customers && (
                            <Link
                                href={customersIndex(company.slug)}
                                className="group flex flex-col items-center justify-center rounded-lg border bg-card p-3 text-center transition-all hover:border-primary hover:bg-muted/40"
                            >
                                <UserCheck className="mb-1.5 h-5 w-5 text-teal-500 transition-transform group-hover:scale-110" />
                                <span className="text-xs font-semibold text-foreground">
                                    Clientes
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                    {metrics.customers_count} registrados
                                </span>
                            </Link>
                        )}

                        {permissions.can_view_billing && (
                            <Link
                                href={billingIndex(company.slug)}
                                className="group flex flex-col items-center justify-center rounded-lg border bg-card p-3 text-center transition-all hover:border-primary hover:bg-muted/40"
                            >
                                <FileCheck2 className="mb-1.5 h-5 w-5 text-purple-500 transition-transform group-hover:scale-110" />
                                <span className="text-xs font-semibold text-foreground">
                                    Facturación
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                    Comprobantes SUNAT
                                </span>
                            </Link>
                        )}

                        {permissions.can_manage_storefront && (
                            <Link
                                href={storefrontIndex(company.slug)}
                                className="group flex flex-col items-center justify-center rounded-lg border bg-card p-3 text-center transition-all hover:border-primary hover:bg-muted/40"
                            >
                                <Globe className="mb-1.5 h-5 w-5 text-sky-600 transition-transform group-hover:scale-110" />
                                <span className="text-xs font-semibold text-foreground">
                                    Tienda API
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                    Integración Web
                                </span>
                            </Link>
                        )}

                        {permissions.can_view_reports && (
                            <Link
                                href={reportsIndex(company.slug)}
                                className="group flex flex-col items-center justify-center rounded-lg border bg-card p-3 text-center transition-all hover:border-primary hover:bg-muted/40"
                            >
                                <BarChart3 className="mb-1.5 h-5 w-5 text-cyan-600 transition-transform group-hover:scale-110" />
                                <span className="text-xs font-semibold text-foreground">
                                    Reportes
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                    Analítica y Cierres
                                </span>
                            </Link>
                        )}

                        {permissions.can_manage_members && (
                            <Link
                                href={membersIndex(company.slug)}
                                className="group flex flex-col items-center justify-center rounded-lg border bg-card p-3 text-center transition-all hover:border-primary hover:bg-muted/40"
                            >
                                <ShieldCheck className="mb-1.5 h-5 w-5 text-indigo-500 transition-transform group-hover:scale-110" />
                                <span className="text-xs font-semibold text-foreground">
                                    Miembros
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                    Accesos y Roles
                                </span>
                            </Link>
                        )}
                    </div>
                </div>

                {/* 2 Columns: Critical Stock Alerts & Recent Sales */}
                <div className="grid gap-6 md:grid-cols-2">
                    {/* Critical Stock Alerts */}
                    <Card className="flex flex-col shadow-xs">
                        <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
                            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                                <AlertTriangle className="h-4 w-4 text-amber-500" />
                                Alertas de Existencias Críticas
                            </CardTitle>
                            {permissions.can_view_inventory && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    asChild
                                    className="h-7 gap-1 text-xs"
                                >
                                    <Link href={inventoryIndex(company.slug)}>
                                        Ver Inventario
                                        <ArrowUpRight className="h-3.5 w-3.5" />
                                    </Link>
                                </Button>
                            )}
                        </CardHeader>

                        <CardContent className="flex-1 pt-3">
                            {critical_stock_alerts.length > 0 ? (
                                <div className="divide-y text-xs">
                                    {critical_stock_alerts.map((item) => (
                                        <div
                                            key={item.id}
                                            className="flex items-center justify-between py-2.5"
                                        >
                                            <div>
                                                <div className="font-semibold text-foreground">
                                                    {item.name}
                                                </div>
                                                <div className="font-mono text-[11px] text-muted-foreground">
                                                    SKU: {item.sku}
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="font-mono font-bold">
                                                    {item.total_stock.toLocaleString(
                                                        currency.locale,
                                                        {
                                                            maximumFractionDigits: 2,
                                                        },
                                                    )}{' '}
                                                    {item.unit_code}
                                                </div>
                                                {item.is_out_of_stock ? (
                                                    <Badge
                                                        variant="destructive"
                                                        className="px-1.5 py-0 text-[10px]"
                                                    >
                                                        Agotado
                                                    </Badge>
                                                ) : (
                                                    <Badge
                                                        variant="outline"
                                                        className="border-amber-300 px-1.5 py-0 text-[10px] text-amber-600 dark:text-amber-400"
                                                    >
                                                        Stock Bajo
                                                    </Badge>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="flex flex-col items-center justify-center gap-2 py-8 text-center text-xs text-muted-foreground">
                                    <CheckCircle2 className="h-8 w-8 text-emerald-500/70" />
                                    <span>
                                        No hay productos con existencias
                                        críticas o agotadas.
                                    </span>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Recent Sales Orders */}
                    <Card className="flex flex-col shadow-xs">
                        <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
                            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                                <Receipt className="h-4 w-4 text-primary" />
                                Últimas Ventas Realizadas
                            </CardTitle>
                            {permissions.can_view_sales && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    asChild
                                    className="h-7 gap-1 text-xs"
                                >
                                    <Link href={salesIndex(company.slug)}>
                                        Ver Historial
                                        <ArrowUpRight className="h-3.5 w-3.5" />
                                    </Link>
                                </Button>
                            )}
                        </CardHeader>

                        <CardContent className="flex-1 pt-3">
                            {recent_sales.length > 0 ? (
                                <div className="divide-y text-xs">
                                    {recent_sales.map((sale) => (
                                        <div
                                            key={sale.id}
                                            className="flex items-center justify-between py-2.5"
                                        >
                                            <div>
                                                <div className="flex items-center gap-1.5 font-mono font-semibold text-foreground">
                                                    <span>
                                                        {sale.order_number}
                                                    </span>
                                                    {sale.source_channel ===
                                                        'storefront_api' && (
                                                        <Badge
                                                            variant="secondary"
                                                            className="px-1.5 py-0 font-sans text-[10px] font-normal"
                                                        >
                                                            Tienda Web
                                                        </Badge>
                                                    )}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {sale.customer_name} •{' '}
                                                    {sale.warehouse_name}
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="font-mono font-bold text-foreground">
                                                    {formatCurrency(
                                                        sale.total_amount,
                                                        currency,
                                                    )}
                                                </div>
                                                <div className="text-[10px] text-muted-foreground">
                                                    {sale.payment_method_label}{' '}
                                                    • {sale.created_at}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="flex flex-col items-center justify-center gap-2 py-8 text-center text-xs text-muted-foreground">
                                    <Store className="h-8 w-8 stroke-1 opacity-50" />
                                    <span>
                                        No se registran ventas recientes en el
                                        sistema.
                                    </span>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                {/* Executive Overview: Locations & Subscription Capacity */}
                <div className="grid gap-6 md:grid-cols-2">
                    {/* Primary Location & Branches Card */}
                    <Card className="shadow-xs">
                        <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
                            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                                <MapPin className="h-4 w-4 text-emerald-600" />
                                Sede Principal y Sucursales
                            </CardTitle>
                            {permissions.can_view_company && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    asChild
                                    className="h-7 gap-1 text-xs"
                                >
                                    <Link
                                        href={companySettingsIndex(
                                            company.slug,
                                        )}
                                    >
                                        Gestionar Sedes
                                        <ArrowUpRight className="h-3.5 w-3.5" />
                                    </Link>
                                </Button>
                            )}
                        </CardHeader>

                        <CardContent className="space-y-3 pt-4 text-xs">
                            <div className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2">
                                <span className="text-muted-foreground">
                                    Sedes activas según plan
                                </span>
                                <span className="font-mono font-semibold text-foreground">
                                    {capacity?.active_locations_count ?? 0} /{' '}
                                    {capacity?.max_branches ?? 'Ilimitadas'}
                                </span>
                            </div>

                            {primary_location ? (
                                <div className="space-y-1.5 rounded-lg border p-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="font-semibold text-foreground">
                                            {primary_location.name}
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            {primary_location.sunat_establishment_code && (
                                                <Badge
                                                    variant="outline"
                                                    className="font-mono text-[10px]"
                                                >
                                                    Estab:{' '}
                                                    {
                                                        primary_location.sunat_establishment_code
                                                    }
                                                </Badge>
                                            )}
                                            <Badge className="bg-emerald-600 text-[10px] text-white hover:bg-emerald-600">
                                                Principal
                                            </Badge>
                                        </div>
                                    </div>
                                    <p className="text-muted-foreground">
                                        {primary_location.address}
                                        {primary_location.district
                                            ? ` • ${primary_location.district}`
                                            : ''}
                                        {primary_location.city_province
                                            ? `, ${primary_location.city_province}`
                                            : ''}
                                    </p>
                                    <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-muted-foreground">
                                        {primary_location.manager_display && (
                                            <span className="flex items-center gap-1">
                                                <UserCheck className="h-3 w-3" />
                                                Encargado:{' '}
                                                <strong className="font-medium text-foreground">
                                                    {
                                                        primary_location.manager_display
                                                    }
                                                </strong>
                                            </span>
                                        )}
                                        {primary_location.phone && (
                                            <span className="flex items-center gap-1">
                                                <Phone className="h-3 w-3" />
                                                {primary_location.phone}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="rounded-lg border border-dashed p-4 text-center text-muted-foreground">
                                    <p>
                                        Aún no se ha definido una sede principal
                                        para esta empresa.
                                    </p>
                                    {permissions.can_view_company && (
                                        <Button
                                            size="sm"
                                            variant="link"
                                            className="mt-1 h-auto p-0 text-xs"
                                            asChild
                                        >
                                            <Link
                                                href={companySettingsIndex(
                                                    company.slug,
                                                )}
                                            >
                                                Configurar Sede Principal
                                            </Link>
                                        </Button>
                                    )}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Subscription & Capacity Card */}
                    <Card className="shadow-xs">
                        <CardHeader className="border-b pb-3">
                            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                                <Building2 className="h-4 w-4 text-primary" />
                                Suscripción, Capacidad y Módulos
                            </CardTitle>
                        </CardHeader>

                        <CardContent className="space-y-2.5 pt-4 text-xs">
                            <div className="flex justify-between border-b py-1">
                                <span className="text-muted-foreground">
                                    Plan Comercial:
                                </span>
                                <span className="font-semibold text-foreground">
                                    {license.plan_name || 'Plan Comercial Base'}
                                </span>
                            </div>

                            <div className="flex justify-between border-b py-1">
                                <span className="text-muted-foreground">
                                    Estado y Vigencia:
                                </span>
                                <div className="flex items-center gap-2">
                                    <span className="text-muted-foreground">
                                        {licenseExpiryFormatted}
                                        {license.days_remaining !== null &&
                                            license.days_remaining !== undefined && (
                                                <>
                                                    {' '}
                                                    ({license.days_remaining}{' '}
                                                    días)
                                                </>
                                            )}
                                    </span>
                                    <Badge
                                        variant="outline"
                                        className="text-[11px] capitalize"
                                    >
                                        {license.status}
                                    </Badge>
                                </div>
                            </div>

                            <div className="flex justify-between border-b py-1">
                                <span className="flex items-center gap-1.5 text-muted-foreground">
                                    <Users className="h-3.5 w-3.5" />
                                    Miembros Activos:
                                </span>
                                <span className="font-mono font-semibold text-foreground">
                                    {capacity?.active_users_count ?? 0} /{' '}
                                    {capacity?.max_users ?? 'Ilimitados'}
                                </span>
                            </div>

                            <div className="pt-1">
                                <span className="mb-1.5 block text-muted-foreground">
                                    Módulos Habilitados en este Entorno:
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                    {license.enabled_modules.length > 0 ? (
                                        license.enabled_modules.map((mod) => (
                                            <Badge
                                                key={mod}
                                                variant="secondary"
                                                className="text-[11px]"
                                            >
                                                {MODULE_LABELS[mod] ?? mod}
                                            </Badge>
                                        ))
                                    ) : (
                                        <span className="text-muted-foreground">
                                            Sin módulos habilitados
                                        </span>
                                    )}
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </>
    );
}
