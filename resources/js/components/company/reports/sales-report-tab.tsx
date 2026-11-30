import {
    AlertTriangle,
    ArrowDownRight,
    ArrowUpRight,
    CreditCard,
    Download,
    Globe,
    Receipt,
    ShoppingBag,
    TrendingUp,
    Users,
    Warehouse,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    formatReportMoney,
    formatReportPercent,
    type ReportCurrencySpec,
    type SalesReportData,
} from './types';

interface SalesReportTabProps {
    report: SalesReportData;
    currency: ReportCurrencySpec;
    exportUrl: string;
}

export function SalesReportTab({
    report,
    currency,
    exportUrl,
}: SalesReportTabProps) {
    const {
        summary,
        daily_trend,
        by_payment_method,
        by_channel,
        by_warehouse,
        top_customers,
    } = report;

    const maxDailyAmount = Math.max(
        1,
        ...daily_trend.map((item) => item.total_amount),
    );

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-base font-semibold">
                        Resumen Ejecutivo de Ventas
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        Órdenes confirmadas y completadas en el rango elegido, con
                        comparativa automática contra el período anterior.
                    </p>
                </div>
                <Button variant="outline" size="sm" asChild className="print:hidden">
                    <a href={exportUrl}>
                        <Download className="mr-1.5 h-3.5 w-3.5" />
                        Exportar CSV Ventas
                    </a>
                </Button>
            </div>

            {/* KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Ventas Brutas del Período
                        </CardTitle>
                        <TrendingUp className="h-4 w-4 text-primary" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {formatReportMoney(summary.gross_sales, currency)}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                            {summary.growth_percent !== null ? (
                                <Badge
                                    variant="outline"
                                    className={
                                        summary.growth_percent >= 0
                                            ? 'border-emerald-200 bg-emerald-500/10 text-emerald-700'
                                            : 'border-rose-200 bg-rose-500/10 text-rose-700'
                                    }
                                >
                                    {summary.growth_percent >= 0 ? (
                                        <ArrowUpRight className="mr-0.5 h-3 w-3" />
                                    ) : (
                                        <ArrowDownRight className="mr-0.5 h-3 w-3" />
                                    )}
                                    {summary.growth_percent >= 0 ? '+' : ''}
                                    {summary.growth_percent.toFixed(1)}%
                                </Badge>
                            ) : (
                                <span className="text-muted-foreground">
                                    Sin base previa
                                </span>
                            )}
                            <span className="text-muted-foreground">
                                Ant:{' '}
                                {formatReportMoney(
                                    summary.previous_period_sales,
                                    currency,
                                )}
                            </span>
                        </div>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Ticket Promedio y Pedidos
                        </CardTitle>
                        <ShoppingBag className="h-4 w-4 text-emerald-600" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {formatReportMoney(summary.average_ticket, currency)}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {summary.orders_count} orden(es) válidas en el período
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Base Imponible e IGV
                        </CardTitle>
                        <Receipt className="h-4 w-4 text-blue-600" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {formatReportMoney(summary.net_subtotal, currency)}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            IGV recaudado:{' '}
                            <strong className="text-foreground">
                                {formatReportMoney(
                                    summary.tax_collected,
                                    currency,
                                )}
                            </strong>
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Descuentos y Anulaciones
                        </CardTitle>
                        <AlertTriangle className="h-4 w-4 text-amber-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {formatReportMoney(summary.discounts_total, currency)}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {summary.cancelled_count} anulada(s) (
                            {formatReportMoney(summary.cancelled_total, currency)})
                        </p>
                    </CardContent>
                </Card>
            </div>

            {summary.sales_notes_count > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    <span>
                        Existen{' '}
                        <strong>{summary.sales_notes_count} Nota(s) de Venta</strong>{' '}
                        emitidas pendientes de formalización fiscal por un total de{' '}
                        <strong>
                            {formatReportMoney(summary.sales_notes_total, currency)}
                        </strong>
                        . No se suman hasta emitir boleta/factura o contabilizarlas.
                    </span>
                </div>
            )}

            {/* Daily Trend Chart */}
            <Card className="shadow-xs">
                <CardHeader className="border-b pb-3">
                    <CardTitle className="text-sm font-semibold">
                        Evolución Diaria de Ventas
                    </CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                    {daily_trend.length === 0 ? (
                        <div className="py-10 text-center text-xs text-muted-foreground">
                            No se registraron ventas válidas en el rango seleccionado.
                        </div>
                    ) : (
                        <div className="overflow-x-auto pb-2">
                            <div className="flex h-52 min-w-[420px] items-end gap-2 border-b px-2 pt-6">
                                {daily_trend.map((day) => {
                                    const heightPct = Math.max(
                                        6,
                                        Math.round(
                                            (day.total_amount / maxDailyAmount) *
                                                100,
                                        ),
                                    );

                                    return (
                                        <div
                                            key={day.date}
                                            className="group flex flex-1 flex-col items-center justify-end gap-1.5"
                                            title={`${day.date}: ${formatReportMoney(day.total_amount, currency)} (${day.orders_count} pedidos)`}
                                        >
                                            <span className="text-[10px] font-medium text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
                                                {formatReportMoney(
                                                    day.total_amount,
                                                    currency,
                                                )}
                                            </span>
                                            <div
                                                className="w-full max-w-[36px] rounded-t-md bg-primary/80 transition-all group-hover:bg-primary"
                                                style={{ height: `${heightPct}%` }}
                                            />
                                            <span className="text-[10px] text-muted-foreground">
                                                {day.label}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Distribution Cards */}
            <div className="grid gap-6 lg:grid-cols-3">
                <Card className="shadow-xs">
                    <CardHeader className="border-b pb-3">
                        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                            <CreditCard className="h-4 w-4 text-primary" />
                            Por Método de Pago
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-4 text-xs">
                        {by_payment_method.length === 0 ? (
                            <p className="text-muted-foreground">Sin datos.</p>
                        ) : (
                            by_payment_method.map((item) => (
                                <div key={item.method} className="space-y-1">
                                    <div className="flex justify-between gap-2">
                                        <span className="font-medium">
                                            {item.label} ({item.orders_count})
                                        </span>
                                        <span className="font-mono font-semibold">
                                            {formatReportMoney(
                                                item.total_amount,
                                                currency,
                                            )}
                                        </span>
                                    </div>
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                                        <div
                                            className="h-full rounded-full bg-primary"
                                            style={{
                                                width: `${Math.min(100, item.share_percent)}%`,
                                            }}
                                        />
                                    </div>
                                    <div className="text-right text-[11px] text-muted-foreground">
                                        {formatReportPercent(item.share_percent)}
                                    </div>
                                </div>
                            ))
                        )}
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="border-b pb-3">
                        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                            <Globe className="h-4 w-4 text-cyan-600" />
                            Por Canal Comercial
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-4 text-xs">
                        {by_channel.length === 0 ? (
                            <p className="text-muted-foreground">Sin datos.</p>
                        ) : (
                            by_channel.map((item) => (
                                <div key={item.channel} className="space-y-1">
                                    <div className="flex justify-between gap-2">
                                        <span className="font-medium">
                                            {item.label} ({item.orders_count})
                                        </span>
                                        <span className="font-mono font-semibold">
                                            {formatReportMoney(
                                                item.total_amount,
                                                currency,
                                            )}
                                        </span>
                                    </div>
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                                        <div
                                            className="h-full rounded-full bg-cyan-600"
                                            style={{
                                                width: `${Math.min(100, item.share_percent)}%`,
                                            }}
                                        />
                                    </div>
                                    <div className="text-right text-[11px] text-muted-foreground">
                                        {formatReportPercent(item.share_percent)}
                                    </div>
                                </div>
                            ))
                        )}
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="border-b pb-3">
                        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                            <Warehouse className="h-4 w-4 text-amber-600" />
                            Por Almacén / Sede
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-4 text-xs">
                        {by_warehouse.length === 0 ? (
                            <p className="text-muted-foreground">Sin datos.</p>
                        ) : (
                            by_warehouse.map((item) => (
                                <div key={item.warehouse_id} className="space-y-1">
                                    <div className="flex justify-between gap-2">
                                        <span className="font-medium">
                                            {item.warehouse_name} (
                                            {item.orders_count})
                                        </span>
                                        <span className="font-mono font-semibold">
                                            {formatReportMoney(
                                                item.total_amount,
                                                currency,
                                            )}
                                        </span>
                                    </div>
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                                        <div
                                            className="h-full rounded-full bg-amber-500"
                                            style={{
                                                width: `${Math.min(100, item.share_percent)}%`,
                                            }}
                                        />
                                    </div>
                                    <div className="text-right text-[11px] text-muted-foreground">
                                        {formatReportPercent(item.share_percent)}
                                    </div>
                                </div>
                            ))
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Top Customers */}
            <Card className="shadow-xs">
                <CardHeader className="border-b pb-3">
                    <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                        <Users className="h-4 w-4 text-teal-600" />
                        Top 10 Clientes del Período
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    {top_customers.length === 0 ? (
                        <div className="p-6 text-center text-xs text-muted-foreground">
                            No hay clientes registrados en las órdenes del rango.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b bg-muted/40 text-muted-foreground">
                                    <tr>
                                        <th className="px-4 py-2.5 font-medium">
                                            Cliente
                                        </th>
                                        <th className="px-4 py-2.5 font-medium">
                                            Documento
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Órdenes
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Total Comprado
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {top_customers.map((customer, index) => (
                                        <tr
                                            key={`${customer.customer_id ?? 'anon'}-${index}`}
                                            className="hover:bg-muted/20"
                                        >
                                            <td className="px-4 py-2.5 font-medium">
                                                {customer.customer_name}
                                            </td>
                                            <td className="px-4 py-2.5 font-mono text-muted-foreground">
                                                {customer.document_number ?? '—'}
                                            </td>
                                            <td className="px-4 py-2.5 text-right">
                                                {customer.orders_count}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono font-semibold">
                                                {formatReportMoney(
                                                    customer.total_amount,
                                                    currency,
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
