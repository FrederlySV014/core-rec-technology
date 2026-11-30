import { router } from '@inertiajs/react';
import { Eye, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { orderStatusBadge } from '@/components/company/purchases/status-badges';
import {
    formatPurchaseMoney,
    type PurchaseCurrency,
    type PurchaseOrderSummary,
} from '@/components/company/purchases/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
    approve as approveOrderRoute,
    cancel as cancelOrderRoute,
} from '@/routes/company/purchases/orders';

interface OrdersTabProps {
    companySlug: string;
    currency: PurchaseCurrency;
    orders: PurchaseOrderSummary[];
    canManage: boolean;
    isReadOnly: boolean;
    onOpenDetail: (order: PurchaseOrderSummary) => void;
    onOpenReceipt: (order: PurchaseOrderSummary) => void;
}

export function OrdersTab({
    companySlug,
    currency,
    orders,
    canManage,
    isReadOnly,
    onOpenDetail,
    onOpenReceipt,
}: OrdersTabProps) {
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [confirmCancel, setConfirmCancel] =
        useState<PurchaseOrderSummary | null>(null);
    const [processing, setProcessing] = useState(false);

    const filteredOrders = useMemo(() => {
        const needle = search.trim().toLowerCase();
        return orders.filter((o) => {
            if (statusFilter !== 'all' && o.status !== statusFilter) {
                return false;
            }
            if (!needle) {
                return true;
            }
            return (
                o.order_number.toLowerCase().includes(needle) ||
                o.supplier.name.toLowerCase().includes(needle) ||
                o.warehouse.name.toLowerCase().includes(needle) ||
                o.warehouse.code.toLowerCase().includes(needle)
            );
        });
    }, [orders, search, statusFilter]);

    const handleApprove = (order: PurchaseOrderSummary) => {
        router.post(
            approveOrderRoute.url([companySlug, order.id]),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(`Orden ${order.order_number} aprobada.`);
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo aprobar la orden de compra.',
                    );
                },
            },
        );
    };

    const handleCancelOrder = () => {
        if (!confirmCancel) {
            return;
        }
        setProcessing(true);
        router.post(
            cancelOrderRoute.url([companySlug, confirmCancel.id]),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        `Orden ${confirmCancel.order_number} anulada.`,
                    );
                    setConfirmCancel(null);
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo anular la orden de compra.',
                    );
                },
                onFinish: () => setProcessing(false),
            },
        );
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative max-w-sm flex-1">
                    <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar orden, proveedor o almacén..."
                        className="pl-8"
                    />
                </div>
                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="flex h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                    <option value="all">Todos los estados</option>
                    <option value="draft">Borrador</option>
                    <option value="approved">Aprobada</option>
                    <option value="partially_received">
                        Recepción Parcial
                    </option>
                    <option value="received">Recibida</option>
                    <option value="cancelled">Anulada</option>
                </select>
            </div>

            <div className="rounded-md border bg-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                            <tr>
                                <th className="px-4 py-3">N° Orden</th>
                                <th className="px-4 py-3">Proveedor</th>
                                <th className="px-4 py-3">Almacén</th>
                                <th className="px-4 py-3 text-right">
                                    Avance Recepción
                                </th>
                                <th className="px-4 py-3 text-right">Total</th>
                                <th className="px-4 py-3 text-center">
                                    Estado
                                </th>
                                <th className="px-4 py-3 text-center">
                                    Acciones
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {filteredOrders.length > 0 ? (
                                filteredOrders.map((order) => (
                                    <tr
                                        key={order.id}
                                        className="hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3 font-mono font-semibold">
                                            <div>{order.order_number}</div>
                                            {order.source_quote_number && (
                                                <Badge
                                                    variant="outline"
                                                    className="mt-0.5 px-1.5 py-0 text-[10px] font-normal"
                                                >
                                                    De {order.source_quote_number}
                                                </Badge>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div>{order.supplier.name}</div>
                                            {order.expected_date && (
                                                <div className="text-xs text-muted-foreground">
                                                    Esperada:{' '}
                                                    {order.expected_date}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-muted-foreground">
                                            {order.warehouse.name} (
                                            {order.warehouse.code})
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono text-xs">
                                            {order.total_received} /{' '}
                                            {order.total_ordered} u.
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono font-semibold">
                                            {formatPurchaseMoney(
                                                order.total_amount,
                                                order.currency_code,
                                                currency,
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {orderStatusBadge(
                                                order.status,
                                                order.status_label,
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <div className="flex items-center justify-center gap-1.5">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-8 gap-1 text-xs"
                                                    onClick={() =>
                                                        onOpenDetail(order)
                                                    }
                                                >
                                                    <Eye className="h-3.5 w-3.5" />
                                                    Detalle
                                                </Button>
                                                {canManage && !isReadOnly && (
                                                    <>
                                                        {order.status ===
                                                            'draft' && (
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                className="h-8 text-xs"
                                                                onClick={() =>
                                                                    handleApprove(
                                                                        order,
                                                                    )
                                                                }
                                                            >
                                                                Aprobar
                                                            </Button>
                                                        )}
                                                        {order.can_receive && (
                                                            <Button
                                                                size="sm"
                                                                className="h-8 text-xs"
                                                                onClick={() =>
                                                                    onOpenReceipt(
                                                                        order,
                                                                    )
                                                                }
                                                            >
                                                                Recibir
                                                            </Button>
                                                        )}
                                                        {(order.status ===
                                                            'draft' ||
                                                            order.status ===
                                                                'approved') &&
                                                            order.total_received ===
                                                                0 && (
                                                                <Button
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    className="h-8 text-xs text-destructive"
                                                                    onClick={() =>
                                                                        setConfirmCancel(
                                                                            order,
                                                                        )
                                                                    }
                                                                >
                                                                    Anular
                                                                </Button>
                                                            )}
                                                    </>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td
                                        colSpan={7}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        No hay órdenes de compra que coincidan
                                        con los filtros aplicados.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <Dialog
                open={confirmCancel !== null}
                onOpenChange={(open) => {
                    if (!open && !processing) {
                        setConfirmCancel(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Anular Orden de Compra</DialogTitle>
                        <DialogDescription>
                            ¿Está seguro de anular la orden{' '}
                            <strong className="font-mono text-foreground">
                                {confirmCancel?.order_number}
                            </strong>{' '}
                            de{' '}
                            <strong className="text-foreground">
                                {confirmCancel?.supplier.name}
                            </strong>
                            ? Esta acción es irreversible.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={processing}
                            onClick={() => setConfirmCancel(null)}
                        >
                            Volver
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={processing}
                            onClick={handleCancelOrder}
                        >
                            {processing ? 'Anulando...' : 'Confirmar Anulación'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
