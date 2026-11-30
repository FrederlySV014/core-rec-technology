import {
    AlertTriangle,
    Calculator,
    DollarSign,
    Download,
    Layers,
    Percent,
    TrendingUp,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    formatReportMoney,
    formatReportPercent,
    formatReportQty,
    type ProfitabilityReportData,
    type ReportCurrencySpec,
} from './types';

interface ProfitabilityReportTabProps {
    report: ProfitabilityReportData;
    currency: ReportCurrencySpec;
    exportUrl: string;
}

export function ProfitabilityReportTab({
    report,
    currency,
    exportUrl,
}: ProfitabilityReportTabProps) {
    const { summary, top_products, by_category } = report;

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-base font-semibold">
                        Rentabilidad Comercial y Margen Bruto
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        Calculada sobre ingreso neto (sin IGV) frente al costo
                        unitario configurado en cada producto del catálogo.
                    </p>
                </div>
                <Button variant="outline" size="sm" asChild className="print:hidden">
                    <a href={exportUrl}>
                        <Download className="mr-1.5 h-3.5 w-3.5" />
                        Exportar CSV Rentabilidad
                    </a>
                </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Ingreso Neto (Sin IGV)
                        </CardTitle>
                        <DollarSign className="h-4 w-4 text-primary" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {formatReportMoney(summary.net_revenue, currency)}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {formatReportQty(summary.units_sold)} unidades vendidas
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Costo Estimado (COGS)
                        </CardTitle>
                        <Calculator className="h-4 w-4 text-slate-600" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {formatReportMoney(summary.estimated_cost, currency)}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Facturado con IGV:{' '}
                            {formatReportMoney(summary.total_billed, currency)}
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Utilidad Bruta Estimada
                        </CardTitle>
                        <TrendingUp className="h-4 w-4 text-emerald-600" />
                    </CardHeader>
                    <CardContent>
                        <div
                            className={`text-2xl font-bold ${summary.gross_profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}
                        >
                            {formatReportMoney(summary.gross_profit, currency)}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Ingreso neto menos costo directo
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Margen Bruto Promedio
                        </CardTitle>
                        <Percent className="h-4 w-4 text-indigo-600" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {formatReportPercent(summary.margin_percent)}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Sobre ventas netas de impuestos
                        </p>
                    </CardContent>
                </Card>
            </div>

            {summary.products_without_cost_count > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                        Hay{' '}
                        <strong>
                            {summary.products_without_cost_count} producto(s)
                        </strong>{' '}
                        vendidos en este período sin costo unitario registrado (costo
                        = 0). Completa su costo en el Catálogo para evitar márgenes
                        sobreestimados al 100%.
                    </span>
                </div>
            )}

            {/* Category Profitability */}
            <Card className="shadow-xs">
                <CardHeader className="border-b pb-3">
                    <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                        <Layers className="h-4 w-4 text-primary" />
                        Rentabilidad por Categoría
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 pt-4 text-xs">
                    {by_category.length === 0 ? (
                        <p className="text-muted-foreground">
                            Sin ventas en categorías para el rango elegido.
                        </p>
                    ) : (
                        by_category.map((category) => (
                            <div
                                key={category.category_name}
                                className="space-y-1.5 rounded-lg border p-3"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <span className="font-semibold">
                                            {category.category_name}
                                        </span>
                                        <span className="ml-2 text-muted-foreground">
                                            ({formatReportQty(category.units_sold)}{' '}
                                            unid.)
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3 font-mono">
                                        <span>
                                            Neto:{' '}
                                            {formatReportMoney(
                                                category.net_revenue,
                                                currency,
                                            )}
                                        </span>
                                        <span className="font-semibold text-emerald-600">
                                            Utilidad:{' '}
                                            {formatReportMoney(
                                                category.gross_profit,
                                                currency,
                                            )}
                                        </span>
                                        <Badge variant="secondary">
                                            {formatReportPercent(
                                                category.margin_percent,
                                            )}
                                        </Badge>
                                    </div>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                    <div
                                        className="h-full rounded-full bg-emerald-500"
                                        style={{
                                            width: `${Math.max(0, Math.min(100, category.margin_percent))}%`,
                                        }}
                                    />
                                </div>
                            </div>
                        ))
                    )}
                </CardContent>
            </Card>

            {/* Top Products Table */}
            <Card className="shadow-xs">
                <CardHeader className="border-b pb-3">
                    <CardTitle className="text-sm font-semibold">
                        Top 15 Productos por Ingreso Neto
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    {top_products.length === 0 ? (
                        <div className="p-6 text-center text-xs text-muted-foreground">
                            Sin movimientos de venta de productos en el período.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b bg-muted/40 text-muted-foreground">
                                    <tr>
                                        <th className="px-4 py-2.5 font-medium">
                                            SKU
                                        </th>
                                        <th className="px-4 py-2.5 font-medium">
                                            Producto
                                        </th>
                                        <th className="px-4 py-2.5 font-medium">
                                            Categoría
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Cant.
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Venta Neta
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Costo Est.
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Utilidad
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Margen
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {top_products.map((product) => (
                                        <tr
                                            key={product.product_id}
                                            className="hover:bg-muted/20"
                                        >
                                            <td className="px-4 py-2.5 font-mono text-muted-foreground">
                                                {product.sku}
                                            </td>
                                            <td className="px-4 py-2.5 font-medium">
                                                {product.name}
                                                {!product.has_cost_price && (
                                                    <Badge
                                                        variant="outline"
                                                        className="ml-2 border-amber-300 text-[10px] text-amber-700"
                                                    >
                                                        Sin costo
                                                    </Badge>
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5 text-muted-foreground">
                                                {product.category_name}
                                            </td>
                                            <td className="px-4 py-2.5 text-right">
                                                {formatReportQty(
                                                    product.units_sold,
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono">
                                                {formatReportMoney(
                                                    product.net_revenue,
                                                    currency,
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono text-muted-foreground">
                                                {formatReportMoney(
                                                    product.estimated_cost,
                                                    currency,
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-600">
                                                {formatReportMoney(
                                                    product.gross_profit,
                                                    currency,
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5 text-right">
                                                <Badge
                                                    variant="outline"
                                                    className={
                                                        product.margin_percent >= 25
                                                            ? 'border-emerald-200 bg-emerald-500/10 text-emerald-700'
                                                            : product.margin_percent >=
                                                                10
                                                              ? 'border-blue-200 bg-blue-500/10 text-blue-700'
                                                              : 'border-rose-200 bg-rose-500/10 text-rose-700'
                                                    }
                                                >
                                                    {formatReportPercent(
                                                        product.margin_percent,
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
