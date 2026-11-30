import { router } from '@inertiajs/react';
import { Plus, Trash2 } from 'lucide-react';
import { type FormEventHandler, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
    formatPurchaseMoney,
    type ProductOption,
    type PurchaseCurrency,
    type SupplierItem,
    type WarehouseOption,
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
import { Label } from '@/components/ui/label';
import { store as storeOrderRoute } from '@/routes/company/purchases/orders';
import { store as storeQuoteRoute } from '@/routes/company/purchases/quotes';

interface DraftLine {
    product_id: string;
    quantity: string;
    unit_cost: string;
}

interface DocumentFormDialogProps {
    mode: 'quote' | 'order' | null;
    onClose: () => void;
    companySlug: string;
    companyCurrency: PurchaseCurrency;
    activeSuppliers: SupplierItem[];
    activeWarehouses: WarehouseOption[];
    products: ProductOption[];
    onCreated: (tab: 'quotes' | 'orders') => void;
}

export function DocumentFormDialog({
    mode,
    onClose,
    companySlug,
    companyCurrency,
    activeSuppliers,
    activeWarehouses,
    products,
    onCreated,
}: DocumentFormDialogProps) {
    const [supplierId, setSupplierId] = useState('');
    const [warehouseId, setWarehouseId] = useState('');
    const [currencyCode, setCurrencyCode] = useState(companyCurrency.code);
    const [docDate, setDocDate] = useState('');
    const [notes, setNotes] = useState('');
    const [lines, setLines] = useState<DraftLine[]>([]);
    const [submitting, setSubmitting] = useState(false);

    const currencyOptions = useMemo(() => {
        const codes = new Set<string>([companyCurrency.code, 'PEN', 'USD']);
        return Array.from(codes);
    }, [companyCurrency.code]);

    useEffect(() => {
        if (!mode) {
            return;
        }
        const defaultWh =
            activeWarehouses.find((w) => w.is_default) ?? activeWarehouses[0];
        const firstSupplier = activeSuppliers[0];
        const firstProduct = products[0];

        setSupplierId(firstSupplier ? String(firstSupplier.id) : '');
        setWarehouseId(defaultWh ? String(defaultWh.id) : '');
        setCurrencyCode(companyCurrency.code);
        setDocDate('');
        setNotes('');
        setLines(
            firstProduct
                ? [
                      {
                          product_id: String(firstProduct.id),
                          quantity: '1',
                          unit_cost: String(firstProduct.cost_price || 0),
                      },
                  ]
                : [],
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode]);

    const summary = useMemo(() => {
        let subtotal = 0;
        let tax = 0;

        for (const line of lines) {
            const qty = Math.max(0, Number(line.quantity || 0));
            const unitCost = Math.max(0, Number(line.unit_cost || 0));
            const prod = products.find(
                (p) => String(p.id) === line.product_id,
            );
            const lineSubtotal = unitCost * qty;
            const isTaxable =
                (prod?.tax_classification ?? 'taxable_18') === 'taxable_18';
            const lineTax = isTaxable ? lineSubtotal * 0.18 : 0;

            subtotal += lineSubtotal;
            tax += lineTax;
        }

        return {
            subtotal,
            tax,
            total: subtotal + tax,
        };
    }, [lines, products]);

    const addLine = () => {
        const firstProduct = products[0];
        if (!firstProduct) {
            return;
        }
        setLines((prev) => [
            ...prev,
            {
                product_id: String(firstProduct.id),
                quantity: '1',
                unit_cost: String(firstProduct.cost_price || 0),
            },
        ]);
    };

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        if (!mode || lines.length === 0 || !supplierId || !warehouseId) {
            toast.error(
                'Complete proveedor, almacén y al menos una línea de producto.',
            );
            return;
        }

        setSubmitting(true);
        const endpoint =
            mode === 'quote'
                ? storeQuoteRoute.url(companySlug)
                : storeOrderRoute.url(companySlug);

        const payload = {
            supplier_id: Number(supplierId),
            warehouse_id: Number(warehouseId),
            currency_code: currencyCode,
            notes: notes || null,
            ...(mode === 'quote'
                ? { valid_until: docDate || null }
                : { expected_date: docDate || null }),
            items: lines.map((line) => ({
                product_id: Number(line.product_id),
                quantity: Number(line.quantity),
                unit_cost: Number(line.unit_cost),
            })),
        };

        router.post(endpoint, payload, {
            preserveScroll: true,
            onSuccess: () => {
                toast.success(
                    mode === 'quote'
                        ? 'Cotización de compra registrada.'
                        : 'Orden de compra creada en borrador.',
                );
                onClose();
                onCreated(mode === 'quote' ? 'quotes' : 'orders');
            },
            onError: (errors) => {
                toast.error(
                    Object.values(errors)[0] ??
                        'No se pudo registrar el documento de compra.',
                );
            },
            onFinish: () => setSubmitting(false),
        });
    };

    const missingPrerequisites =
        activeSuppliers.length === 0 ||
        activeWarehouses.length === 0 ||
        products.length === 0;

    return (
        <Dialog open={mode !== null} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>
                        {mode === 'quote'
                            ? 'Nueva Cotización de Compra'
                            : 'Nueva Orden de Compra'}
                    </DialogTitle>
                    <DialogDescription>
                        Este documento no modifica existencias; solo las
                        recepciones de mercadería generan ingresos al inventario.
                    </DialogDescription>
                </DialogHeader>

                {missingPrerequisites && (
                    <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                        Para emitir documentos de compra necesitas al menos un
                        proveedor activo, un almacén activo y un producto activo
                        en el catálogo.
                    </div>
                )}

                <form
                    onSubmit={submit}
                    className="flex flex-1 flex-col gap-4 overflow-y-auto"
                >
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <Label>Proveedor *</Label>
                            <select
                                value={supplierId}
                                onChange={(e) => setSupplierId(e.target.value)}
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                            >
                                <option value="" disabled>
                                    Seleccione proveedor
                                </option>
                                {activeSuppliers.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-1">
                            <Label>Almacén Destino *</Label>
                            <select
                                value={warehouseId}
                                onChange={(e) => setWarehouseId(e.target.value)}
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                            >
                                <option value="" disabled>
                                    Seleccione almacén
                                </option>
                                {activeWarehouses.map((w) => (
                                    <option key={w.id} value={w.id}>
                                        {w.name} ({w.code})
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <Label>Moneda</Label>
                            <select
                                value={currencyCode}
                                onChange={(e) =>
                                    setCurrencyCode(e.target.value)
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                            >
                                {currencyOptions.map((code) => (
                                    <option key={code} value={code}>
                                        {code}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-1">
                            <Label>
                                {mode === 'quote'
                                    ? 'Válida hasta'
                                    : 'Fecha esperada'}
                            </Label>
                            <Input
                                type="date"
                                value={docDate}
                                onChange={(e) => setDocDate(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <Label>Productos *</Label>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={products.length === 0}
                                onClick={addLine}
                                className="h-7 gap-1 text-xs"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Agregar Línea
                            </Button>
                        </div>
                        {lines.map((line, idx) => {
                            const selectedProd = products.find(
                                (p) => String(p.id) === line.product_id,
                            );

                            return (
                                <div
                                    key={idx}
                                    className="grid grid-cols-12 items-center gap-2"
                                >
                                    <div className="col-span-6 space-y-1">
                                        <select
                                            value={line.product_id}
                                            onChange={(e) => {
                                                const prod = products.find(
                                                    (p) =>
                                                        String(p.id) ===
                                                        e.target.value,
                                                );
                                                setLines((prev) =>
                                                    prev.map((l, i) =>
                                                        i === idx
                                                            ? {
                                                                  ...l,
                                                                  product_id:
                                                                      e.target
                                                                          .value,
                                                                  unit_cost:
                                                                      prod
                                                                          ? String(
                                                                                prod.cost_price,
                                                                            )
                                                                          : l.unit_cost,
                                                              }
                                                            : l,
                                                    ),
                                                );
                                            }}
                                            className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                                        >
                                            {products.map((p) => (
                                                <option key={p.id} value={p.id}>
                                                    {p.sku} — {p.name}
                                                </option>
                                            ))}
                                        </select>
                                        {selectedProd?.item_type ===
                                            'service' && (
                                            <Badge
                                                variant="outline"
                                                className="px-1.5 py-0 text-[10px]"
                                            >
                                                Servicio (sin ingreso físico)
                                            </Badge>
                                        )}
                                    </div>
                                    <Input
                                        type="number"
                                        step="any"
                                        min="0.0001"
                                        value={line.quantity}
                                        onChange={(e) =>
                                            setLines((prev) =>
                                                prev.map((l, i) =>
                                                    i === idx
                                                        ? {
                                                              ...l,
                                                              quantity:
                                                                  e.target
                                                                      .value,
                                                          }
                                                        : l,
                                                ),
                                            )
                                        }
                                        placeholder="Cant."
                                        className="col-span-2 h-9 text-xs"
                                    />
                                    <Input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={line.unit_cost}
                                        onChange={(e) =>
                                            setLines((prev) =>
                                                prev.map((l, i) =>
                                                    i === idx
                                                        ? {
                                                              ...l,
                                                              unit_cost:
                                                                  e.target
                                                                      .value,
                                                          }
                                                        : l,
                                                ),
                                            )
                                        }
                                        placeholder="Costo"
                                        className="col-span-3 h-9 text-xs"
                                    />
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        disabled={lines.length === 1}
                                        className="col-span-1 h-8 w-8 text-destructive"
                                        onClick={() =>
                                            setLines((prev) =>
                                                prev.filter(
                                                    (_, i) => i !== idx,
                                                ),
                                            )
                                        }
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            );
                        })}
                    </div>

                    <div className="space-y-1">
                        <Label>Notas</Label>
                        <Input
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Condiciones de entrega u observaciones..."
                        />
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-md border bg-muted/30 p-3 text-xs">
                        <div>
                            <span className="text-muted-foreground">
                                Subtotal:
                            </span>
                            <div className="font-mono font-semibold">
                                {formatPurchaseMoney(
                                    summary.subtotal,
                                    currencyCode,
                                    companyCurrency,
                                )}
                            </div>
                        </div>
                        <div>
                            <span className="text-muted-foreground">
                                IGV estimado:
                            </span>
                            <div className="font-mono font-semibold">
                                {formatPurchaseMoney(
                                    summary.tax,
                                    currencyCode,
                                    companyCurrency,
                                )}
                            </div>
                        </div>
                        <div className="text-right">
                            <span className="text-muted-foreground">
                                Total estimado:
                            </span>
                            <div className="font-mono text-sm font-bold">
                                {formatPurchaseMoney(
                                    summary.total,
                                    currencyCode,
                                    companyCurrency,
                                )}
                            </div>
                        </div>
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
                            disabled={submitting || missingPrerequisites}
                        >
                            {submitting ? 'Guardando...' : 'Registrar'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
