import {
    AlertTriangle,
    ArrowDownCircle,
    ArrowUpCircle,
    Boxes,
    Download,
    Package,
    RefreshCw,
    Warehouse,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    formatReportMoney,
    formatReportPercent,
    formatReportQty,
    type InventoryReportData,
    type ReportCurrencySpec,
} from './types';

interface InventoryReportTabProps {
    report: InventoryReportData;
    currency: ReportCurrencySpec;
    valuationExportUrl: string;
    movementsExportUrl: string;
}

const ALERT_BADGES: Record<
    InventoryReportData['stock_rotation'][number]['alert_status'],
    { label: string; className: string }
> = {
    healthy: {
        label: 'Saludable',
        className: 'border-emerald-200 bg-emerald-500/10 text-emerald-700',
    },
    low_stock: {
        label: 'Stock Bajo',
        className: 'border-amber-200 bg-amber-500/10 text-amber-700',
    },
    out_of_stock: {
        label: 'Agotado',
        className: 'border-rose-200 bg-rose-500/10 text-rose-700',
    },
    overstock: {
        label: 'Sobrestock',
        className: 'border-indigo-200 bg-indigo-500/10 text-indigo-700',
    },
};

export function InventoryReportTab({
    report,
    currency,
    valuationExportUrl,
    movementsExportUrl,
}: InventoryReportTabProps) {
    const { summary, by_warehouse, by_category, movements_by_type, stock_rotation } =
        report;

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-base font-semibold">
                        Valorización, Kardex y Rotación de Inventario
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        Existencias físicas valorizadas al costo, flujo Kardex del
                        período y cobertura estimada de días de inventario.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2 print:hidden">
                    <Button variant="outline" size="sm" asChild>
                        <a href={valuationExportUrl}>
                            <Download className="mr-1.5 h-3.5 w-3.5" />
                            Exportar CSV Valorización
                        </a>
                    </Button>
                    <Button variant="outline" size="sm" asChild>
                        <a href={movementsExportUrl}>
                            <Download className="mr-1.5 h-3.5 w-3.5" />
                            Exportar CSV Movimientos Kardex
                        </a>
                    </Button>
                </div>
            </div>

            {/* KPIs */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Valorización Total al Costo
                        </CardTitle>
                        <Boxes className="h-4 w-4 text-primary" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {formatReportMoney(summary.total_valuation, currency)}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Capital inmovilizado en productos físicos
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Unidades y SKUs Activos
                        </CardTitle>
                        <Package className="h-4 w-4 text-blue-600" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {formatReportQty(summary.total_units)}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {summary.total_skus} SKUs físicos con registro de stock
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Alertas de Reposición
                        </CardTitle>
                        <AlertTriangle className="h-4 w-4 text-amber-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {summary.low_stock_skus + summary.out_of_stock_skus}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {summary.out_of_stock_skus} sin stock ·{' '}
                            {summary.low_stock_skus} stock bajo ·{' '}
                            {summary.overstock_skus} sobrestock
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Flujo Kardex en el Período
                        </CardTitle>
                        <RefreshCw className="h-4 w-4 text-emerald-600" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {summary.movements_in_period} mov.
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            +{formatReportQty(summary.units_in_period)} ent. / -
                            {formatReportQty(summary.units_out_period)} sal.
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Warehouses & Categories Valuation */}
            <div className="grid gap-6 lg:grid-cols-2">
                <Card className="shadow-xs">
                    <CardHeader className="border-b pb-3">
                        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                            <Warehouse className="h-4 w-4 text-amber-600" />
                            Valorización por Almacén
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-4 text-xs">
                        {by_warehouse.length === 0 ? (
                            <p className="text-muted-foreground">
                                Sin registros de stock en almacenes.
                            </p>
                        ) : (
                            by_warehouse.map((warehouse) => (
                                <div
                                    key={warehouse.warehouse_id}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                                >
                                    <div>
                                        <p className="font-semibold">
                                            {warehouse.warehouse_name}
                                        </p>
                                        <p className="text-muted-foreground">
                                            {warehouse.skus_count} SKUs ·{' '}
                                            {formatReportQty(
                                                warehouse.total_units,
                                            )}{' '}
                                            unid.
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="font-mono font-semibold">
                                            {formatReportMoney(
                                                warehouse.valuation,
                                                currency,
                                            )}
                                        </p>
                                        <p className="text-[11px] text-muted-foreground">
                                            {warehouse.out_of_stock_count} agot. /{' '}
                                            {warehouse.low_stock_count} bajo mín.
                                        </p>
                                    </div>
                                </div>
                            ))
                        )}
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="border-b pb-3">
                        <CardTitle className="text-sm font-semibold">
                            Distribución de Capital por Categoría
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-4 text-xs">
                        {by_category.length === 0 ? (
                            <p className="text-muted-foreground">
                                Sin categorías valorizadas.
                            </p>
                        ) : (
                            by_category.map((category) => (
                                <div
                                    key={category.category_name}
                                    className="space-y-1"
                                >
                                    <div className="flex justify-between gap-2">
                                        <span className="font-medium">
                                            {category.category_name} (
                                            {category.skus_count} SKUs)
                                        </span>
                                        <span className="font-mono font-semibold">
                                            {formatReportMoney(
                                                category.valuation,
                                                currency,
                                            )}
                                        </span>
                                    </div>
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                                        <div
                                            className="h-full rounded-full bg-primary"
                                            style={{
                                                width: `${Math.min(100, category.share_percent)}%`,
                                            }}
                                        />
                                    </div>
                                    <div className="flex justify-between text-[11px] text-muted-foreground">
                                        <span>
                                            {formatReportQty(category.total_units)}{' '}
                                            unidades
                                        </span>
                                        <span>
                                            {formatReportPercent(
                                                category.share_percent,
                                            )}
                                        </span>
                                    </div>
                                </div>
                            ))
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Kardex Movement Types */}
            <Card className="shadow-xs">
                <CardHeader className="border-b pb-3">
                    <CardTitle className="text-sm font-semibold">
                        Resumen de Movimientos Kardex por Tipo
                    </CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                    {movements_by_type.length === 0 ? (
                        <p className="text-center text-xs text-muted-foreground">
                            No se registraron movimientos Kardex en el rango
                            seleccionado.
                        </p>
                    ) : (
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {movements_by_type.map((mov) => (
                                <div
                                    key={mov.type}
                                    className="flex items-center justify-between rounded-lg border p-3 text-xs"
                                >
                                    <div className="flex items-center gap-2">
                                        {mov.direction === 'in' ? (
                                            <ArrowUpCircle className="h-4 w-4 text-emerald-600" />
                                        ) : (
                                            <ArrowDownCircle className="h-4 w-4 text-rose-600" />
                                        )}
                                        <div>
                                            <p className="font-medium">
                                                {mov.label}
                                            </p>
                                            <p className="text-muted-foreground">
                                                {mov.movements_count} movimiento(s)
                                            </p>
                                        </div>
                                    </div>
                                    <span className="font-mono font-semibold">
                                        {mov.direction === 'in' ? '+' : '-'}
                                        {formatReportQty(mov.total_quantity)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Stock Rotation & Days of Inventory */}
            <Card className="shadow-xs">
                <CardHeader className="border-b pb-3">
                    <CardTitle className="text-sm font-semibold">
                        Rotación de Existencias y Días de Inventario (Top 25 por
                        Valor)
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    {stock_rotation.length === 0 ? (
                        <div className="p-6 text-center text-xs text-muted-foreground">
                            No hay productos físicos con stock registrado.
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
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Stock
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Valorización
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Vendidas
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Cobertura
                                        </th>
                                        <th className="px-4 py-2.5 font-medium">
                                            Estado
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {stock_rotation.map((item) => {
                                        const alert =
                                            ALERT_BADGES[item.alert_status];

                                        return (
                                            <tr
                                                key={item.product_id}
                                                className="hover:bg-muted/20"
                                            >
                                                <td className="px-4 py-2.5 font-mono text-muted-foreground">
                                                    {item.sku}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="font-medium">
                                                        {item.name}
                                                    </div>
                                                    <div className="text-[11px] text-muted-foreground">
                                                        {item.category_name}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-mono">
                                                    {formatReportQty(
                                                        item.current_stock,
                                                    )}{' '}
                                                    <span className="text-muted-foreground">
                                                        {item.unit_code}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-mono font-semibold">
                                                    {formatReportMoney(
                                                        item.valuation,
                                                        currency,
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-mono">
                                                    {formatReportQty(
                                                        item.units_sold_period,
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-mono">
                                                    {item.days_of_inventory !==
                                                    null ? (
                                                        `${item.days_of_inventory.toFixed(1)} días`
                                                    ) : item.is_slow_moving ? (
                                                        <Badge
                                                            variant="outline"
                                                            className="border-slate-300 text-[10px] text-slate-600"
                                                        >
                                                            Sin rotación
                                                        </Badge>
                                                    ) : (
                                                        '—'
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <Badge
                                                        variant="outline"
                                                        className={
                                                            alert.className
                                                        }
                                                    >
                                                        {alert.label}
                                                    </Badge>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
