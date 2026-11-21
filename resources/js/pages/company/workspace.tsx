import { Head, Link } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { dashboard } from '@/routes';
import {
    Building2,
    Coins,
    DollarSign,
    Boxes,
    AlertTriangle,
    ShoppingCart,
    Package,
    Warehouse,
    UserCheck,
    ShieldCheck,
    ArrowUpRight,
    Store,
    CheckCircle2,
    AlertCircle,
    Receipt,
} from 'lucide-react';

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
    created_at: string;
}

interface WorkspaceProps {
    company: {
        legal_name: string;
        trade_name?: string | null;
        slug: string;
        tax_id?: string | null;
        tax_id_type?: string | null;
    };
    license: {
        status: string;
        is_read_only: boolean;
        plan_name?: string | null;
        enabled_modules: string[];
    };
    is_database_provisioned: boolean;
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
        can_manage_products: boolean;
        can_view_catalog: boolean;
        can_adjust_stock: boolean;
        can_view_inventory: boolean;
        can_create_sale: boolean;
        can_view_sales: boolean;
        can_manage_customers: boolean;
        can_view_customers: boolean;
        can_manage_members: boolean;
    };
    effective_permissions: string[];
}

export default function Workspace({
    company,
    license,
    is_database_provisioned,
    database_status,
    metrics,
    critical_stock_alerts,
    recent_sales,
    permissions,
    effective_permissions,
}: WorkspaceProps) {
    return (
        <>
            <Head title={`Centro de Mando - ${company.legal_name}`} />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-2xl font-bold tracking-tight">
                                {company.legal_name}
                            </h1>
                            <Badge
                                variant="outline"
                                className="font-mono text-xs"
                            >
                                Gestión Comercial
                            </Badge>
                            {license.is_read_only && (
                                <Badge
                                    variant="destructive"
                                    className="text-xs"
                                >
                                    Solo Lectura
                                </Badge>
                            )}
                        </div>
                        <p className="mt-0.5 flex items-center gap-2 text-sm text-muted-foreground">
                            <Building2 className="h-3.5 w-3.5" />
                            {company.trade_name
                                ? `${company.trade_name} • `
                                : ''}
                            {company.tax_id_type && company.tax_id
                                ? `${company.tax_id_type}: ${company.tax_id} • `
                                : ''}
                            <span className="font-mono">{company.slug}</span>
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" asChild>
                            <Link href={dashboard()}>Cambiar de Empresa</Link>
                        </Button>
                        {permissions.can_create_sale &&
                            !license.is_read_only &&
                            is_database_provisioned && (
                                <Button
                                    size="sm"
                                    className="gap-1.5 shadow-xs"
                                    asChild
                                >
                                    <Link href={`/app/${company.slug}/sales`}>
                                        <Store className="h-4 w-4" />
                                        Terminal POS
                                    </Link>
                                </Button>
                            )}
                    </div>
                </div>

                {/* Notifications & Grace Period Alerts */}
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
                                S/{' '}
                                {metrics.today_sales_total.toLocaleString(
                                    'es-PE',
                                    {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2,
                                    },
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
                                S/{' '}
                                {metrics.month_sales_total.toLocaleString(
                                    'es-PE',
                                    {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2,
                                    },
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
                                S/{' '}
                                {metrics.inventory_valuation.toLocaleString(
                                    'es-PE',
                                    {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2,
                                    },
                                )}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {metrics.total_stock_units.toLocaleString(
                                    'es-PE',
                                    { maximumFractionDigits: 2 },
                                )}{' '}
                                unidades físicas registradas
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className={`transition-colors hover:border-primary/50 ${metrics.low_stock_count > 0 ? 'border-amber-400/50 bg-amber-50/10' : ''}`}
                    >
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Alertas de Stock
                            </CardTitle>
                            <AlertTriangle
                                className={`h-4 w-4 ${metrics.low_stock_count > 0 ? 'text-amber-500' : 'text-muted-foreground'}`}
                            />
                        </CardHeader>
                        <CardContent>
                            <div
                                className={`text-2xl font-bold ${metrics.low_stock_count > 0 ? 'text-amber-600 dark:text-amber-400' : ''}`}
                            >
                                {metrics.low_stock_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {metrics.out_of_stock_count > 0
                                    ? `${metrics.out_of_stock_count} productos agotados`
                                    : 'Sin productos en nivel crítico'}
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

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                        {permissions.can_create_sale && (
                            <Link
                                href={`/app/${company.slug}/sales`}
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

                        {permissions.can_adjust_stock && (
                            <Link
                                href={`/app/${company.slug}/inventory`}
                                className="group flex flex-col items-center justify-center rounded-lg border bg-card p-3 text-center transition-all hover:border-primary hover:bg-muted/40"
                            >
                                <Boxes className="mb-1.5 h-5 w-5 text-amber-500 transition-transform group-hover:scale-110" />
                                <span className="text-xs font-semibold text-foreground">
                                    Ajustar Stock
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                    Kardex & Sedes
                                </span>
                            </Link>
                        )}

                        {permissions.can_view_catalog && (
                            <Link
                                href={`/app/${company.slug}/catalog`}
                                className="group flex flex-col items-center justify-center rounded-lg border bg-card p-3 text-center transition-all hover:border-primary hover:bg-muted/40"
                            >
                                <Package className="mb-1.5 h-5 w-5 text-blue-500 transition-transform group-hover:scale-110" />
                                <span className="text-xs font-semibold text-foreground">
                                    Catálogo
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                    Productos y Precios
                                </span>
                            </Link>
                        )}

                        {permissions.can_view_customers && (
                            <Link
                                href={`/app/${company.slug}/customers`}
                                className="group flex flex-col items-center justify-center rounded-lg border bg-card p-3 text-center transition-all hover:border-primary hover:bg-muted/40"
                            >
                                <UserCheck className="mb-1.5 h-5 w-5 text-emerald-500 transition-transform group-hover:scale-110" />
                                <span className="text-xs font-semibold text-foreground">
                                    Clientes
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                    Cartera Comercial
                                </span>
                            </Link>
                        )}

                        {permissions.can_view_inventory && (
                            <Link
                                href={`/app/${company.slug}/inventory`}
                                className="group flex flex-col items-center justify-center rounded-lg border bg-card p-3 text-center transition-all hover:border-primary hover:bg-muted/40"
                            >
                                <Warehouse className="mb-1.5 h-5 w-5 text-purple-500 transition-transform group-hover:scale-110" />
                                <span className="text-xs font-semibold text-foreground">
                                    Almacenes
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                    Control Multisede
                                </span>
                            </Link>
                        )}

                        {permissions.can_manage_members && (
                            <Link
                                href={`/app/${company.slug}/members`}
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
                                    <Link
                                        href={`/app/${company.slug}/inventory`}
                                    >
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
                                                        'es-PE',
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
                                    <Link href={`/app/${company.slug}/sales`}>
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
                                                <div className="font-mono font-semibold text-foreground">
                                                    {sale.order_number}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {sale.customer_name} •{' '}
                                                    {sale.warehouse_name}
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="font-mono font-bold text-foreground">
                                                    S/{' '}
                                                    {sale.total_amount.toFixed(
                                                        2,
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

                {/* Technical Subscription & Contract Details */}
                <div className="grid gap-6 md:grid-cols-2">
                    <div className="rounded-xl border bg-card p-5 text-card-foreground shadow-xs">
                        <h2 className="mb-2 flex items-center gap-2 text-base font-semibold">
                            <Building2 className="h-4 w-4 text-primary" />
                            Estado de Suscripción y Licencia
                        </h2>
                        <div className="space-y-2 text-xs">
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
                                    Estado de Licencia:
                                </span>
                                <Badge
                                    variant="outline"
                                    className="text-[11px] capitalize"
                                >
                                    {license.status}
                                </Badge>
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
                                                className="font-mono text-[11px]"
                                            >
                                                {mod}
                                            </Badge>
                                        ))
                                    ) : (
                                        <span className="text-muted-foreground">
                                            Sin módulos habilitados
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="rounded-xl border bg-card p-5 text-card-foreground shadow-xs">
                        <h2 className="mb-2 flex items-center gap-2 text-base font-semibold">
                            <ShieldCheck className="h-4 w-4 text-primary" />
                            Permisos Efectivos Asignados
                        </h2>
                        <p className="mb-2 text-[11px] text-muted-foreground">
                            Permisos concedidos por sus roles activos en esta
                            empresa y amparados por la licencia.
                        </p>
                        <div className="max-h-40 space-y-1 overflow-y-auto pr-1 text-[11px]">
                            {effective_permissions.length > 0 ? (
                                effective_permissions.map((perm) => (
                                    <div
                                        key={perm}
                                        className="rounded bg-muted/50 px-2 py-0.5 font-mono text-muted-foreground"
                                    >
                                        {perm}
                                    </div>
                                ))
                            ) : (
                                <p className="text-xs text-muted-foreground">
                                    No dispone de permisos activos en esta
                                    empresa.
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
