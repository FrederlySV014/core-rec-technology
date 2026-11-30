import { router, useForm } from '@inertiajs/react';
import { type FormEventHandler, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
    type CountDetail,
    formatInventoryQty,
    type StockItem,
    type WarehouseItem,
} from '@/components/company/inventory/types';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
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
    complete as completeCountRoute,
    show as showCountRoute,
    store as storeCountRoute,
} from '@/routes/company/inventory/counts';
import { update as updateCountItemsRoute } from '@/routes/company/inventory/counts/items';

interface NewCountDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companySlug: string;
    activeWarehouses: WarehouseItem[];
    stockItems: StockItem[];
    onCreated: () => void;
}

export function NewCountDialog({
    open,
    onOpenChange,
    companySlug,
    activeWarehouses,
    stockItems,
    onCreated,
}: NewCountDialogProps) {
    const [scopeMode, setScopeMode] = useState<'all' | 'selected'>('all');
    const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
    const [productSearch, setProductSearch] = useState('');

    const form = useForm<{
        warehouse_id: string;
        product_ids?: number[];
        notes: string;
    }>({
        warehouse_id: '',
        notes: '',
    });

    const activePhysicalItems = useMemo(
        () => stockItems.filter((item) => item.is_active),
        [stockItems],
    );

    const filteredPickerItems = useMemo(() => {
        const needle = productSearch.trim().toLowerCase();
        if (!needle) {
            return activePhysicalItems;
        }
        return activePhysicalItems.filter(
            (item) =>
                item.name.toLowerCase().includes(needle) ||
                item.sku.toLowerCase().includes(needle),
        );
    }, [activePhysicalItems, productSearch]);

    useEffect(() => {
        if (!open) {
            return;
        }
        const primaryWh =
            activeWarehouses.find((w) => w.is_default) ?? activeWarehouses[0];
        form.setData({
            warehouse_id: primaryWh ? String(primaryWh.id) : '',
            notes: '',
        });
        form.clearErrors();
        setScopeMode('all');
        setSelectedProductIds([]);
        setProductSearch('');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const toggleProductSelection = (productId: number) => {
        setSelectedProductIds((prev) =>
            prev.includes(productId)
                ? prev.filter((id) => id !== productId)
                : [...prev, productId],
        );
    };

    const submit: FormEventHandler = (e) => {
        e.preventDefault();

        if (scopeMode === 'selected' && selectedProductIds.length === 0) {
            toast.error('Seleccione al menos un producto para el conteo.');
            return;
        }

        const payload =
            scopeMode === 'selected'
                ? {
                      warehouse_id: form.data.warehouse_id,
                      notes: form.data.notes,
                      product_ids: selectedProductIds,
                  }
                : {
                      warehouse_id: form.data.warehouse_id,
                      notes: form.data.notes,
                  };

        router.post(storeCountRoute.url(companySlug), payload, {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Conteo físico iniciado exitosamente.');
                onOpenChange(false);
                onCreated();
            },
            onError: (errors) => {
                toast.error(
                    Object.values(errors)[0] ??
                        'No se pudo iniciar el conteo físico.',
                );
            },
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Iniciar Conteo Físico</DialogTitle>
                    <DialogDescription>
                        Se tomará una fotografía del stock teórico actual en el
                        almacén seleccionado para conciliarlo contra el conteo
                        real.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label>Almacén *</Label>
                        <select
                            value={form.data.warehouse_id}
                            onChange={(e) =>
                                form.setData('warehouse_id', e.target.value)
                            }
                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                        >
                            {activeWarehouses.map((w) => (
                                <option key={w.id} value={w.id}>
                                    {w.name} ({w.code})
                                </option>
                            ))}
                        </select>
                        <InputError message={form.errors.warehouse_id} />
                    </div>

                    <div className="space-y-2">
                        <Label>Alcance del Conteo</Label>
                        <div className="grid grid-cols-2 gap-2">
                            <Button
                                type="button"
                                variant={
                                    scopeMode === 'all' ? 'default' : 'outline'
                                }
                                size="sm"
                                onClick={() => setScopeMode('all')}
                            >
                                Todo el almacén ({activePhysicalItems.length})
                            </Button>
                            <Button
                                type="button"
                                variant={
                                    scopeMode === 'selected'
                                        ? 'default'
                                        : 'outline'
                                }
                                size="sm"
                                onClick={() => setScopeMode('selected')}
                            >
                                Conteo cíclico ({selectedProductIds.length})
                            </Button>
                        </div>

                        {scopeMode === 'selected' && (
                            <div className="space-y-2 rounded-md border p-2.5">
                                <Input
                                    value={productSearch}
                                    onChange={(e) =>
                                        setProductSearch(e.target.value)
                                    }
                                    placeholder="Filtrar productos por nombre o SKU..."
                                    className="h-8 text-xs"
                                />
                                <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                                    {filteredPickerItems.map((item) => (
                                        <label
                                            key={item.id}
                                            className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-muted/50"
                                        >
                                            <Checkbox
                                                checked={selectedProductIds.includes(
                                                    item.id,
                                                )}
                                                onCheckedChange={() =>
                                                    toggleProductSelection(
                                                        item.id,
                                                    )
                                                }
                                            />
                                            <span className="font-mono text-muted-foreground">
                                                {item.sku}
                                            </span>
                                            <span className="truncate font-medium">
                                                {item.name}
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="space-y-1.5">
                        <Label>Observaciones</Label>
                        <Input
                            value={form.data.notes}
                            onChange={(e) =>
                                form.setData('notes', e.target.value)
                            }
                            placeholder="Ej. Inventario general de cierre mensual"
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
                        <Button type="submit" disabled={form.processing}>
                            {form.processing
                                ? 'Iniciando...'
                                : 'Iniciar Conteo'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

interface CountDetailDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companySlug: string;
    locale: string;
    countId: number | null;
    canAdjustStock: boolean;
    isReadOnly: boolean;
}

export function CountDetailDialog({
    open,
    onOpenChange,
    companySlug,
    locale,
    countId,
    canAdjustStock,
    isReadOnly,
}: CountDetailDialogProps) {
    const [activeCount, setActiveCount] = useState<CountDetail | null>(null);
    const [countInputs, setCountInputs] = useState<
        Record<number, { quantity: string; notes: string }>
    >({});
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);

    const loadDetail = async (id: number) => {
        setLoading(true);
        try {
            const response = await fetch(showCountRoute.url([companySlug, id]), {
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
            });
            if (!response.ok) {
                throw new Error('HTTP error');
            }
            const data = await response.json();
            const detail: CountDetail = data.count;
            setActiveCount(detail);

            const initialInputs: Record<
                number,
                { quantity: string; notes: string }
            > = {};
            for (const item of detail.items) {
                initialInputs[item.product_id] = {
                    quantity:
                        item.counted_quantity !== null
                            ? String(item.counted_quantity)
                            : '',
                    notes: item.notes ?? '',
                };
            }
            setCountInputs(initialInputs);
        } catch {
            toast.error('No se pudo cargar el detalle del conteo físico.');
            setActiveCount(null);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (open && countId !== null) {
            void loadDetail(countId);
        } else if (!open) {
            setActiveCount(null);
            setCountInputs({});
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, countId]);

    const countedStats = useMemo(() => {
        if (!activeCount) {
            return { counted: 0, total: 0, allValid: false };
        }
        let counted = 0;
        for (const item of activeCount.items) {
            const raw = countInputs[item.product_id]?.quantity.trim() ?? '';
            if (raw !== '' && !Number.isNaN(Number(raw)) && Number(raw) >= 0) {
                counted++;
            }
        }
        return {
            counted,
            total: activeCount.items.length,
            allValid:
                activeCount.items.length > 0 &&
                counted === activeCount.items.length,
        };
    }, [activeCount, countInputs]);

    const fillEmptyWithSystem = () => {
        if (!activeCount) {
            return;
        }
        setCountInputs((prev) => {
            const next = { ...prev };
            for (const item of activeCount.items) {
                const current = next[item.product_id] ?? {
                    quantity: '',
                    notes: '',
                };
                if (current.quantity.trim() === '') {
                    next[item.product_id] = {
                        ...current,
                        quantity: String(item.system_quantity),
                    };
                }
            }
            return next;
        });
    };

    const saveCountItems = (thenComplete = false) => {
        if (!activeCount) {
            return;
        }

        const itemsPayload = activeCount.items
            .map((item) => {
                const entry = countInputs[item.product_id];
                const raw = entry?.quantity.trim() ?? '';
                if (raw === '') {
                    return null;
                }
                const parsed = Number(raw);
                if (Number.isNaN(parsed) || parsed < 0) {
                    return null;
                }
                return {
                    product_id: item.product_id,
                    counted_quantity: parsed,
                    notes: entry?.notes.trim() || null,
                };
            })
            .filter(
                (
                    entry,
                ): entry is {
                    product_id: number;
                    counted_quantity: number;
                    notes: string | null;
                } => entry !== null,
            );

        if (itemsPayload.length === 0) {
            toast.error('Ingrese al menos una cantidad física contada.');
            return;
        }

        if (thenComplete && itemsPayload.length < activeCount.items.length) {
            toast.error(
                'Complete todas las cantidades físicas antes de conciliar.',
            );
            return;
        }

        setSaving(true);
        router.put(
            updateCountItemsRoute.url([companySlug, activeCount.id]),
            { items: itemsPayload },
            {
                preserveScroll: true,
                onSuccess: () => {
                    if (thenComplete) {
                        router.post(
                            completeCountRoute.url([
                                companySlug,
                                activeCount.id,
                            ]),
                            {},
                            {
                                preserveScroll: true,
                                onSuccess: () => {
                                    toast.success(
                                        `Conteo ${activeCount.count_number} conciliado y cerrado.`,
                                    );
                                    onOpenChange(false);
                                    setSaving(false);
                                },
                                onError: (errors) => {
                                    toast.error(
                                        Object.values(errors)[0] ??
                                            'Error al conciliar el conteo.',
                                    );
                                    setSaving(false);
                                },
                            },
                        );
                    } else {
                        toast.success('Avance de conteo guardado.');
                        void loadDetail(activeCount.id);
                        setSaving(false);
                    }
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo guardar el avance.',
                    );
                    setSaving(false);
                },
            },
        );
    };

    const canEditItems =
        activeCount?.status === 'in_progress' && canAdjustStock && !isReadOnly;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center justify-between gap-2 pr-6">
                        <span>Conteo Físico {activeCount?.count_number}</span>
                        {activeCount && (
                            <Badge variant="outline" className="font-mono">
                                {countedStats.counted} / {countedStats.total}{' '}
                                contados
                            </Badge>
                        )}
                    </DialogTitle>
                    <DialogDescription>
                        {activeCount
                            ? `${activeCount.warehouse.name} (${activeCount.warehouse.code}) — Estado: ${activeCount.status_label}`
                            : 'Cargando detalle...'}
                    </DialogDescription>
                </DialogHeader>

                {canEditItems && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-xs">
                        <span className="text-muted-foreground">
                            Ingrese únicamente las cantidades verificadas
                            físicamente para cada SKU.
                        </span>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={fillEmptyWithSystem}
                            className="h-7 text-xs"
                        >
                            Completar vacíos con stock sistema
                        </Button>
                    </div>
                )}

                <div className="flex-1 overflow-y-auto">
                    {loading || !activeCount ? (
                        <div className="py-10 text-center text-sm text-muted-foreground">
                            Cargando ítems del conteo...
                        </div>
                    ) : (
                        <table className="w-full text-left text-xs">
                            <thead className="border-b bg-muted/40 font-semibold text-muted-foreground uppercase">
                                <tr>
                                    <th className="px-3 py-2">Producto</th>
                                    <th className="px-3 py-2 text-right">
                                        Sistema
                                    </th>
                                    <th className="px-3 py-2 text-right">
                                        Contado Físico
                                    </th>
                                    <th className="px-3 py-2 text-right">
                                        Diferencia
                                    </th>
                                    <th className="px-3 py-2">Observación</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {activeCount.items.map((item) => {
                                    const entry =
                                        countInputs[item.product_id] ?? {
                                            quantity: '',
                                            notes: '',
                                        };
                                    const rawVal = entry.quantity.trim();
                                    const hasValue =
                                        rawVal !== '' &&
                                        !Number.isNaN(Number(rawVal));
                                    const diff = hasValue
                                        ? Number(rawVal) - item.system_quantity
                                        : item.difference;

                                    return (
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
                                                {formatInventoryQty(
                                                    item.system_quantity,
                                                    locale,
                                                    4,
                                                )}
                                            </td>
                                            <td className="px-3 py-2 text-right">
                                                {canEditItems ? (
                                                    <Input
                                                        type="number"
                                                        step="any"
                                                        min="0"
                                                        placeholder="Sin contar"
                                                        value={entry.quantity}
                                                        onChange={(e) =>
                                                            setCountInputs(
                                                                (prev) => ({
                                                                    ...prev,
                                                                    [item.product_id]:
                                                                        {
                                                                            quantity:
                                                                                e
                                                                                    .target
                                                                                    .value,
                                                                            notes:
                                                                                prev[
                                                                                    item
                                                                                        .product_id
                                                                                ]
                                                                                    ?.notes ??
                                                                                '',
                                                                        },
                                                                }),
                                                            )
                                                        }
                                                        className="ml-auto h-8 w-28 text-right font-mono"
                                                    />
                                                ) : (
                                                    <span className="font-mono font-semibold">
                                                        {item.counted_quantity ??
                                                            '—'}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono font-semibold">
                                                {diff !== null ? (
                                                    <span
                                                        className={
                                                            diff > 0
                                                                ? 'text-emerald-600'
                                                                : diff < 0
                                                                  ? 'text-destructive'
                                                                  : 'text-muted-foreground'
                                                        }
                                                    >
                                                        {diff > 0 ? '+' : ''}
                                                        {diff.toFixed(2)}
                                                    </span>
                                                ) : (
                                                    <span className="text-muted-foreground">
                                                        —
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-2">
                                                {canEditItems ? (
                                                    <Input
                                                        value={entry.notes}
                                                        placeholder="Opcional"
                                                        onChange={(e) =>
                                                            setCountInputs(
                                                                (prev) => ({
                                                                    ...prev,
                                                                    [item.product_id]:
                                                                        {
                                                                            quantity:
                                                                                prev[
                                                                                    item
                                                                                        .product_id
                                                                                ]
                                                                                    ?.quantity ??
                                                                                '',
                                                                            notes:
                                                                                e
                                                                                    .target
                                                                                    .value,
                                                                        },
                                                                }),
                                                            )
                                                        }
                                                        className="h-8 text-xs"
                                                    />
                                                ) : (
                                                    <span className="text-muted-foreground">
                                                        {item.notes || '—'}
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>
                <DialogFooter className="border-t pt-2">
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                    >
                        Cerrar
                    </Button>
                    {canEditItems && (
                        <>
                            <Button
                                variant="secondary"
                                disabled={
                                    saving || countedStats.counted === 0
                                }
                                onClick={() => saveCountItems(false)}
                            >
                                Guardar Avance
                            </Button>
                            <Button
                                disabled={saving || !countedStats.allValid}
                                onClick={() => saveCountItems(true)}
                            >
                                {saving
                                    ? 'Conciliando...'
                                    : 'Conciliar y Cerrar Conteo'}
                            </Button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
