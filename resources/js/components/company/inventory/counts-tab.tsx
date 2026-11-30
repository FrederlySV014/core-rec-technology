import { router } from '@inertiajs/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { type CountSummary } from '@/components/company/inventory/types';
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
import { cancel as cancelCountRoute } from '@/routes/company/inventory/counts';

interface CountsTabProps {
    companySlug: string;
    locale: string;
    counts: CountSummary[];
    canAdjustStock: boolean;
    isReadOnly: boolean;
    onOpenDetail: (countId: number) => void;
}

export function CountsTab({
    companySlug,
    locale,
    counts,
    canAdjustStock,
    isReadOnly,
    onOpenDetail,
}: CountsTabProps) {
    const [confirmCancel, setConfirmCancel] = useState<CountSummary | null>(
        null,
    );
    const [cancelling, setCancelling] = useState(false);

    const handleCancelCount = () => {
        if (!confirmCancel) {
            return;
        }
        setCancelling(true);
        router.post(
            cancelCountRoute.url([companySlug, confirmCancel.id]),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        `Conteo físico ${confirmCancel.count_number} anulado.`,
                    );
                    setConfirmCancel(null);
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo anular el conteo físico.',
                    );
                },
                onFinish: () => setCancelling(false),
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
                                <th className="px-4 py-3">Código</th>
                                <th className="px-4 py-3">Almacén</th>
                                <th className="px-4 py-3 text-center">Ítems</th>
                                <th className="px-4 py-3 text-center">
                                    Estado
                                </th>
                                <th className="px-4 py-3">Fecha / Trazabilidad</th>
                                <th className="px-4 py-3 text-center">
                                    Acciones
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {counts.length > 0 ? (
                                counts.map((c) => (
                                    <tr
                                        key={c.id}
                                        className="hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3 font-mono font-semibold">
                                            <div>{c.count_number}</div>
                                            {c.notes && (
                                                <div className="max-w-xs truncate font-sans text-[11px] font-normal text-muted-foreground">
                                                    {c.notes}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            {c.warehouse.name} (
                                            {c.warehouse.code})
                                        </td>
                                        <td className="px-4 py-3 text-center font-mono">
                                            {c.items_count}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {c.status === 'in_progress' ? (
                                                <Badge className="border-blue-200 bg-blue-600/15 text-blue-700 dark:text-blue-300">
                                                    {c.status_label}
                                                </Badge>
                                            ) : c.status === 'completed' ? (
                                                <Badge className="border-emerald-200 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
                                                    {c.status_label}
                                                </Badge>
                                            ) : (
                                                <Badge variant="secondary">
                                                    {c.status_label}
                                                </Badge>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-xs text-muted-foreground">
                                            <div className="font-mono">
                                                {c.created_at
                                                    ? new Date(
                                                          c.created_at,
                                                      ).toLocaleString(locale, {
                                                          dateStyle: 'short',
                                                          timeStyle: 'short',
                                                      })
                                                    : '—'}
                                            </div>
                                            {c.creator && (
                                                <div className="text-[11px]">
                                                    Iniciado por{' '}
                                                    {c.creator.name}
                                                </div>
                                            )}
                                            {c.completer && (
                                                <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                                                    Cerrado por{' '}
                                                    {c.completer.name}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <div className="flex items-center justify-center gap-1.5">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() =>
                                                        onOpenDetail(c.id)
                                                    }
                                                    className="h-8 text-xs"
                                                >
                                                    {c.status ===
                                                        'in_progress' &&
                                                    canAdjustStock &&
                                                    !isReadOnly
                                                        ? 'Contar / Conciliar'
                                                        : 'Ver Detalle'}
                                                </Button>
                                                {c.status === 'in_progress' &&
                                                    canAdjustStock &&
                                                    !isReadOnly && (
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() =>
                                                                setConfirmCancel(
                                                                    c,
                                                                )
                                                            }
                                                            className="h-8 text-xs text-destructive"
                                                        >
                                                            Anular
                                                        </Button>
                                                    )}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td
                                        colSpan={6}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        No se han registrado conteos físicos
                                        aún.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <Dialog
                open={confirmCancel !== null}
                onOpenChange={(open) => {
                    if (!open && !cancelling) {
                        setConfirmCancel(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Anular Conteo Físico</DialogTitle>
                        <DialogDescription>
                            ¿Está seguro de anular el conteo físico{' '}
                            <strong className="font-mono text-foreground">
                                {confirmCancel?.count_number}
                            </strong>
                            ? No se generarán ajustes ni movimientos en el
                            Kardex.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={cancelling}
                            onClick={() => setConfirmCancel(null)}
                        >
                            Volver
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={cancelling}
                            onClick={handleCancelCount}
                        >
                            {cancelling ? 'Anulando...' : 'Confirmar Anulación'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
