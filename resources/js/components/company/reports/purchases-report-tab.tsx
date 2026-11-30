import {
    CheckCircle2,
    Clock,
    Download,
    Receipt,
    Scale,
    Truck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    formatReportMoney,
    formatReportPercent,
    type PurchasesReportData,
    type ReportCurrencySpec,
} from './types';

interface PurchasesReportTabProps {
    report: PurchasesReportData;
    currency: ReportCurrencySpec;
    exportUrl: string;
}

export function PurchasesReportTab({
    report,
    currency,
    exportUrl,
}: PurchasesReportTabProps) {
    const { summary, by_supplier, by_status } = report;

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-base font-semibold">
                        Compras a Proveedores y Crédito Fiscal
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        Órdenes de compra válidas (excluye anuladas), IGV Crédito
                        Fiscal y comparativa de balance comercial frente a ventas.
                    </p>
                </div>
                <Button variant="outline" size="sm" asChild className="print:hidden">
                    <a href={exportUrl}>
                        <Download className="mr-1.5 h-3.5 w-3.5" />
                        Exportar CSV Compras
                    </a>
                </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Total Compras del Período
                        </CardTitle>
                        <Truck className="h-4 w-4 text-orange-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {formatReportMoney(summary.total_spent, currency)}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {summary.orders_count} orden(es) · Base:{' '}
                            {formatReportMoney(summary.subtotal, currency)}
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            IGV Crédito Fiscal
                        </CardTitle>
                        <Receipt className="h-4 w-4 text-blue-600" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {formatReportMoney(summary.tax_amount, currency)}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Impuesto sustentado en órdenes activas
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Cumplimiento de Recepción
                        </CardTitle>
                        <Clock className="h-4 w-4 text-amber-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {summary.received_count} recibidas
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {summary.pending_count} pendiente(s) ·{' '}
                            {summary.cancelled_count} anulada(s)
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Balance Ventas − Compras
                        </CardTitle>
                        <Scale className="h-4 w-4 text-emerald-600" />
                    </CardHeader>
                    <CardContent>
                        <div
                            className={`text-2xl font-bold ${summary.net_cashflow_vs_sales >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}
                        >
                            {formatReportMoney(
                                summary.net_cashflow_vs_sales,
                                currency,
                            )}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Flujo bruto comercial del período
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* By Status */}
            <Card className="shadow-xs">
                <CardHeader className="border-b pb-3">
                    <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                        <CheckCircle2 className="h-4 w-4 text-primary" />
                        Órdenes por Estado
                    </CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                    {by_status.length === 0 ? (
                        <p className="text-center text-xs text-muted-foreground">
                            Sin órdenes de compra en el rango seleccionado.
                        </p>
                    ) : (
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                            {by_status.map((item) => (
                                <div
                                    key={item.status}
                                    className="rounded-lg border p-3 text-xs"
                                >
                                    <div className="flex items-center justify-between">
                                        <Badge variant="outline">
                                            {item.label}
                                        </Badge>
                                        <span className="font-semibold">
                                            {item.orders_count}
                                        </span>
                                    </div>
                                    <p className="mt-2 font-mono text-sm font-semibold">
                                        {formatReportMoney(
                                            item.total_amount,
                                            currency,
                                        )}
                                    </p>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Top Suppliers */}
            <Card className="shadow-xs">
                <CardHeader className="border-b pb-3">
                    <CardTitle className="text-sm font-semibold">
                        Top 10 Proveedores por Monto de Compra
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    {by_supplier.length === 0 ? (
                        <div className="p-6 text-center text-xs text-muted-foreground">
                            No hay compras activas registradas en el período.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b bg-muted/40 text-muted-foreground">
                                    <tr>
                                        <th className="px-4 py-2.5 font-medium">
                                            Proveedor
                                        </th>
                                        <th className="px-4 py-2.5 font-medium">
                                            RUC / Doc.
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Órdenes
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Total Comprado
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Participación
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {by_supplier.map((supplier) => (
                                        <tr
                                            key={supplier.supplier_id}
                                            className="hover:bg-muted/20"
                                        >
                                            <td className="px-4 py-2.5 font-medium">
                                                {supplier.supplier_name}
                                            </td>
                                            <td className="px-4 py-2.5 font-mono text-muted-foreground">
                                                {supplier.document_number ?? '—'}
                                            </td>
                                            <td className="px-4 py-2.5 text-right">
                                                {supplier.orders_count}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono font-semibold">
                                                {formatReportMoney(
                                                    supplier.total_amount,
                                                    currency,
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5 text-right">
                                                <Badge variant="secondary">
                                                    {formatReportPercent(
                                                        supplier.share_percent,
                                                    )}
                                                </Badge>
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
