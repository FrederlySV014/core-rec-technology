import { Printer, Receipt } from 'lucide-react';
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
import {
    currencySymbolFor,
    DEFAULT_SALES_CURRENCY,
    type CurrencyInfo,
    type ReceiptDetail,
} from './types';

interface ReceiptDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    loading: boolean;
    detail: ReceiptDetail | null;
    companyLegalName: string;
    companyCurrency?: CurrencyInfo;
}

export function ReceiptDialog({
    open,
    onOpenChange,
    loading,
    detail,
    companyLegalName,
    companyCurrency = DEFAULT_SALES_CURRENCY,
}: ReceiptDialogProps) {
    const symbol = currencySymbolFor(
        detail?.currency_code,
        companyCurrency.symbol,
    );

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Receipt className="h-5 w-5 text-primary" />
                        {detail?.kind === 'note'
                            ? 'Nota de Venta Interna'
                            : 'Comprobante Interno de Venta'}
                    </DialogTitle>
                    <DialogDescription>
                        Detalle de la transacción comercial y despacho de
                        existencias.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex-1 overflow-y-auto pr-1">
                    {loading ? (
                        <div className="py-12 text-center text-sm text-muted-foreground">
                            Cargando detalle del comprobante...
                        </div>
                    ) : detail ? (
                        <div className="space-y-4 rounded-lg border bg-card p-4 font-sans text-xs">
                            <div className="space-y-1 border-b pb-3 text-center">
                                <div className="text-sm font-bold tracking-wide text-foreground uppercase">
                                    {companyLegalName}
                                </div>
                                <div className="text-muted-foreground">
                                    Sede: {detail.warehouse.name} (
                                    {detail.warehouse.code})
                                </div>
                                <div className="font-mono text-base font-bold text-primary">
                                    {detail.document_number}
                                </div>
                                {detail.status_label && (
                                    <div className="pt-0.5">
                                        <Badge variant="outline" className="text-[10px]">
                                            {detail.status_label}
                                        </Badge>
                                    </div>
                                )}
                                <div className="font-mono text-[11px] text-muted-foreground">
                                    Fecha: {detail.created_at}
                                </div>
                            </div>

                            <div className="space-y-1 border-b pb-3">
                                <div className="flex justify-between gap-2">
                                    <span className="font-semibold text-muted-foreground">
                                        Cliente:
                                    </span>
                                    <span className="text-right font-medium text-foreground">
                                        {detail.customer
                                            ? detail.customer.name
                                            : 'Clientes Varios'}
                                    </span>
                                </div>
                                {detail.customer?.document_number && (
                                    <div className="flex justify-between gap-2">
                                        <span className="text-muted-foreground">
                                            Documento:
                                        </span>
                                        <span className="font-mono">
                                            {detail.customer.document_type}:{' '}
                                            {detail.customer.document_number}
                                        </span>
                                    </div>
                                )}
                                <div className="flex justify-between gap-2">
                                    <span className="text-muted-foreground">
                                        Atendido por:
                                    </span>
                                    <span>{detail.user_name}</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <span className="text-muted-foreground">
                                        Pago:
                                    </span>
                                    <span className="font-semibold">
                                        {detail.payment_method}
                                    </span>
                                </div>
                                {detail.price_list && (
                                    <div className="flex justify-between gap-2">
                                        <span className="text-muted-foreground">
                                            Tarifa:
                                        </span>
                                        <span>{detail.price_list}</span>
                                    </div>
                                )}
                            </div>

                            <div className="space-y-2 border-b pb-3">
                                <div className="text-[10px] font-semibold text-muted-foreground uppercase">
                                    Artículos / Servicios
                                </div>
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="border-b text-[10px] text-muted-foreground">
                                            <th className="pb-1">
                                                Cant. / Detalle
                                            </th>
                                            <th className="pb-1 text-right">
                                                P. Unit
                                            </th>
                                            <th className="pb-1 text-right">
                                                Total
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-dashed">
                                        {detail.items.map((it) => (
                                            <tr key={it.id}>
                                                <td className="py-1.5 pr-2">
                                                    <div className="font-semibold text-foreground">
                                                        {it.product_name}
                                                    </div>
                                                    <div className="font-mono text-[10px] text-muted-foreground">
                                                        {it.quantity}{' '}
                                                        {it.unit_code} • SKU:{' '}
                                                        {it.product_sku}
                                                        {it.discount_percent &&
                                                        it.discount_percent > 0
                                                            ? ` • Dcto ${it.discount_percent}%`
                                                            : ''}
                                                    </div>
                                                </td>
                                                <td className="py-1.5 text-right align-top font-mono text-muted-foreground">
                                                    {symbol}{' '}
                                                    {it.unit_price.toFixed(2)}
                                                </td>
                                                <td className="py-1.5 text-right align-top font-mono font-bold">
                                                    {symbol}{' '}
                                                    {it.total_amount.toFixed(2)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div className="space-y-1 pt-1 text-xs">
                                {(detail.discount_amount ?? 0) > 0 && (
                                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                                        <span>Descuentos aplicados:</span>
                                        <span className="font-mono">
                                            - {symbol}{' '}
                                            {(detail.discount_amount ?? 0).toFixed(2)}
                                        </span>
                                    </div>
                                )}
                                <div className="flex justify-between text-muted-foreground">
                                    <span>Subtotal Base:</span>
                                    <span className="font-mono">
                                        {symbol} {detail.subtotal.toFixed(2)}
                                    </span>
                                </div>
                                <div className="flex justify-between text-muted-foreground">
                                    <span>Impuestos:</span>
                                    <span className="font-mono">
                                        {symbol} {detail.tax_amount.toFixed(2)}
                                    </span>
                                </div>
                                <div className="flex justify-between border-t pt-1 text-base font-bold text-foreground">
                                    <span>Total:</span>
                                    <span className="font-mono text-primary">
                                        {symbol}{' '}
                                        {detail.total_amount.toFixed(2)}
                                    </span>
                                </div>
                            </div>

                            {detail.notes && (
                                <div className="rounded bg-muted/50 p-2 text-[11px] text-muted-foreground">
                                    <span className="font-semibold text-foreground">
                                        Notas:{' '}
                                    </span>
                                    {detail.notes}
                                </div>
                            )}

                            {detail.cancellation_reason && (
                                <div className="rounded border border-rose-200 bg-rose-500/10 p-2 text-[11px] text-rose-700 dark:text-rose-300">
                                    <span className="font-semibold">
                                        Motivo de anulación:{' '}
                                    </span>
                                    {detail.cancellation_reason}
                                </div>
                            )}
                        </div>
                    ) : null}
                </div>

                <DialogFooter className="flex items-center border-t pt-2 sm:justify-between">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => window.print()}
                        className="gap-1.5 text-xs"
                    >
                        <Printer className="h-4 w-4" />
                        Imprimir Ticket
                    </Button>
                    <Button type="button" onClick={() => onOpenChange(false)}>
                        Cerrar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
