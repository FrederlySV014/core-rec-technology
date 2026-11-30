import { History, RefreshCw, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
    type ConsistencyReport,
    formatInventoryMoney,
    formatInventoryQty,
    type InventoryCurrency,
    type KardexMovement,
    type StockItem,
    type WarehouseItem,
} from '@/components/company/inventory/types';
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
    consistency as consistencyRoute,
    kardex as kardexRoute,
} from '@/routes/company/inventory';

function movementTypeBadge(type: string, label: string) {
    switch (type) {
        case 'initial':
            return (
                <Badge className="border-blue-200 bg-blue-600/15 text-blue-700 hover:bg-blue-600/25 dark:text-blue-300">
                    {label}
                </Badge>
            );
        case 'purchase':
            return (
                <Badge className="border-emerald-200 bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/25 dark:text-emerald-300">
                    {label}
                </Badge>
            );
        case 'sale':
            return (
                <Badge className="border-purple-200 bg-purple-600/15 text-purple-700 hover:bg-purple-600/25 dark:text-purple-300">
                    {label}
                </Badge>
            );
        case 'adjustment_in':
        case 'count_in':
            return (
                <Badge className="border-green-200 bg-green-600/15 text-green-700 hover:bg-green-600/25 dark:text-green-300">
                    {label}
                </Badge>
            );
        case 'adjustment_out':
        case 'count_out':
            return (
                <Badge className="border-amber-200 bg-amber-600/15 text-amber-700 hover:bg-amber-600/25 dark:text-amber-300">
                    {label}
                </Badge>
            );
        case 'return_in':
            return (
                <Badge className="border-teal-200 bg-teal-600/15 text-teal-700 hover:bg-teal-600/25 dark:text-teal-300">
                    {label}
                </Badge>
            );
        case 'return_out':
            return (
                <Badge className="border-rose-200 bg-rose-600/15 text-rose-700 hover:bg-rose-600/25 dark:text-rose-300">
                    {label}
                </Badge>
            );
        case 'transfer_in':
        case 'transfer_out':
            return (
                <Badge className="border-indigo-200 bg-indigo-600/15 text-indigo-700 hover:bg-indigo-600/25 dark:text-indigo-300">
                    {label}
                </Badge>
            );
        default:
            return <Badge variant="outline">{label}</Badge>;
    }
}

interface KardexDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companySlug: string;
    currency: InventoryCurrency;
    product: StockItem | null;
    warehouses: WarehouseItem[];
}

