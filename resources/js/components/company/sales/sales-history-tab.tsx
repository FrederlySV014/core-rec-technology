import { router } from '@inertiajs/react';
import { Receipt, Search } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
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
import { Label } from '@/components/ui/label';
import {
    cancel as cancelOrderRoute,
    complete as completeOrderRoute,
    confirm as confirmOrderRoute,
    index as salesIndexRoute,
} from '@/routes/company/sales';
import {
    OrderStatusBadge,
    PAYMENT_METHOD_OPTIONS,
    PaymentMethodIcon,
} from './status-badges';
import {
    currencySymbolFor,
    DEFAULT_SALES_CURRENCY,
    type CurrencyInfo,
    type SalesFilters,
    type SalesOrderSummary,
    type SalesPermissions,
    type WarehouseOption,
} from './types';

interface SalesHistoryTabProps {
    companySlug: string;
    companyCurrency?: CurrencyInfo;
    orders: SalesOrderSummary[];
    warehouses: WarehouseOption[];
    filters: SalesFilters;
    permissions: SalesPermissions;
    isReadOnly: boolean;
    onOpenReceipt: (orderId: number) => void;
}

export function SalesHistoryTab({
    companySlug,
    companyCurrency = DEFAULT_SALES_CURRENCY,
    orders,
    warehouses,
    filters,
    permissions,
    isReadOnly,
    onOpenReceipt,
}: SalesHistoryTabProps) {
    const [historySearch, setHistorySearch] = useState(filters.search || '');
    const [historyWh, setHistoryWh] = useState(filters.warehouse_id || 'all');
    const [historyPayment, setHistoryPayment] = useState(
        filters.payment_method || 'all',
    );
    const [historyStatus, setHistoryStatus] = useState(filters.status || 'all');
    const [historyDate, setHistoryDate] = useState(filters.date || '');

    const [cancelTarget, setCancelTarget] = useState<SalesOrderSummary | null>(
        null,
    );
    const [cancelReason, setCancelReason] = useState('');
    const [actionBusy, setActionBusy] = useState(false);

    const applyHistoryFilters = () => {
        const queryParams: Record<string, string> = {};
        if (historySearch.trim()) {
            queryParams.search = historySearch.trim();
        }
        if (historyWh !== 'all') {
            queryParams.warehouse_id = historyWh;
        }
        if (historyPayment !== 'all') {
            queryParams.payment_method = historyPayment;
        }
        if (historyStatus !== 'all') {
            queryParams.status = historyStatus;
        }
        if (historyDate) {
            queryParams.date = historyDate;
        }

        router.get(salesIndexRoute.url(companySlug), queryParams, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const clearHistoryFilters = () => {
        setHistorySearch('');
        setHistoryWh('all');
        setHistoryPayment('all');
        setHistoryStatus('all');
        setHistoryDate('');

        router.get(
            salesIndexRoute.url(companySlug),
            {},
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
            },
        );
    };

    const handleConfirmOrder = (order: SalesOrderSummary) => {
        router.post(
            confirmOrderRoute.url([companySlug, order.id]),
            {},
            {
                preserveScroll: true,
                onSuccess: () =>
                    toast.success(`Pedido ${order.order_number} confirmado.`),
                onError: (errors) =>
                    toast.error(
                        Object.values(errors)[0] ||
                            'No se pudo confirmar el pedido.',
                    ),
            },
        );
    };

    const handleCompleteOrder = (order: SalesOrderSummary) => {
        router.post(
            completeOrderRoute.url([companySlug, order.id]),
            {},
            {
                preserveScroll: true,
                onSuccess: () =>
                    toast.success(`Venta ${order.order_number} completada.`),
                onError: (errors) =>
                    toast.error(
                        Object.values(errors)[0] ||
                            'No se pudo completar la venta.',
                    ),
            },
        );
    };

    const submitCancellation = () => {
        if (!cancelTarget) {
            return;
        }

        setActionBusy(true);
        router.post(
            cancelOrderRoute.url([companySlug, cancelTarget.id]),
            { reason: cancelReason.trim() || null },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        `Orden ${cancelTarget.order_number} anulada exitosamente.`,
                    );
                    setCancelTarget(null);
                    setCancelReason('');
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ||
                            'No se pudo anular la orden.',
                    );
                },
                onFinish: () => setActionBusy(false),
            },
        );
    };

    return (
        <div className="space-y-4">
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3">
                <div className="relative min-w-[220px] flex-1">
                    <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="N° Venta o Cliente..."
                        className="h-9 pl-9 text-xs"
                        value={historySearch}
                        onChange={(e) => setHistorySearch(e.target.value)}
                        onKeyDown={(e) =>
                            e.key === 'Enter' && applyHistoryFilters()
                        }
                    />
                </div>
                <select
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                    value={historyWh}
                    onChange={(e) => setHistoryWh(e.target.value)}
                >
                    <option value="all">Todas las Sedes</option>
                    {warehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                            {w.name}
                        </option>
                    ))}
                </select>
                <select
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                    value={historyPayment}
                    onChange={(e) => setHistoryPayment(e.target.value)}
                >
                    <option value="all">Todos los Pagos</option>
                    {PAYMENT_METHOD_OPTIONS.map((pm) => (
                        <option key={pm.value} value={pm.value}>
                            {pm.shortLabel}
                        </option>
                    ))}
                </select>
                <select
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                    value={historyStatus}
                    onChange={(e) => setHistoryStatus(e.target.value)}
                >
                    <option value="all">Todos los Estados</option>
                    <option value="completed">Completada</option>
                    <option value="confirmed">Confirmada</option>
                    <option value="draft">Borrador</option>
                    <option value="cancelled">Anulada</option>
                </select>
                <Input
                    type="date"
                    className="h-9 w-auto text-xs"
                    value={historyDate}
                    onChange={(e) => setHistoryDate(e.target.value)}
                />
                <Button size="sm" onClick={applyHistoryFilters}>
                    Filtrar
                </Button>
                {(filters.search ||
                    (filters.warehouse_id && filters.warehouse_id !== 'all') ||
                    (filters.payment_method &&
                        filters.payment_method !== 'all') ||
                    (filters.status && filters.status !== 'all') ||
                    filters.date) && (
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={clearHistoryFilters}
                    >
                        Limpiar
                    </Button>
                )}
            </div>

            {/* Table */}
            <div className="rounded-md border bg-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                            <tr>
                                <th className="px-4 py-3">N° Venta</th>
                                <th className="px-4 py-3">Fecha / Hora</th>
                                <th className="px-4 py-3">Cliente</th>
                                <th className="px-4 py-3">Sede</th>
                                <th className="px-4 py-3">Pago</th>
                                <th className="px-4 py-3 text-right">
                                    Total
                                </th>
                                <th className="px-4 py-3 text-center">
                                    Estado
                                </th>
                                <th className="px-4 py-3 text-center">
                                    Acciones
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {orders.length > 0 ? (
                                orders.map((o) => {
                                    const sym = currencySymbolFor(
                                        o.currency_code,
                                        companyCurrency.symbol,
                                    );
                                    return (
                                        <tr
                                            key={o.id}
                                            className="transition-colors hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3 font-mono font-bold text-primary">
                                                <div>{o.order_number}</div>
                                                {o.has_active_electronic_document && (
                                                    <div className="font-sans text-[10px] font-medium text-indigo-600 dark:text-indigo-400">
                                                        Comprobante SUNAT emitido
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-muted-foreground">
                                                {o.created_at
                                                    ? new Date(
                                                          o.created_at,
                                                      ).toLocaleString('es-PE')
                                                    : '—'}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="text-xs font-semibold text-foreground">
                                                    {o.customer
                                                        ? o.customer.name
                                                        : 'Clientes Varios'}
                                                </div>
                                                {o.customer?.document_number && (
                                                    <div className="font-mono text-[11px] text-muted-foreground">
                                                        {o.customer.document_type.toUpperCase()}
                                                        :{' '}
                                                        {
                                                            o.customer
                                                                .document_number
                                                        }
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-muted-foreground">
                                                {o.warehouse.name}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-1.5 text-xs">
                                                    <PaymentMethodIcon
                                                        method={o.payment_method}
                                                    />
                                                    <span>
                                                        {o.payment_method_label}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono font-bold text-foreground">
                                                {sym} {o.total_amount.toFixed(2)}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <OrderStatusBadge
                                                    status={o.status}
                                                    label={o.status_label}
                                                />
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <div className="flex flex-wrap items-center justify-center gap-1">
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() =>
                                                            onOpenReceipt(o.id)
                                                        }
                                                        className="h-8 gap-1 text-xs"
                                                    >
                                                        <Receipt className="h-3.5 w-3.5" />
                                                        Ver
                                                    </Button>
                                                    {o.status === 'draft' &&
                                                        permissions.can_create_order &&
                                                        !isReadOnly && (
                                                            <Button
                                                                size="sm"
                                                                className="h-8 text-xs"
                                                                onClick={() =>
                                                                    handleConfirmOrder(
                                                                        o,
                                                                    )
                                                                }
                                                            >
                                                                Confirmar
                                                            </Button>
                                                        )}
                                                    {o.status === 'confirmed' &&
                                                        permissions.can_create_order &&
                                                        !isReadOnly && (
                                                            <Button
                                                                size="sm"
                                                                className="h-8 text-xs"
                                                                onClick={() =>
                                                                    handleCompleteOrder(
                                                                        o,
                                                                    )
                                                                }
                                                            >
                                                                Completar
                                                            </Button>
                                                        )}
                                                    {o.status !== 'cancelled' &&
                                                        permissions.can_cancel_order &&
                                                        !isReadOnly && (
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                disabled={
                                                                    !!o.has_active_electronic_document
                                                                }
                                                                title={
                                                                    o.has_active_electronic_document
                                                                        ? 'Tiene comprobante electrónico vigente. Anular mediante Nota de Crédito o Baja en Facturación.'
                                                                        : 'Anular venta / pedido'
                                                                }
                                                                className="h-8 text-xs text-destructive"
                                                                onClick={() => {
                                                                    setCancelReason(
                                                                        '',
                                                                    );
                                                                    setCancelTarget(
                                                                        o,
                                                                    );
                                                                }}
                                                            >
                                                                Anular
                                                            </Button>
                                                        )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td
                                        colSpan={8}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        No se registran ventas para los filtros
                                        seleccionados.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Cancellation Confirmation Dialog */}
            <Dialog
                open={cancelTarget !== null}
                onOpenChange={(open) => {
                    if (!open && !actionBusy) {
                        setCancelTarget(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            Anular {cancelTarget?.order_number}
                        </DialogTitle>
                        <DialogDescription>
                            Si esta orden ya descontó existencias, el stock se
                            revertirá automáticamente al Kardex.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2 py-2">
                        <Label className="text-xs font-semibold">
                            Motivo de anulación (opcional)
                        </Label>
                        <Input
                            placeholder="Ej. Error de digitación, devolución de cliente..."
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            maxLength={250}
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={actionBusy}
                            onClick={() => setCancelTarget(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={actionBusy}
                            onClick={submitCancellation}
                        >
                            {actionBusy ? 'Anulando...' : 'Confirmar Anulación'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
