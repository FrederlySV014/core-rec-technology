import { useForm } from '@inertiajs/react';
import { type FormEventHandler, useEffect } from 'react';
import { toast } from 'sonner';
import {
    formatInventoryQty,
    type InventoryCurrency,
    type StockItem,
    type WarehouseItem,
} from '@/components/company/inventory/types';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
    adjust as adjustRoute,
    thresholds as thresholdsRoute,
    transfer as transferRoute,
} from '@/routes/company/inventory';
import {
    store as storeWarehouseRoute,
    update as updateWarehouseRoute,
} from '@/routes/company/inventory/warehouses';

interface AdjustStockDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companySlug: string;
    currency: InventoryCurrency;
    stockItems: StockItem[];
    activeWarehouses: WarehouseItem[];
    initialProduct: StockItem | null;
    initialWarehouseId?: number;
}

export function AdjustStockDialog({
    open,
    onOpenChange,
    companySlug,
    currency,
    stockItems,
    activeWarehouses,
    initialProduct,
    initialWarehouseId,
}: AdjustStockDialogProps) {
    const form = useForm({
        product_id: '',
        warehouse_id: '',
        type: 'adjustment_in',
        quantity: '1',
        unit_cost: '',
        notes: '',
    });

    useEffect(() => {
        if (!open) {
            return;
        }
        const selectedProd = initialProduct ?? stockItems[0] ?? null;
        const primaryWh =
            (initialWarehouseId
                ? activeWarehouses.find((w) => w.id === initialWarehouseId)
                : undefined) ??
            activeWarehouses.find((w) => w.is_default) ??
            activeWarehouses[0];

        form.setData({
            product_id: selectedProd ? String(selectedProd.id) : '',
            warehouse_id: primaryWh ? String(primaryWh.id) : '',
            type: 'adjustment_in',
            quantity: '1',
            unit_cost:
                selectedProd?.cost_price !== null &&
                selectedProd?.cost_price !== undefined
                    ? String(selectedProd.cost_price)
                    : '',
            notes: '',
        });
        form.clearErrors();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, initialProduct?.id, initialWarehouseId]);

    const currentProduct = stockItems.find(
        (p) => String(p.id) === form.data.product_id,
    );
    const currentWarehouseStock = currentProduct?.stocks.find(
        (s) => String(s.warehouse_id) === form.data.warehouse_id,
    );

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        form.post(adjustRoute.url(companySlug), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Movimiento de inventario registrado.');
                onOpenChange(false);
            },
            onError: () => {
                toast.error('Revise los datos del movimiento.');
            },
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Ajuste o Devolución de Inventario</DialogTitle>
                    <DialogDescription>
                        Registre ajustes manuales, saldos iniciales o
                        devoluciones con cálculo atómico de Kardex.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={submit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="adjust_product">Producto *</Label>
                        <select
                            id="adjust_product"
                            value={form.data.product_id}
                            onChange={(e) => {
                                const p = stockItems.find(
                                    (item) =>
                                        String(item.id) === e.target.value,
                                );
                                form.setData((prev) => ({
                                    ...prev,
                                    product_id: e.target.value,
                                    unit_cost:
                                        p?.cost_price !== null &&
                                        p?.cost_price !== undefined
                                            ? String(p.cost_price)
                                            : prev.unit_cost,
                                }));
                            }}
                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
                        >
                            <option value="" disabled>
                                Seleccione un producto
                            </option>
                            {stockItems.map((prod) => (
                                <option key={prod.id} value={prod.id}>
                                    {prod.sku} — {prod.name} (
                                    {prod.unit_of_measure.code})
                                </option>
                            ))}
                        </select>
                        <InputError message={form.errors.product_id} />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="adjust_warehouse">
                            Almacén / Sede Física *
                        </Label>
                        <select
                            id="adjust_warehouse"
                            value={form.data.warehouse_id}
                            onChange={(e) =>
                                form.setData('warehouse_id', e.target.value)
                            }
                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
                        >
                            <option value="" disabled>
                                Seleccione un almacén
                            </option>
                            {activeWarehouses.map((wh) => (
                                <option key={wh.id} value={wh.id}>
                                    {wh.name} ({wh.code}){' '}
                                    {wh.is_default ? '— Predeterminado' : ''}
                                </option>
                            ))}
                        </select>
                        {currentProduct && form.data.warehouse_id && (
                            <p className="text-[11px] text-muted-foreground">
                                Stock actual en esta sede:{' '}
                                <span className="font-mono font-semibold text-foreground">
                                    {formatInventoryQty(
                                        currentWarehouseStock?.current_quantity ??
                                            0,
                                        currency.locale,
                                    )}{' '}
                                    {currentProduct.unit_of_measure.code}
                                </span>
                            </p>
                        )}
                        <InputError message={form.errors.warehouse_id} />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="adjust_type">Tipo de Operación *</Label>
                        <select
                            id="adjust_type"
                            value={form.data.type}
                            onChange={(e) =>
                                form.setData('type', e.target.value)
                            }
                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
                        >
                            <option value="adjustment_in">
                                Ajuste Positivo (+ Sobrante / Corrección)
                            </option>
                            <option value="adjustment_out">
                                Ajuste Negativo (- Merma / Daño / Faltante)
                            </option>
                            <option value="return_in">
                                Devolución de Cliente (+ Reingreso)
                            </option>
                            <option value="return_out">
                                Devolución a Proveedor (- Salida)
                            </option>
                            <option value="initial">
                                Saldo Inicial de Inventario (+)
                            </option>
                        </select>
                        <InputError message={form.errors.type} />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="adjust_quantity">Cantidad *</Label>
                            <Input
                                id="adjust_quantity"
                                type="number"
                                step="any"
                                min="0.0001"
                                value={form.data.quantity}
                                onChange={(e) =>
                                    form.setData('quantity', e.target.value)
                                }
                            />
                            <InputError message={form.errors.quantity} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="adjust_unit_cost">
                                Costo Unit. ({currency.symbol})
                            </Label>
                            <Input
                                id="adjust_unit_cost"
                                type="number"
                                step="0.01"
                                min="0"
                                value={form.data.unit_cost}
                                onChange={(e) =>
                                    form.setData('unit_cost', e.target.value)
                                }
                                placeholder="Opcional"
                            />
                            <InputError message={form.errors.unit_cost} />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="adjust_notes">
                            Motivo / Justificación
                        </Label>
                        <textarea
                            id="adjust_notes"
                            rows={2}
                            value={form.data.notes}
                            onChange={(e) =>
                                form.setData('notes', e.target.value)
                            }
                            placeholder="Ej. Devolución por cambio de modelo / Merma..."
                            className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs"
                        />
                        <InputError message={form.errors.notes} />
                    </div>

                    <DialogFooter className="pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancelar
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing
                                ? 'Registrando...'
                                : 'Confirmar Movimiento'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

interface TransferStockDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companySlug: string;
    locale: string;
    stockItems: StockItem[];
    activeWarehouses: WarehouseItem[];
}

export function TransferStockDialog({
    open,
    onOpenChange,
    companySlug,
    locale,
    stockItems,
    activeWarehouses,
}: TransferStockDialogProps) {
    const form = useForm({
        product_id: '',
        source_warehouse_id: '',
        destination_warehouse_id: '',
        quantity: '1',
        notes: '',
    });

    useEffect(() => {
        if (!open) {
            return;
        }
        const sourceWh =
            activeWarehouses.find((w) => w.is_default) ?? activeWarehouses[0];
        const destWh =
            activeWarehouses.find((w) => w.id !== sourceWh?.id) ??
            activeWarehouses[0];

        form.setData({
            product_id: stockItems[0] ? String(stockItems[0].id) : '',
            source_warehouse_id: sourceWh ? String(sourceWh.id) : '',
            destination_warehouse_id: destWh ? String(destWh.id) : '',
            quantity: '1',
            notes: '',
        });
        form.clearErrors();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const selectedProduct = stockItems.find(
        (p) => String(p.id) === form.data.product_id,
    );
    const sourceStock = selectedProduct?.stocks.find(
        (s) => String(s.warehouse_id) === form.data.source_warehouse_id,
    );
    const availableQty = sourceStock?.current_quantity ?? 0;
    const sameWarehouse =
        form.data.source_warehouse_id !== '' &&
        form.data.source_warehouse_id === form.data.destination_warehouse_id;
    const exceedsAvailable =
        Number(form.data.quantity || 0) > availableQty + 0.00001;

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        form.post(transferRoute.url(companySlug), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Transferencia entre almacenes completada.');
                onOpenChange(false);
            },
            onError: () => {
                toast.error('No se pudo completar la transferencia.');
            },
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Transferencia entre Almacenes</DialogTitle>
                    <DialogDescription>
                        Traslade existencias entre dos sedes activas en una sola
                        transacción atómica de Kardex.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label>Producto *</Label>
                        <select
                            value={form.data.product_id}
                            onChange={(e) =>
                                form.setData('product_id', e.target.value)
                            }
                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                        >
                            <option value="" disabled>
                                Seleccione producto
                            </option>
                            {stockItems.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.sku} — {p.name}
                                </option>
                            ))}
                        </select>
                        <InputError message={form.errors.product_id} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label>Almacén Origen *</Label>
                            <select
                                value={form.data.source_warehouse_id}
                                onChange={(e) =>
                                    form.setData(
                                        'source_warehouse_id',
                                        e.target.value,
                                    )
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                            >
                                {activeWarehouses.map((w) => (
                                    <option key={w.id} value={w.id}>
                                        {w.name} ({w.code})
                                    </option>
                                ))}
                            </select>
                            <InputError
                                message={form.errors.source_warehouse_id}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Almacén Destino *</Label>
                            <select
                                value={form.data.destination_warehouse_id}
                                onChange={(e) =>
                                    form.setData(
                                        'destination_warehouse_id',
                                        e.target.value,
                                    )
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                            >
                                {activeWarehouses.map((w) => (
                                    <option key={w.id} value={w.id}>
                                        {w.name} ({w.code})
                                    </option>
                                ))}
                            </select>
                            <InputError
                                message={form.errors.destination_warehouse_id}
                            />
                        </div>
                    </div>

                    {selectedProduct && (
                        <div className="rounded border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                            Disponible en origen:{' '}
                            <strong className="font-mono text-foreground">
                                {formatInventoryQty(availableQty, locale)}{' '}
                                {selectedProduct.unit_of_measure.code}
                            </strong>
                        </div>
                    )}

                    {sameWarehouse && (
                        <p className="text-xs font-medium text-destructive">
                            El almacén de destino debe ser distinto al almacén
                            de origen.
                        </p>
                    )}

                    <div className="space-y-1.5">
                        <Label>Cantidad *</Label>
                        <Input
                            type="number"
                            step="any"
                            min="0.0001"
                            value={form.data.quantity}
                            onChange={(e) =>
                                form.setData('quantity', e.target.value)
                            }
                        />
                        {exceedsAvailable && (
                            <p className="text-xs text-amber-600 dark:text-amber-400">
                                La cantidad supera el stock disponible en el
                                almacén de origen.
                            </p>
                        )}
                        <InputError message={form.errors.quantity} />
                    </div>
                    <div className="space-y-1.5">
                        <Label>Notas</Label>
                        <Input
                            value={form.data.notes}
                            onChange={(e) =>
                                form.setData('notes', e.target.value)
                            }
                            placeholder="Ej. Reabastecimiento semanal"
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            disabled={form.processing || sameWarehouse}
                        >
                            {form.processing
                                ? 'Transfiriendo...'
                                : 'Confirmar Transferencia'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

interface ThresholdsDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companySlug: string;
    product: StockItem | null;
    warehouses: WarehouseItem[];
    initialWarehouseId?: number;
}

export function ThresholdsDialog({
    open,
    onOpenChange,
    companySlug,
    product,
    warehouses,
    initialWarehouseId,
}: ThresholdsDialogProps) {
    const form = useForm({
        product_id: '',
        warehouse_id: '',
        min_quantity: '0',
        max_quantity: '',
    });

    const resolveWarehouseThresholds = (
        targetProduct: StockItem | null,
        whId: string,
    ) => {
        const stock = targetProduct?.stocks.find(
            (s) => String(s.warehouse_id) === whId,
        );
        return {
            min_quantity: stock ? String(stock.min_quantity) : '0',
            max_quantity:
                stock && stock.max_quantity !== null
                    ? String(stock.max_quantity)
                    : '',
        };
    };

    useEffect(() => {
        if (!open || !product) {
            return;
        }
        const primaryWh =
            (initialWarehouseId
                ? warehouses.find((w) => w.id === initialWarehouseId)
                : undefined) ??
            warehouses.find((w) => w.is_default) ??
            warehouses[0];

        const whIdStr = primaryWh ? String(primaryWh.id) : '';
        const thresholds = resolveWarehouseThresholds(product, whIdStr);

        form.setData({
            product_id: String(product.id),
            warehouse_id: whIdStr,
            ...thresholds,
        });
        form.clearErrors();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, product?.id, initialWarehouseId]);

    const handleWarehouseChange = (newWhId: string) => {
        const thresholds = resolveWarehouseThresholds(product, newWhId);
        form.setData((prev) => ({
            ...prev,
            warehouse_id: newWhId,
            ...thresholds,
        }));
    };

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        form.post(thresholdsRoute.url(companySlug), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Umbrales de alerta actualizados.');
                onOpenChange(false);
            },
            onError: () => {
                toast.error('Revise los umbrales ingresados.');
            },
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>
                        Umbrales de Alerta de Stock (Mín / Máx)
                    </DialogTitle>
                    <DialogDescription>
                        {product
                            ? `${product.name} (${product.sku}) — Configure límites de reposición y sobrestock por almacén.`
                            : 'Configure los límites de reposición y sobrestock por almacén.'}
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label>Almacén *</Label>
                        <select
                            value={form.data.warehouse_id}
                            onChange={(e) =>
                                handleWarehouseChange(e.target.value)
                            }
                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                        >
                            {warehouses.map((w) => (
                                <option key={w.id} value={w.id}>
                                    {w.name} ({w.code})
                                </option>
                            ))}
                        </select>
                        <InputError message={form.errors.warehouse_id} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label>Stock Mínimo *</Label>
                            <Input
                                type="number"
                                step="any"
                                min="0"
                                value={form.data.min_quantity}
                                onChange={(e) =>
                                    form.setData('min_quantity', e.target.value)
                                }
                            />
                            <InputError message={form.errors.min_quantity} />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Stock Máximo (Opcional)</Label>
                            <Input
                                type="number"
                                step="any"
                                min="0"
                                value={form.data.max_quantity}
                                onChange={(e) =>
                                    form.setData('max_quantity', e.target.value)
                                }
                                placeholder="Sin límite"
                            />
                            <InputError message={form.errors.max_quantity} />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancelar
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing
                                ? 'Guardando...'
                                : 'Guardar Umbrales'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

interface WarehouseFormDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companySlug: string;
    editingWarehouse: WarehouseItem | null;
    existingCount: number;
}

export function WarehouseFormDialog({
    open,
    onOpenChange,
    companySlug,
    editingWarehouse,
    existingCount,
}: WarehouseFormDialogProps) {
    const form = useForm({
        name: '',
        code: '',
        address: '',
        is_default: false,
        is_active: true,
    });

    useEffect(() => {
        if (!open) {
            return;
        }
        if (editingWarehouse) {
            form.setData({
                name: editingWarehouse.name,
                code: editingWarehouse.code,
                address: editingWarehouse.address || '',
                is_default: editingWarehouse.is_default,
                is_active: editingWarehouse.is_active,
            });
        } else {
            form.setData({
                name: '',
                code: '',
                address: '',
                is_default: existingCount === 0,
                is_active: true,
            });
        }
        form.clearErrors();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, editingWarehouse?.id]);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        if (editingWarehouse) {
            form.put(
                updateWarehouseRoute.url([companySlug, editingWarehouse.id]),
                {
                    preserveScroll: true,
                    onSuccess: () => {
                        toast.success('Almacén actualizado exitosamente.');
                        onOpenChange(false);
                    },
                    onError: () => {
                        toast.error('No se pudo actualizar el almacén.');
                    },
                },
            );
        } else {
            form.post(storeWarehouseRoute.url(companySlug), {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Almacén creado exitosamente.');
                    onOpenChange(false);
                },
                onError: () => {
                    toast.error('No se pudo crear el almacén.');
                },
            });
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>
                        {editingWarehouse
                            ? 'Editar Almacén / Sede'
                            : 'Registrar Nuevo Almacén'}
                    </DialogTitle>
                    <DialogDescription>
                        Configure las sedes físicas y depósitos para el control
                        de inventario multisede.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={submit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="warehouse_name">
                            Nombre de la Sede / Almacén *
                        </Label>
                        <Input
                            id="warehouse_name"
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                            placeholder="Ej. Almacén Central Lima"
                        />
                        <InputError message={form.errors.name} />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="warehouse_code">Código Único *</Label>
                        <Input
                            id="warehouse_code"
                            value={form.data.code}
                            onChange={(e) =>
                                form.setData(
                                    'code',
                                    e.target.value.toUpperCase(),
                                )
                            }
                            placeholder="Ej. ALM-01"
                        />
                        <InputError message={form.errors.code} />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="warehouse_address">
                            Dirección Física
                        </Label>
                        <Input
                            id="warehouse_address"
                            value={form.data.address}
                            onChange={(e) =>
                                form.setData('address', e.target.value)
                            }
                            placeholder="Ej. Av. Nicolás de Piérola 1234, Lima"
                        />
                        <InputError message={form.errors.address} />
                    </div>

                    <div className="space-y-1.5 pt-1">
                        <div className="flex items-center space-x-2">
                            <Checkbox
                                id="warehouse_default"
                                checked={form.data.is_default}
                                disabled={Boolean(editingWarehouse?.is_default)}
                                onCheckedChange={(checked) =>
                                    form.setData('is_default', Boolean(checked))
                                }
                            />
                            <Label
                                htmlFor="warehouse_default"
                                className="cursor-pointer text-sm leading-none font-medium"
                            >
                                Marcar como almacén predeterminado para ventas y
                                compras
                            </Label>
                        </div>
                        {editingWarehouse?.is_default && (
                            <p className="text-[11px] text-muted-foreground">
                                Este almacén es el principal. Para cambiarlo,
                                marca otro almacén como principal en la tabla.
                            </p>
                        )}
                        <InputError message={form.errors.is_default} />
                    </div>

                    <DialogFooter className="pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancelar
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing
                                ? 'Guardando...'
                                : editingWarehouse
                                  ? 'Actualizar Almacén'
                                  : 'Crear Almacén'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