export function KardexDialog({
    open,
    onOpenChange,
    companySlug,
    currency,
    product,
    warehouses,
}: KardexDialogProps) {
    const [movements, setMovements] = useState<KardexMovement[]>([]);
    const [consistency, setConsistency] = useState<ConsistencyReport | null>(
        null,
    );
    const [warehouseFilter, setWarehouseFilter] = useState('all');
    const [typeFilter, setTypeFilter] = useState('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [loading, setLoading] = useState(false);

    const fetchKardex = async (
        productId: number,
        whFilter = warehouseFilter,
        tFilter = typeFilter,
        from = dateFrom,
        to = dateTo,
    ) => {
        setLoading(true);
        try {
            const query: Record<string, string> = {};
            if (whFilter !== 'all') {
                query.warehouse_id = whFilter;
            }
            if (tFilter !== 'all') {
                query.type = tFilter;
            }
            if (from) {
                query.date_from = from;
            }
            if (to) {
                query.date_to = to;
            }

            const response = await fetch(
                kardexRoute.url([companySlug, productId], { query }),
                {
                    headers: {
                        Accept: 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                },
            );
            if (!response.ok) {
                throw new Error('HTTP error');
            }
            const data = await response.json();
            setMovements(data.movements || []);
            setConsistency(data.consistency || null);
        } catch {
            toast.error('No se pudo cargar el Kardex del producto.');
            setMovements([]);
            setConsistency(null);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (open && product) {
            setWarehouseFilter('all');
            setTypeFilter('all');
            setDateFrom('');
            setDateTo('');
            void fetchKardex(product.id, 'all', 'all', '', '');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, product?.id]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-5xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center justify-between gap-2 pr-6">
                        <span className="flex items-center gap-2">
                            <History className="h-5 w-5 text-primary" />
                            Kardex Físico Valorado
                        </span>
                        {consistency && (
                            <Badge
                                className={
                                    consistency.is_consistent
                                        ? 'border-emerald-200 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
                                        : 'border-destructive bg-destructive/15 text-destructive'
                                }
                            >
                                {consistency.is_consistent
                                    ? 'Kardex Consistente'
                                    : 'Discrepancia Detectada'}
                            </Badge>
                        )}
                    </DialogTitle>
                    <DialogDescription>
                        {product ? (
                            <span className="font-semibold text-foreground">
                                {product.name} (SKU: {product.sku}) — Existencia
                                actual:{' '}
                                {formatInventoryQty(
                                    product.total_stock,
                                    currency.locale,
                                )}{' '}
                                {product.unit_of_measure.code}
                            </span>
                        ) : (
                            'Historial cronológico de movimientos'
                        )}
                    </DialogDescription>
                </DialogHeader>

                {product && (
                    <div className="flex flex-wrap items-center gap-2 pb-1">
                        <select
                            value={warehouseFilter}
                            onChange={(e) => {
                                setWarehouseFilter(e.target.value);
                                void fetchKardex(
                                    product.id,
                                    e.target.value,
                                    typeFilter,
                                    dateFrom,
                                    dateTo,
                                );
                            }}
                            className="flex h-8 rounded-md border border-input bg-background px-2 text-xs"
                        >
                            <option value="all">Todos los Almacenes</option>
                            {warehouses.map((w) => (
                                <option key={w.id} value={w.id}>
                                    {w.name} ({w.code})
                                </option>
                            ))}
                        </select>

                        <select
                            value={typeFilter}
                            onChange={(e) => {
                                setTypeFilter(e.target.value);
                                void fetchKardex(
                                    product.id,
                                    warehouseFilter,
                                    e.target.value,
                                    dateFrom,
                                    dateTo,
                                );
                            }}
                            className="flex h-8 rounded-md border border-input bg-background px-2 text-xs"
                        >
                            <option value="all">Todos los Tipos</option>
                            <option value="initial">Saldo Inicial</option>
                            <option value="purchase">Compras</option>
                            <option value="sale">Ventas</option>
                            <option value="adjustment_in">Ajuste (+)</option>
                            <option value="adjustment_out">Ajuste (-)</option>
                            <option value="return_in">
                                Devolución Cliente (+)
                            </option>
                            <option value="return_out">
                                Devolución Proveedor (-)
                            </option>
                            <option value="count_in">Conteo (+)</option>
                            <option value="count_out">Conteo (-)</option>
                            <option value="transfer_in">
                                Transferencia (+)
                            </option>
                            <option value="transfer_out">
                                Transferencia (-)
                            </option>
                        </select>

                        <Input
                            type="date"
                            value={dateFrom}
                            aria-label="Fecha desde"
                            onChange={(e) => {
                                setDateFrom(e.target.value);
                                void fetchKardex(
                                    product.id,
                                    warehouseFilter,
                                    typeFilter,
                                    e.target.value,
                                    dateTo,
                                );
                            }}
                            className="h-8 w-36 text-xs"
                        />

                        <Input
                            type="date"
                            value={dateTo}
                            aria-label="Fecha hasta"
                            onChange={(e) => {
                                setDateTo(e.target.value);
                                void fetchKardex(
                                    product.id,
                                    warehouseFilter,
                                    typeFilter,
                                    dateFrom,
                                    e.target.value,
                                );
                            }}
                            className="h-8 w-36 text-xs"
                        />
                    </div>
                )}

                <div className="flex-1 overflow-y-auto pr-1">
                    {loading ? (
                        <div className="flex flex-col items-center justify-center gap-2 py-12 text-muted-foreground">
                            <RefreshCw className="h-6 w-6 animate-spin text-primary" />
                            <span className="text-sm">
                                Cargando movimientos de Kardex...
                            </span>
                        </div>
                    ) : movements.length > 0 ? (
                        <div className="rounded-md border bg-card">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b bg-muted/40 font-semibold text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-3 py-2.5">
                                            Fecha y Hora
                                        </th>
                                        <th className="px-3 py-2.5">
                                            Operación
                                        </th>
                                        <th className="px-3 py-2.5">Almacén</th>
                                        <th className="px-3 py-2.5 text-right">
                                            Cant. Mov.
                                        </th>
                                        <th className="px-3 py-2.5 text-right">
                                            Stock Ant.
                                        </th>
                                        <th className="px-3 py-2.5 text-right">
                                            Nuevo Stock
                                        </th>
                                        <th className="px-3 py-2.5 text-right">
                                            Costo Unit.
                                        </th>
                                        <th className="px-3 py-2.5">
                                            Responsable / Referencia
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {movements.map((m) => (
                                        <tr
                                            key={m.id}
                                            className="hover:bg-muted/20"
                                        >
                                            <td className="px-3 py-2 font-mono text-[11px] whitespace-nowrap text-muted-foreground">
                                                {new Date(
                                                    m.created_at,
                                                ).toLocaleString(
                                                    currency.locale,
                                                    {
                                                        dateStyle: 'short',
                                                        timeStyle: 'medium',
                                                    },
                                                )}
                                            </td>
                                            <td className="px-3 py-2">
                                                {movementTypeBadge(
                                                    m.type,
                                                    m.type_label,
                                                )}
                                            </td>
                                            <td className="px-3 py-2 font-medium">
                                                {m.warehouse.name}
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono font-semibold">
                                                <span
                                                    className={
                                                        m.is_addition
                                                            ? 'text-emerald-600 dark:text-emerald-400'
                                                            : 'text-amber-600 dark:text-amber-400'
                                                    }
                                                >
                                                    {m.is_addition ? '+' : '-'}
                                                    {formatInventoryQty(
                                                        m.quantity,
                                                        currency.locale,
                                                        4,
                                                    )}
                                                </span>
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono text-muted-foreground">
                                                {formatInventoryQty(
                                                    m.previous_quantity,
                                                    currency.locale,
                                                    4,
                                                )}
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono font-bold text-foreground">
                                                {formatInventoryQty(
                                                    m.new_quantity,
                                                    currency.locale,
                                                    4,
                                                )}
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono text-muted-foreground">
                                                {m.unit_cost !== null
                                                    ? formatInventoryMoney(
                                                          m.unit_cost,
                                                          currency,
                                                      )
                                                    : '—'}
                                            </td>
                                            <td className="px-3 py-2 text-muted-foreground">
                                                <div className="flex items-center gap-1.5 text-[11px] font-medium text-foreground">
                                                    <span>
                                                        {m.user?.name ||
                                                            'Sistema'}
                                                    </span>
                                                    {m.reference_type && (
                                                        <Badge
                                                            variant="outline"
                                                            className="px-1 py-0 font-mono text-[10px]"
                                                        >
                                                            {m.reference_type}
                                                            {m.reference_id !==
                                                            null
                                                                ? ` #${m.reference_id}`
                                                                : ''}
                                                        </Badge>
                                                    )}
                                                </div>
                                                {m.notes && (
                                                    <div
                                                        className="max-w-xs truncate text-[10px] text-muted-foreground"
                                                        title={m.notes}
                                                    >
                                                        {m.notes}
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="py-12 text-center text-sm text-muted-foreground">
                            No se encontraron movimientos en el Kardex para los
                            filtros seleccionados.
                        </div>
                    )}
                </div>

                <DialogFooter className="border-t pt-2">
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                    >
                        Cerrar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

interface ConsistencyDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companySlug: string;
}

export function ConsistencyDialog({
    open,
    onOpenChange,
    companySlug,
}: ConsistencyDialogProps) {
    const [loading, setLoading] = useState(false);
    const [report, setReport] = useState<ConsistencyReport | null>(null);

    useEffect(() => {
        if (!open) {
            return;
        }
        const runCheck = async () => {
            setLoading(true);
            try {
                const response = await fetch(
                    consistencyRoute.url(companySlug),
                    {
                        headers: {
                            Accept: 'application/json',
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                    },
                );
                if (!response.ok) {
                    throw new Error('HTTP error');
                }
                const data = await response.json();
                setReport(data.consistency || null);
            } catch {
                toast.error(
                    'No se pudo ejecutar la auditoría de consistencia.',
                );
                setReport(null);
            } finally {
                setLoading(false);
            }
        };

        void runCheck();
    }, [open, companySlug]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <ShieldCheck className="h-5 w-5 text-emerald-600" />
                        Consistencia de Movimientos y Kardex
                    </DialogTitle>
                    <DialogDescription>
                        Verificación matemática de la cadena histórica de
                        movimientos frente a los saldos actuales.
                    </DialogDescription>
                </DialogHeader>
                {loading ? (
                    <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        Verificando integridad del Kardex...
                    </div>
                ) : report ? (
                    <div className="space-y-3 text-sm">
                        <div
                            className={`rounded-md border p-3 ${
                                report.is_consistent
                                    ? 'border-emerald-300 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                    : 'border-destructive/50 bg-destructive/10 text-destructive'
                            }`}
                        >
                            {report.is_consistent
                                ? 'Inventario 100% consistente: todos los saldos coinciden con la suma cronológica del Kardex.'
                                : `Se detectaron ${report.discrepancies.length} discrepancia(s) entre Kardex y saldos.`}
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                            <div className="rounded border p-2">
                                Pares Producto/Almacén:{' '}
                                <strong className="text-foreground">
                                    {report.checked_pairs}
                                </strong>
                            </div>
                            <div className="rounded border p-2">
                                Movimientos auditados:{' '}
                                <strong className="text-foreground">
                                    {report.checked_movements}
                                </strong>
                            </div>
                        </div>

                        {!report.is_consistent &&
                            report.discrepancies.length > 0 && (
                                <div className="max-h-56 overflow-y-auto rounded-md border">
                                    <table className="w-full text-left text-xs">
                                        <thead className="border-b bg-muted/40 font-semibold text-muted-foreground uppercase">
                                            <tr>
                                                <th className="px-2.5 py-2">
                                                    Producto / Almacén
                                                </th>
                                                <th className="px-2.5 py-2">
                                                    Inconsistencia
                                                </th>
                                                <th className="px-2.5 py-2 text-right">
                                                    Esperado
                                                </th>
                                                <th className="px-2.5 py-2 text-right">
                                                    Registrado
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y">
                                            {report.discrepancies.map(
                                                (d, idx) => (
                                                    <tr key={idx}>
                                                        <td className="px-2.5 py-1.5 font-mono">
                                                            Prod #{d.product_id}{' '}
                                                            / Alm #
                                                            {d.warehouse_id}
                                                        </td>
                                                        <td className="px-2.5 py-1.5 font-mono text-destructive">
                                                            {d.issue}
                                                            {d.movement_id !==
                                                            null
                                                                ? ` (Mov #${d.movement_id})`
                                                                : ''}
                                                        </td>
                                                        <td className="px-2.5 py-1.5 text-right font-mono">
                                                            {d.expected_quantity}
                                                        </td>
                                                        <td className="px-2.5 py-1.5 text-right font-mono font-semibold">
                                                            {d.recorded_quantity}
                                                        </td>
                                                    </tr>
                                                ),
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                    </div>
                ) : null}
                <DialogFooter>
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                    >
                        Cerrar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
