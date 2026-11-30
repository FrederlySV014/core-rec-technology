import { router } from '@inertiajs/react';
import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { quoteStatusBadge } from '@/components/company/purchases/status-badges';
import {
    formatPurchaseMoney,
    type PurchaseCurrency,
    type PurchaseQuoteSummary,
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
    convert as convertQuoteRoute,
    reject as rejectQuoteRoute,
} from '@/routes/company/purchases/quotes';

interface QuotesTabProps {
    companySlug: string;
    currency: PurchaseCurrency;
    quotes: PurchaseQuoteSummary[];
    canManage: boolean;
    isReadOnly: boolean;
    onConverted: () => void;
}

export function QuotesTab({
    companySlug,
    currency,
    quotes,
    canManage,
    isReadOnly,
    onConverted,
}: QuotesTabProps) {
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [confirmReject, setConfirmReject] =
        useState<PurchaseQuoteSummary | null>(null);
    const [processing, setProcessing] = useState(false);

    const filteredQuotes = useMemo(() => {
        const needle = search.trim().toLowerCase();
        return quotes.filter((q) => {
            if (statusFilter !== 'all' && q.status !== statusFilter) {
                return false;
            }
            if (!needle) {
                return true;
            }
            return (
                q.quote_number.toLowerCase().includes(needle) ||
                q.supplier.name.toLowerCase().includes(needle) ||
                q.warehouse.name.toLowerCase().includes(needle)
            );
        });
    }, [quotes, search, statusFilter]);

    const handleConvert = (quote: PurchaseQuoteSummary) => {
        router.post(
            convertQuoteRoute.url([companySlug, quote.id]),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        `Orden de compra generada desde ${quote.quote_number}.`,
                    );
                    onConverted();
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo convertir la cotización a OC.',
                    );
                },
            },
        );
    };

    const handleReject = () => {
        if (!confirmReject) {
            return;
        }
        setProcessing(true);
        router.post(
            rejectQuoteRoute.url([companySlug, confirmReject.id]),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        `Cotización ${confirmReject.quote_number} rechazada.`,
                    );
                    setConfirmReject(null);
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo rechazar la cotización.',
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
                        placeholder="Buscar cotización o proveedor..."
                        className="pl-8"
                    />
                </div>
                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="flex h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                    <option value="all">Todos los estados</option>
                    <option value="sent">Enviada</option>
                    <option value="draft">Borrador</option>
                    <option value="accepted">Aceptada</option>
                    <option value="converted">Convertida a OC</option>
                    <option value="rejected">Rechazada</option>
                </select>
            </div>

            <div className="rounded-md border bg-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                            <tr>
                                <th className="px-4 py-3">N° Cotización</th>
                                <th className="px-4 py-3">Proveedor</th>
                                <th className="px-4 py-3">Almacén</th>
                                <th className="px-4 py-3 text-center">
                                    Vigencia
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
                            {filteredQuotes.length > 0 ? (
                                filteredQuotes.map((q) => {
                                    const canAct =
                                        canManage &&
                                        !isReadOnly &&
                                        ['draft', 'sent', 'accepted'].includes(
                                            q.status,
                                        );

                                    return (
                                        <tr
                                            key={q.id}
                                            className="hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3 font-mono font-semibold">
                                                <div>{q.quote_number}</div>
                                                <div className="font-sans text-[11px] font-normal text-muted-foreground">
                                                    {q.items_count} ítem(s)
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                {q.supplier.name}
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground">
                                                {q.warehouse.name} (
                                                {q.warehouse.code})
                                            </td>
                                            <td className="px-4 py-3 text-center text-xs">
                                                {q.valid_until ? (
                                                    <div className="flex flex-col items-center gap-0.5">
                                                        <span className="font-mono">
                                                            {q.valid_until}
                                                        </span>
                                                        {q.is_expired &&
                                                            q.status !==
                                                                'converted' && (
                                                                <Badge
                                                                    variant="destructive"
                                                                    className="px-1.5 py-0 text-[10px]"
                                                                >
                                                                    Vencida
                                                                </Badge>
                                                            )}
                                                    </div>
                                                ) : (
                                                    '—'
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono font-semibold">
                                                {formatPurchaseMoney(
                                                    q.total_amount,
                                                    q.currency_code,
                                                    currency,
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                {quoteStatusBadge(
                                                    q.status,
                                                    q.status_label,
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                {canAct && (
                                                    <div className="flex items-center justify-center gap-1.5">
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            disabled={Boolean(
                                                                q.is_expired,
                                                            )}
                                                            className="h-8 text-xs"
                                                            onClick={() =>
                                                                handleConvert(q)
                                                            }
                                                        >
                                                            Convertir a OC
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            className="h-8 text-xs text-destructive"
                                                            onClick={() =>
                                                                setConfirmReject(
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
                                        No hay cotizaciones de compra que
                                        coincidan con los filtros aplicados.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <Dialog
                open={confirmReject !== null}
                onOpenChange={(open) => {
                    if (!open && !processing) {
                        setConfirmReject(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Rechazar Cotización de Compra</DialogTitle>
                        <DialogDescription>
                            ¿Deseas marcar como rechazada la cotización{' '}
                            <strong className="font-mono text-foreground">
                                {confirmReject?.quote_number}
                            </strong>{' '}
                            de{' '}
                            <strong className="text-foreground">
                                {confirmReject?.supplier.name}
                            </strong>
                            ?
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={processing}
                            onClick={() => setConfirmReject(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={processing}
                            onClick={handleReject}
                        >
                            {processing ? 'Rechazando...' : 'Confirmar Rechazo'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
