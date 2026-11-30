import { Eye, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
    formatPurchaseMoney,
    type PurchaseCurrency,
    type PurchaseReceiptSummary,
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

interface ReceiptsTabProps {
    currency: PurchaseCurrency;
    receipts: PurchaseReceiptSummary[];
}

export function ReceiptsTab({ currency, receipts }: ReceiptsTabProps) {
    const [search, setSearch] = useState('');
    const [detailReceipt, setDetailReceipt] =
        useState<PurchaseReceiptSummary | null>(null);

    const filteredReceipts = useMemo(() => {
        const needle = search.trim().toLowerCase();
        if (!needle) {
            return receipts;
        }
        return receipts.filter(
            (r) =>
                r.receipt_number.toLowerCase().includes(needle) ||
                r.order_number.toLowerCase().includes(needle) ||
                r.supplier_name.toLowerCase().includes(needle) ||
                (r.supplier_document_number &&
                    r.supplier_document_number.toLowerCase().includes(needle)),
        );
    }, [receipts, search]);

    return (
        <div className="space-y-4">
            <div className="relative max-w-sm">
                <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar recepción, OC, proveedor o guía..."
                    className="pl-8"
                />
            </div>

            <div className="rounded-md border bg-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                            <tr>
                                <th className="px-4 py-3">N° Recepción</th>
                                <th className="px-4 py-3">Orden de Compra</th>
                                <th className="px-4 py-3">Proveedor</th>
                                <th className="px-4 py-3">Almacén Ingreso</th>
                                <th className="px-4 py-3">Guía / Doc.</th>
                                <th className="px-4 py-3 text-right">
                                    Unidades Recibidas
                                </th>
                                <th className="px-4 py-3 text-center">
                                    Detalle
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {filteredReceipts.length > 0 ? (
                                filteredReceipts.map((r) => (
                                    <tr
                                        key={r.id}
                                        className="hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3">
                                            <div className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                                {r.receipt_number}
                                            </div>
                                            <div className="text-[11px] text-muted-foreground">
                                                {new Date(
                                                    r.received_at,
                                                ).toLocaleString(
                                                    currency.locale,
                                                    {
                                                        dateStyle: 'short',
                                                        timeStyle: 'short',
                                                    },
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 font-mono">
                                            {r.order_number}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div>{r.supplier_name}</div>
                                            {r.creator && (
                                                <div className="text-[11px] text-muted-foreground">
                                                    Por: {r.creator.name}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            {r.warehouse.name} (
                                            {r.warehouse.code})
                                        </td>
                                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                            {r.supplier_document_number || '—'}
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono font-semibold">
                                            +{r.total_units}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-8 gap-1 text-xs"
                                                onClick={() =>
                                                    setDetailReceipt(r)
                                                }
                                            >
                                                <Eye className="h-3.5 w-3.5" />
                                                Ver ítems ({r.items_count})
                                            </Button>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td
                                        colSpan={7}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        No se encontraron recepciones de
                                        mercadería.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <Dialog
                open={detailReceipt !== null}
                onOpenChange={(open) => !open && setDetailReceipt(null)}
            >
                <DialogContent className="sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>
                            Recepción {detailReceipt?.receipt_number}
                        </DialogTitle>
                        <DialogDescription>
                            {detailReceipt
                                ? `${detailReceipt.order_number} — ${detailReceipt.supplier_name} (${detailReceipt.warehouse.name})`
                                : ''}
                        </DialogDescription>
                    </DialogHeader>
                    {detailReceipt && (
                        <div className="space-y-3 text-xs">
                            <div className="grid grid-cols-2 gap-2 rounded-md border bg-muted/30 p-3">
                                <div>
                                    <span className="text-muted-foreground">
                                        Documento proveedor:{' '}
                                    </span>
                                    <strong className="font-mono">
                                        {detailReceipt.supplier_document_number ||
                                            '—'}
                                    </strong>
                                </div>
                                <div>
                                    <span className="text-muted-foreground">
                                        Fecha recepción:{' '}
                                    </span>
                                    <strong className="font-mono">
                                        {new Date(
                                            detailReceipt.received_at,
                                        ).toLocaleString(currency.locale, {
                                            dateStyle: 'short',
                                            timeStyle: 'short',
                                        })}
                                    </strong>
                                </div>
                            </div>

                            {detailReceipt.items &&
                                detailReceipt.items.length > 0 && (
                                    <div className="rounded-md border">
                                        <table className="w-full text-left text-xs">
                                            <thead className="border-b bg-muted/40 font-semibold text-muted-foreground uppercase">
                                                <tr>
                                                    <th className="px-3 py-2">
                                                        Producto
                                                    </th>
                                                    <th className="px-3 py-2 text-right">
                                                        Recibido
                                                    </th>
                                                    <th className="px-3 py-2 text-right">
                                                        Costo Unit.
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y">
                                                {detailReceipt.items.map(
                                                    (item) => (
                                                        <tr key={item.id}>
                                                            <td className="px-3 py-2">
                                                                <div className="font-semibold">
                                                                    {
                                                                        item.product_name
                                                                    }
                                                                </div>
                                                                <div className="font-mono text-[10px] text-muted-foreground">
                                                                    {
                                                                        item.product_sku
                                                                    }
                                                                </div>
                                                            </td>
                                                            <td className="px-3 py-2 text-right font-mono font-semibold">
                                                                {
                                                                    item.received_quantity
                                                                }
                                                            </td>
                                                            <td className="px-3 py-2 text-right font-mono">
                                                                {formatPurchaseMoney(
                                                                    item.unit_cost,
                                                                    currency.code,
                                                                    currency,
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ),
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                )}

                            {detailReceipt.notes && (
                                <p className="text-muted-foreground">
                                    Notas: {detailReceipt.notes}
                                </p>
                            )}
                        </div>
                    )}
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setDetailReceipt(null)}
                        >
                            Cerrar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
