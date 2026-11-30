import { orderStatusBadge } from '@/components/company/purchases/status-badges';
import {
    formatPurchaseMoney,
    type PurchaseCurrency,
    type PurchaseOrderSummary,
} from '@/components/company/purchases/types';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';

interface OrderDetailDialogProps {
    order: PurchaseOrderSummary | null;
    onClose: () => void;
    currency: PurchaseCurrency;
}

export function OrderDetailDialog({
    order,
    onClose,
    currency,
}: OrderDetailDialogProps) {
    return (
        <Dialog open={order !== null} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center justify-between gap-2 pr-6">
                        <span className="font-mono">{order?.order_number}</span>
                        {order &&
                            orderStatusBadge(order.status, order.status_label)}
                    </DialogTitle>
                    <DialogDescription>
                        {order
                            ? `${order.supplier.name} • Almacén destino: ${order.warehouse.name} (${order.warehouse.code})`
                            : ''}
                    </DialogDescription>
                </DialogHeader>

                {order && (
                    <div className="flex-1 space-y-4 overflow-y-auto pr-1 text-xs">
                        <div className="grid grid-cols-2 gap-2 rounded-md border bg-muted/30 p-3 sm:grid-cols-3">
                            <div>
                                <span className="text-muted-foreground">
                                    Origen:{' '}
                                </span>
                                <span className="font-mono font-semibold">
                                    {order.source_quote_number ?? 'Directa'}
                                </span>
                            </div>
                            <div>
                                <span className="text-muted-foreground">
                                    Creada por:{' '}
                                </span>
                                <span className="font-medium">
                                    {order.creator?.name ?? 'Sistema'}
                                </span>
                            </div>
                            <div>
                                <span className="text-muted-foreground">
                                    Aprobada por:{' '}
                                </span>
                                <span className="font-medium">
                                    {order.approver?.name ?? 'Pendiente'}
                                </span>
                            </div>
                        </div>

                        <div className="rounded-md border">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b bg-muted/40 font-semibold text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-3 py-2">Producto</th>
                                        <th className="px-3 py-2 text-right">
                                            Pedido
                                        </th>
                                        <th className="px-3 py-2 text-right">
                                            Recibido
                                        </th>
                                        <th className="px-3 py-2 text-right">
                                            Pendiente
                                        </th>
                                        <th className="px-3 py-2 text-right">
                                            Costo Unit.
                                        </th>
                                        <th className="px-3 py-2 text-right">
                                            Total Línea
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {order.items.map((item) => (
                                        <tr key={item.id}>
                                            <td className="px-3 py-2">
                                                <div className="font-semibold">
                                                    {item.product_name}
                                                </div>
                                                <div className="font-mono text-[10px] text-muted-foreground">
                                                    {item.product_sku} (
                                                    {item.unit_code})
                                                </div>
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono">
                                                {item.ordered_quantity}
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono text-emerald-600 dark:text-emerald-400">
                                                {item.received_quantity}
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono font-semibold">
                                                {item.pending_quantity}
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono">
                                                {formatPurchaseMoney(
                                                    item.unit_cost,
                                                    order.currency_code,
                                                    currency,
                                                )}
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono font-semibold">
                                                {formatPurchaseMoney(
                                                    item.total_amount,
                                                    order.currency_code,
                                                    currency,
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="grid grid-cols-3 gap-2 rounded-md border bg-muted/30 p-3">
                            <div>
                                <span className="text-muted-foreground">
                                    Subtotal:
                                </span>
                                <div className="font-mono font-semibold">
                                    {formatPurchaseMoney(
                                        order.subtotal,
                                        order.currency_code,
                                        currency,
                                    )}
                                </div>
                            </div>
                            <div>
                                <span className="text-muted-foreground">
                                    Impuestos:
                                </span>
                                <div className="font-mono font-semibold">
                                    {formatPurchaseMoney(
                                        order.tax_amount,
                                        order.currency_code,
                                        currency,
                                    )}
                                </div>
                            </div>
                            <div className="text-right">
                                <span className="text-muted-foreground">
                                    Total OC:
                                </span>
                                <div className="font-mono text-sm font-bold">
                                    {formatPurchaseMoney(
                                        order.total_amount,
                                        order.currency_code,
                                        currency,
                                    )}
                                </div>
                            </div>
                        </div>

                        {order.receipts && order.receipts.length > 0 && (
                            <div className="space-y-1.5">
                                <h4 className="font-semibold text-foreground">
                                    Recepciones registradas (
                                    {order.receipts.length})
                                </h4>
                                <div className="space-y-1">
                                    {order.receipts.map((rec) => (
                                        <div
                                            key={rec.id}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2"
                                        >
                                            <div>
                                                <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                                    {rec.receipt_number}
                                                </span>{' '}
                                                — {rec.warehouse.name} (
                                                {rec.warehouse.code})
                                                {rec.supplier_document_number &&
                                                    ` • Doc: ${rec.supplier_document_number}`}
                                            </div>
                                            <div className="font-mono">
                                                +{rec.total_units} u. •{' '}
                                                {new Date(
                                                    rec.received_at,
                                                ).toLocaleString(
                                                    currency.locale,
                                                    {
                                                        dateStyle: 'short',
                                                        timeStyle: 'short',
                                                    },
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                <DialogFooter className="border-t pt-2">
                    <Button variant="outline" onClick={onClose}>
                        Cerrar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
