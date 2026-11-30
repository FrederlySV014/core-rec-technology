import { router } from '@inertiajs/react';
import { CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { update as updateSeriesRoute } from '@/routes/company/billing/series';
import type { BillingPermissions, BillingSeriesItem } from './types';

interface SeriesTabProps {
    companySlug: string;
    series: BillingSeriesItem[];
    permissions: BillingPermissions;
    isReadOnly: boolean;
}

export function SeriesTab({
    companySlug,
    series,
    permissions,
    isReadOnly,
}: SeriesTabProps) {
    const updateSeries = (
        item: BillingSeriesItem,
        payload: { is_active?: boolean; is_default?: boolean },
    ) => {
        router.patch(updateSeriesRoute.url([companySlug, item.id]), payload, {
            preserveScroll: true,
            onSuccess: () =>
                toast.success(`Serie ${item.series} actualizada.`),
            onError: (errs) =>
                toast.error(
                    Object.values(errs)[0] ||
                        'No se pudo actualizar la serie.',
                ),
        });
    };

    return (
        <div className="space-y-3">
            <div className="rounded-md border bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground">
                Normativa SUNAT: las series de 4 caracteres deben iniciar con{' '}
                <strong className="text-foreground">F</strong> para Facturas (ej.{' '}
                <code>F001</code>),{' '}
                <strong className="text-foreground">B</strong> para Boletas (ej.{' '}
                <code>B001</code>) y{' '}
                <strong className="text-foreground">F / B</strong> coincidente
                para Notas de Crédito/Débito (<code>FC01</code>,{' '}
                <code>BC01</code>, <code>FD01</code>, <code>BD01</code>).
            </div>

            <div className="rounded-md border bg-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                            <tr>
                                <th className="px-4 py-3">Tipo</th>
                                <th className="px-4 py-3">Serie</th>
                                <th className="px-4 py-3 text-right">
                                    Último Correlativo
                                </th>
                                <th className="px-4 py-3 text-center">
                                    Principal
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
                            {series.length > 0 ? (
                                series.map((s) => (
                                    <tr key={s.id} className="hover:bg-muted/30">
                                        <td className="px-4 py-3 text-xs">
                                            {s.document_type_label}
                                        </td>
                                        <td className="px-4 py-3 font-mono font-bold text-primary">
                                            {s.series}
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono">
                                            {String(
                                                s.current_correlative,
                                            ).padStart(8, '0')}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {s.is_default ? (
                                                <Badge className="gap-1">
                                                    <CheckCircle2 className="h-3 w-3" />
                                                    Principal
                                                </Badge>
                                            ) : (
                                                <span className="text-xs text-muted-foreground">
                                                    —
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <Badge
                                                variant={
                                                    s.is_active
                                                        ? 'outline'
                                                        : 'secondary'
                                                }
                                                className={
                                                    s.is_active
                                                        ? 'border-emerald-300 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                                        : ''
                                                }
                                            >
                                                {s.is_active
                                                    ? 'Activa'
                                                    : 'Inactiva'}
                                            </Badge>
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {permissions.can_issue &&
                                                !isReadOnly && (
                                                    <div className="flex justify-center gap-1.5">
                                                        {!s.is_default && (
                                                            <Button
                                                                size="sm"
                                                                variant="outline"
                                                                className="h-7 text-xs"
                                                                onClick={() =>
                                                                    updateSeries(
                                                                        s,
                                                                        {
                                                                            is_default:
                                                                                true,
                                                                        },
                                                                    )
                                                                }
                                                            >
                                                                Hacer Principal
                                                            </Button>
                                                        )}
                                                        <Button
                                                            size="sm"
                                                            variant="ghost"
                                                            className="h-7 text-xs"
                                                            onClick={() =>
                                                                updateSeries(
                                                                    s,
                                                                    {
                                                                        is_active:
                                                                            !s.is_active,
                                                                    },
                                                                )
                                                            }
                                                        >
                                                            {s.is_active
                                                                ? 'Desactivar'
                                                                : 'Activar'}
                                                        </Button>
                                                    </div>
                                                )}
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td
                                        colSpan={6}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        No hay series registradas todavía. El
                                        sistema creará series por defecto al
                                        emitir o puedes crear una manualmente.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
