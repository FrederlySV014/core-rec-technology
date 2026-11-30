import { router } from '@inertiajs/react';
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
import {
    convert as convertQuoteRoute,
    reject as rejectQuoteRoute,
} from '@/routes/company/sales/quotes';
import { QuoteStatusBadge } from './status-badges';
import {
    currencySymbolFor,
    DEFAULT_SALES_CURRENCY,
    type CurrencyInfo,
    type SalesPermissions,
    type SalesQuoteSummary,
} from './types';

interface SalesQuotesTabProps {
    companySlug: string;
    companyCurrency?: CurrencyInfo;
    quotes: SalesQuoteSummary[];
    permissions: SalesPermissions;
    isReadOnly: boolean;
}

export function SalesQuotesTab({
    companySlug,
    companyCurrency = DEFAULT_SALES_CURRENCY,
    quotes,
    permissions,
    isReadOnly,
}: SalesQuotesTabProps) {
    const [rejectTarget, setRejectTarget] = useState<SalesQuoteSummary | null>(
        null,
    );
    const [busy, setBusy] = useState(false);

    const handleConvert = (
        quote: SalesQuoteSummary,
        orderMode: 'draft' | 'direct_sale',
    ) => {
        router.post(
            convertQuoteRoute.url([companySlug, quote.id]),
            { order_mode: orderMode },
            {
                preserveScroll: true,
                onSuccess: () =>
                    toast.success(
                        orderMode === 'direct_sale'
                            ? `Cotización ${quote.quote_number} convertida en venta.`
                            : `Cotización ${quote.quote_number} convertida en pedido borrador.`,
                    ),
                onError: (errors) =>
                    toast.error(
                        Object.values(errors)[0] ||
                            'No se pudo convertir la cotización.',
                    ),
            },
        );
    };

    const submitReject = () => {
        if (!rejectTarget) {
            return;
        }

        setBusy(true);
        router.post(
            rejectQuoteRoute.url([companySlug, rejectTarget.id]),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        `Cotización ${rejectTarget.quote_number} rechazada.`,
                    );
                    setRejectTarget(null);
                },
                onError: (errors) =>
                    toast.error(
                        Object.values(errors)[0] ||
                            'No se pudo rechazar la cotización.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <>
            <div className="rounded-md border bg-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                            <tr>
                                <th className="px-4 py-3">N° Cotización</th>
                                <th className="px-4 py-3">Cliente</th>
                                <th className="px-4 py-3">Sede</th>
                                <th className="px-4 py-3">Vigencia</th>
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
                            {quotes.length > 0 ? (
                                quotes.map((q) => {
                                    const sym = currencySymbolFor(
                                        q.currency_code,
                                        companyCurrency.symbol,
                                    );
                                    const isClosed =
                                        ['converted', 'rejected', 'expired'].includes(
                                            q.status,
                                        ) || !!q.is_expired;

                                    return (
                                        <tr
                                            key={q.id}
                                            className="hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3 font-mono font-bold text-primary">
                                                {q.quote_number}
                                            </td>
                                            <td className="px-4 py-3 text-xs">
                                                <div className="font-semibold text-foreground">
                                                    {q.customer?.name ||
                                                        'Clientes Varios'}
                                                </div>
                                                {q.customer?.document_number && (
                                                    <div className="font-mono text-[11px] text-muted-foreground">
                                                        {q.customer.document_type?.toUpperCase()}
                                                        :{' '}
                                                        {
                                                            q.customer
                                                                .document_number
                                                        }
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-muted-foreground">
                                                {q.warehouse.name}
                                            </td>
                                            <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                                {q.valid_until || 'Sin límite'}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono font-semibold">
                                                {sym} {q.total_amount.toFixed(2)}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <QuoteStatusBadge
                                                    status={q.status}
                                                    label={q.status_label}
                                                    isExpired={q.is_expired}
                                                />
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                {!isClosed &&
                                                    permissions.can_create_order &&
                                                    !isReadOnly && (
                                                        <div className="flex flex-wrap justify-center gap-1.5">
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                className="h-8 text-xs"
                                                                onClick={() =>
                                                                    handleConvert(
                                                                        q,
                                                                        'draft',
                                                                    )
                                                                }
                                                            >
                                                                A Pedido
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                className="h-8 text-xs"
                                                                onClick={() =>
                                                                    handleConvert(
                                                                        q,
                                                                        'direct_sale',
                                                                    )
                                                                }
                                                            >
                                                                A Venta
                                                            </Button>
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                className="h-8 text-xs text-destructive"
                                                                onClick={() =>
                                                                    setRejectTarget(
                                                                        q,
                                                                    )
                                                                }
                                                            >
                                                                Rechazar
                                                            </Button>
                                                        </div>
                                                    )}
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td
                                        colSpan={7}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        No hay cotizaciones de venta
                                        registradas.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <Dialog
                open={rejectTarget !== null}
                onOpenChange={(open) => {
                    if (!open && !busy) {
                        setRejectTarget(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            Rechazar {rejectTarget?.quote_number}
                        </DialogTitle>
                        <DialogDescription>
                            La cotización quedará marcada como rechazada y ya no
                            podrá convertirse en pedido ni venta.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => setRejectTarget(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={busy}
                            onClick={submitReject}
                        >
                            {busy ? 'Rechazando...' : 'Confirmar Rechazo'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
