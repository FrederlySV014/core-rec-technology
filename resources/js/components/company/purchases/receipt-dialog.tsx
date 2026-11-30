import { router } from '@inertiajs/react';
import { type FormEventHandler, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
    type PurchaseCurrency,
    type PurchaseOrderSummary,
    type WarehouseOption,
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { store as storeReceiptRoute } from '@/routes/company/purchases/orders/receipts';

interface ReceiptDialogProps {
    order: PurchaseOrderSummary | null;
    onClose: () => void;
    companySlug: string;
    currency: PurchaseCurrency;
    activeWarehouses: WarehouseOption[];
}

export function ReceiptDialog({
    order,
    onClose,
    companySlug,
    currency,
    activeWarehouses,
}: ReceiptDialogProps) {
    const [warehouseId, setWarehouseId] = useState('');
    const [supplierDocNum, setSupplierDocNum] = useState('');
    const [notes, setNotes] = useState('');
    const [lineInputs, setLineInputs] = useState<
        Record<number, { quantity: string; unit_cost: string }>
    >({});
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!order) {
            return;
        }
        setWarehouseId(String(order.warehouse.id));
        setSupplierDocNum('');
        setNotes('');
        const initial: Record<number, { quantity: string; unit_cost: string }> =
            {};
        for (const item of order.items) {
            initial[item.id] = {
                quantity:
                    item.pending_quantity > 0
                        ? String(item.pending_quantity)
                        : '0',
                unit_cost: String(item.unit_cost),
            };
        }
        setLineInputs(initial);
    }, [order]);

    const hasOverQuantity = order
        ? order.items.some((item) => {
              const qty = Number(lineInputs[item.id]?.quantity || 0);
              return qty > item.pending_quantity + 0.0001;
          })
        : false;

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        if (!order) {
            return;
        }

        const items = order.items
            .map((item) => ({
                purchase_order_item_id: item.id,
                received_quantity: Number(lineInputs[item.id]?.quantity || 0),
                unit_cost: Number(
                    lineInputs[item.id]?.unit_cost || item.unit_cost,
                ),
            }))
            .filter((item) => item.received_quantity > 0);

        if (items.length === 0) {
            toast.error('Ingrese al menos una cantidad recibida mayor a cero.');
            return;
        }

        setSubmitting(true);
        router.post(
            storeReceiptRoute.url([companySlug, order.id]),
            {
                warehouse_id: Number(warehouseId),
                supplier_document_number: supplierDocNum || null,
                notes: notes || null,
                items,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        'Recepción registrada e ingresada al inventario.',
                    );
                    onClose();
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo registrar la recepción.',
                    );
                },
                onFinish: () => setSubmitting(false),
            },
        );
    };

    return (
        <Dialog open={order !== null} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>
                        Recibir Mercadería — {order?.order_number}
                    </DialogTitle>
                    <DialogDescription>
                        Solo las cantidades ingresadas en esta recepción
                        generarán entradas físicas en el inventario y Kardex
                        (productos de tipo servicio solo actualizan la orden).
                    </DialogDescription>
                </DialogHeader>
                {order && (
                    <form onSubmit={submit} className="space-y-4">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <Label>Almacén de Recepción</Label>
                                <select
                                    value={warehouseId}
                                    onChange={(e) =>
                                        setWarehouseId(e.target.value)
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                                >
                                    {activeWarehouses.map((w) => (
                                        <option key={w.id} value={w.id}>
                                            {w.name} ({w.code})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="space-y-1">
                                <Label>Guía / Factura Proveedor</Label>
                                <Input
                                    value={supplierDocNum}
                                    onChange={(e) =>
                                        setSupplierDocNum(e.target.value)
                                    }
                                    placeholder="Ej. T001-000451"
                                />
                            </div>
                        </div>

                        <div className="overflow-x-auto rounded-md border">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b bg-muted/40 font-semibold text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-2 py-2">Producto</th>
                                        <th className="px-2 py-2 text-right">
                                            Pedido
                                        </th>
                                        <th className="px-2 py-2 text-right">
                                            Recibido
                                        </th>
                                        <th className="px-2 py-2 text-right">
                                            Pendiente
                                        </th>
                                        <th className="px-2 py-2 text-right">
                                            Costo Real ({currency.symbol})
                                        </th>
                                        <th className="px-2 py-2 text-right">
                                            Recibir Ahora
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {order.items.map((item) => (
                                        <tr key={item.id}>
                                            <td className="px-2 py-2">
                                                <div className="font-semibold">
                                                    {item.product_name}
                                                </div>
                                                <div className="font-mono text-[10px] text-muted-foreground">
                                                    {item.product_sku}
                                                </div>
                                            </td>
                                            <td className="px-2 py-2 text-right font-mono">
                                                {item.ordered_quantity}
                                            </td>
                                            <td className="px-2 py-2 text-right font-mono text-muted-foreground">
                                                {item.received_quantity}
                                            </td>
                                            <td className="px-2 py-2 text-right font-mono font-semibold">
                                                {item.pending_quantity}
                                            </td>
                                            <td className="px-2 py-2 text-right">
                                                <Input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    disabled={
                                                        item.pending_quantity <=
                                                        0
                                                    }
                                                    value={
                                                        lineInputs[item.id]
                                                            ?.unit_cost ??
                                                        String(item.unit_cost)
                                                    }
                                                    onChange={(e) =>
                                                        setLineInputs(
                                                            (prev) => ({
                                                                ...prev,
                                                                [item.id]: {
                                                                    quantity:
                                                                        prev[
                                                                            item
                                                                                .id
                                                                        ]
                                                                            ?.quantity ??
                                                                        '0',
                                                                    unit_cost:
                                                                        e.target
                                                                            .value,
                                                                },
                                                            }),
                                                        )
                                                    }
                                                    className="ml-auto h-8 w-24 text-right font-mono"
                                                />
                                            </td>
                                            <td className="px-2 py-2 text-right">
                                                <Input
                                                    type="number"
                                                    step="any"
                                                    min="0"
                                                    max={item.pending_quantity}
                                                    disabled={
                                                        item.pending_quantity <=
                                                        0
                                                    }
                                                    value={
                                                        lineInputs[item.id]
                                                            ?.quantity ?? '0'
                                                    }
                                                    onChange={(e) =>
                                                        setLineInputs(
                                                            (prev) => ({
                                                                ...prev,
                                                                [item.id]: {
                                                                    unit_cost:
                                                                        prev[
                                                                            item
                                                                                .id
                                                                        ]
                                                                            ?.unit_cost ??
                                                                        String(
                                                                            item.unit_cost,
                                                                        ),
                                                                    quantity:
                                                                        e.target
                                                                            .value,
                                                                },
                                                            }),
                                                        )
                                                    }
                                                    className="ml-auto h-8 w-24 text-right font-mono"
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {hasOverQuantity && (
                            <p className="text-xs font-medium text-destructive">
                                Una o más líneas superan el saldo pendiente de
                                recepción.
                            </p>
                        )}

                        <div className="space-y-1">
                            <Label>Notas de Recepción</Label>
                            <Input
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder="Ej. Entrega parcial lote 1 conforme"
                            />
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={onClose}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={submitting || hasOverQuantity}
                            >
                                {submitting
                                    ? 'Ingresando...'
                                    : 'Confirmar Recepción al Inventario'}
                            </Button>
                        </DialogFooter>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}
