import { BellRing } from 'lucide-react';
import {
    formatInventoryQty,
    type StockAlertItem,
    type StockItem,
} from '@/components/company/inventory/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface AlertsTabProps {
    locale: string;
    alerts: StockAlertItem[];
    stockItems: StockItem[];
    canAdjustStock: boolean;
    isReadOnly: boolean;
    onOpenAdjust: (item: StockItem, warehouseId?: number) => void;
    onOpenThresholds: (item: StockItem, warehouseId?: number) => void;
}

export function AlertsTab({
    locale,
    alerts,
    stockItems,
    canAdjustStock,
    isReadOnly,
    onOpenAdjust,
    onOpenThresholds,
}: AlertsTabProps) {
    return (
        <div className="rounded-md border bg-card">
            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                        <tr>
                            <th className="px-4 py-3">Alerta</th>
                            <th className="px-4 py-3">Producto</th>
                            <th className="px-4 py-3">Almacén</th>
                            <th className="px-4 py-3 text-right">
                                Stock Actual
                            </th>
                            <th className="px-4 py-3 text-right">Mín / Máx</th>
                            <th className="px-4 py-3 text-center">Acción</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {alerts.length > 0 ? (
                            alerts.map((alert) => {
                                const item = stockItems.find(
                                    (p) => p.id === alert.product_id,
                                );

                                return (
                                    <tr
                                        key={alert.id}
                                        className="hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3">
                                            {alert.alert_level ===
                                            'out_of_stock' ? (
                                                <Badge variant="destructive">
                                                    Agotado
                                                </Badge>
                                            ) : alert.alert_level ===
                                              'low_stock' ? (
                                                <Badge className="border-amber-200 bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                                    Stock Bajo
                                                </Badge>
                                            ) : (
                                                <Badge className="border-blue-200 bg-blue-500/15 text-blue-700 dark:text-blue-300">
                                                    Sobrestock
                                                </Badge>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-semibold">
                                                {alert.product_name}
                                            </div>
                                            <div className="font-mono text-xs text-muted-foreground">
                                                SKU: {alert.product_sku}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            {alert.warehouse_name} (
                                            {alert.warehouse_code})
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono font-bold">
                                            {formatInventoryQty(
                                                alert.current_quantity,
                                                locale,
                                            )}{' '}
                                            {alert.unit_code}
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono text-xs text-muted-foreground">
                                            Mín:{' '}
                                            {formatInventoryQty(
                                                alert.min_quantity,
                                                locale,
                                            )}{' '}
                                            / Máx:{' '}
                                            {alert.max_quantity !== null
                                                ? formatInventoryQty(
                                                      alert.max_quantity,
                                                      locale,
                                                  )
                                                : '—'}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {item &&
                                                canAdjustStock &&
                                                !isReadOnly && (
                                                    <div className="flex items-center justify-center gap-1">
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() =>
                                                                onOpenAdjust(
                                                                    item,
                                                                    alert.warehouse_id,
                                                                )
                                                            }
                                                            className="h-8 text-xs"
                                                        >
                                                            Reabastecer /
                                                            Ajustar
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() =>
                                                                onOpenThresholds(
                                                                    item,
                                                                    alert.warehouse_id,
                                                                )
                                                            }
                                                            className="h-8 gap-1 text-xs text-muted-foreground"
                                                            title="Editar umbrales de este almacén"
                                                        >
                                                            <BellRing className="h-3.5 w-3.5" />
                                                        </Button>
                                                    </div>
                                                )}
                                        </td>
                                    </tr>
                                );
                            })
                        ) : (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="py-8 text-center text-muted-foreground"
                                >
                                    No existen alertas de stock activas. Todas
                                    las existencias se encuentran dentro de sus
                                    umbrales configurados.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
