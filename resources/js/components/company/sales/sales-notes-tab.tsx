import { router } from '@inertiajs/react';
import { Receipt, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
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
import { cancel as cancelNoteRoute } from '@/routes/company/sales/notes';
import { PaymentMethodIcon, SalesNoteStatusBadge } from './status-badges';
import {
    currencySymbolFor,
    DEFAULT_SALES_CURRENCY,
    type CurrencyInfo,
    type SalesNoteSummary,
    type SalesPermissions,
} from './types';

interface SalesNotesTabProps {
    companySlug: string;
    companyCurrency?: CurrencyInfo;
    salesNotes: SalesNoteSummary[];
    permissions: SalesPermissions;
    isReadOnly: boolean;
    onOpenNoteReceipt: (noteId: number) => void;
}

export function SalesNotesTab({
    companySlug,
    companyCurrency = DEFAULT_SALES_CURRENCY,
    salesNotes,
    permissions,
    isReadOnly,
    onOpenNoteReceipt,
}: SalesNotesTabProps) {
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [cancelTarget, setCancelTarget] = useState<SalesNoteSummary | null>(
        null,
    );
    const [cancelReason, setCancelReason] = useState('');
    const [cancelling, setCancelling] = useState(false);

    const filteredNotes = useMemo(() => {
        const needle = search.trim().toLowerCase();
        return salesNotes.filter((n) => {
            if (statusFilter !== 'all' && n.status !== statusFilter) {
                return false;
            }
            if (needle === '') {
                return true;
            }

            return (
                n.note_number.toLowerCase().includes(needle) ||
                (n.customer?.name.toLowerCase().includes(needle) ?? false) ||
                (n.customer?.document_number?.toLowerCase().includes(needle) ??
                    false)
            );
        });
    }, [salesNotes, search, statusFilter]);

    const submitCancel = () => {
        if (!cancelTarget) {
            return;
        }

        setCancelling(true);
        router.post(
            cancelNoteRoute.url([companySlug, cancelTarget.id]),
            { reason: cancelReason.trim() || null },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        `Nota de venta ${cancelTarget.note_number} anulada.`,
                    );
                    setCancelTarget(null);
                    setCancelReason('');
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ||
                            'No se pudo anular la nota de venta.',
                    );
                },
                onFinish: () => setCancelling(false),
            },
        );
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3">
                <div className="relative min-w-[220px] flex-1">
                    <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Buscar por N° Nota de Venta o cliente..."
                        className="h-9 pl-9 text-xs"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
                <select
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                >
                    <option value="all">Todos los Estados</option>
                    <option value="issued">Emitida</option>
                    <option value="formalized">Formalizada SUNAT</option>
                    <option value="cancelled">Anulada</option>
                </select>
            </div>

            <div className="rounded-md border bg-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                            <tr>
                                <th className="px-4 py-3">N° Nota</th>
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
                            {filteredNotes.length > 0 ? (
                                filteredNotes.map((n) => {
                                    const sym = currencySymbolFor(
                                        n.currency_code,
                                        companyCurrency.symbol,
                                    );
                                    return (
                                        <tr
                                            key={n.id}
                                            className="hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3 font-mono font-bold text-primary">
                                                {n.note_number}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-muted-foreground">
                                                {n.created_at
                                                    ? new Date(
                                                          n.created_at,
                                                      ).toLocaleString('es-PE')
                                                    : '—'}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="text-xs font-semibold text-foreground">
                                                    {n.customer
                                                        ? n.customer.name
                                                        : 'Clientes Varios'}
                                                </div>
                                                {n.customer?.document_number && (
                                                    <div className="font-mono text-[11px] text-muted-foreground">
                                                        {n.customer.document_type.toUpperCase()}
                                                        :{' '}
                                                        {
                                                            n.customer
                                                                .document_number
                                                        }
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-muted-foreground">
                                                {n.warehouse.name}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-1.5 text-xs">
                                                    <PaymentMethodIcon
                                                        method={n.payment_method}
                                                    />
                                                    <span>
                                                        {n.payment_method_label}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono font-bold text-foreground">
                                                {sym} {n.total_amount.toFixed(2)}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <SalesNoteStatusBadge
                                                    status={n.status}
                                                    label={n.status_label}
                                                />
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <div className="flex flex-wrap items-center justify-center gap-1">
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() =>
                                                            onOpenNoteReceipt(
                                                                n.id,
                                                            )
                                                        }
                                                        className="h-8 gap-1 text-xs"
                                                    >
                                                        <Receipt className="h-3.5 w-3.5" />
                                                        Ver
                                                    </Button>
                                                    {n.status === 'issued' &&
                                                        permissions.can_cancel_order &&
                                                        !isReadOnly && (
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                className="h-8 text-xs text-destructive"
                                                                onClick={() => {
                                                                    setCancelReason(
                                                                        '',
                                                                    );
                                                                    setCancelTarget(
                                                                        n,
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
                                        No hay notas de venta registradas.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <Dialog
                open={cancelTarget !== null}
                onOpenChange={(open) => {
                    if (!open && !cancelling) {
                        setCancelTarget(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            Anular {cancelTarget?.note_number}
                        </DialogTitle>
                        <DialogDescription>
                            El stock descontado por esta nota de venta será
                            devuelto al Kardex del almacén correspondiente.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2 py-2">
                        <Label className="text-xs font-semibold">
                            Motivo de anulación (opcional)
                        </Label>
                        <Input
                            placeholder="Motivo de la anulación..."
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            maxLength={250}
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={cancelling}
                            onClick={() => setCancelTarget(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={cancelling}
                            onClick={submitCancel}
                        >
                            {cancelling ? 'Anulando...' : 'Confirmar Anulación'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
