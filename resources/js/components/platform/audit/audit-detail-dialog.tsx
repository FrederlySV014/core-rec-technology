import { Check, Copy, FileCode2, Filter, GitCompare } from 'lucide-react';
import { useMemo, useState } from 'react';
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
    type AuditLogEntry,
    computeFieldDiffs,
    formatDateTime,
    formatJsonValue,
    shortModelName,
} from './types';

interface AuditDetailDialogProps {
    log: AuditLogEntry;
    onClose: () => void;
    onPivotFilter: (patch: {
        search?: string;
        user_id?: string;
        company_id?: string;
    }) => void;
}

export function AuditDetailDialog({
    log,
    onClose,
    onPivotFilter,
}: AuditDetailDialogProps) {
    const [viewMode, setViewMode] = useState<'diff' | 'json'>('diff');
    const [copied, setCopied] = useState(false);

    const diffs = useMemo(
        () => computeFieldDiffs(log.old_values, log.new_values),
        [log.old_values, log.new_values],
    );

    const handleCopyJson = async () => {
        try {
            await navigator.clipboard.writeText(JSON.stringify(log, null, 2));
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
        } catch {
            // Clipboard access may be blocked in insecure contexts
        }
    };

    const renderKindBadge = (
        kind: 'added' | 'removed' | 'changed' | 'unchanged',
    ) => {
        switch (kind) {
            case 'added':
                return (
                    <Badge
                        variant="secondary"
                        className="border-emerald-500/40 bg-emerald-500/15 text-[10px] text-emerald-700 dark:text-emerald-300"
                    >
                        Agregado
                    </Badge>
                );
            case 'removed':
                return (
                    <Badge variant="destructive" className="text-[10px]">
                        Eliminado
                    </Badge>
                );
            case 'changed':
                return (
                    <Badge
                        variant="secondary"
                        className="border-amber-500/40 bg-amber-500/15 text-[10px] text-amber-800 dark:text-amber-300"
                    >
                        Modificado
                    </Badge>
                );
            default:
                return (
                    <Badge variant="outline" className="text-[10px]">
                        Sin cambio
                    </Badge>
                );
        }
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle className="flex flex-wrap items-center gap-2">
                        <FileCode2 className="h-5 w-5 text-primary" />
                        <span>
                            Detalle Forense #{log.id}:{' '}
                            <code className="rounded bg-muted px-1.5 py-0.5 text-sm">
                                {log.action}
                            </code>
                        </span>
                    </DialogTitle>
                    <DialogDescription>
                        Registro inmutable en central_audit_logs capturado el{' '}
                        {formatDateTime(log.created_at)}.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 text-xs">
                    <div className="grid gap-3 rounded-lg border bg-muted/30 p-3.5 sm:grid-cols-2">
                        <div>
                            <span className="font-medium text-muted-foreground">
                                Actor Ejecutor:
                            </span>
                            <div className="mt-0.5 font-semibold text-foreground">
                                {log.user
                                    ? `${log.user.name} (${log.user.email})`
                                    : 'Proceso de Sistema / CLI'}
                            </div>
                        </div>

                        <div>
                            <span className="font-medium text-muted-foreground">
                                Empresa Asociada:
                            </span>
                            <div className="mt-0.5 font-semibold text-foreground">
                                {log.company
                                    ? `${log.company.legal_name} (${log.company.slug})`
                                    : 'Ámbito Global Plataforma'}
                            </div>
                        </div>

                        <div>
                            <span className="font-medium text-muted-foreground">
                                Entidad Afectada:
                            </span>
                            <div className="mt-0.5 font-mono text-foreground">
                                {log.auditable_type
                                    ? `${shortModelName(log.auditable_type)} (${log.auditable_type})`
                                    : 'Sin entidad'}{' '}
                                {log.auditable_id ? `#${log.auditable_id}` : ''}
                            </div>
                        </div>

                        <div>
                            <span className="font-medium text-muted-foreground">
                                Dirección IP:
                            </span>
                            <div className="mt-0.5 font-mono text-foreground">
                                {log.ip_address || 'No registrada'}
                            </div>
                        </div>

                        <div className="sm:col-span-2">
                            <span className="font-medium text-muted-foreground">
                                Agente de Usuario (User-Agent):
                            </span>
                            <div className="mt-0.5 font-mono break-all text-foreground">
                                {log.user_agent || 'No registrado'}
                            </div>
                        </div>
                    </div>

                    {/* Pivot filters */}
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="flex items-center gap-1 font-medium text-muted-foreground">
                            <Filter className="h-3.5 w-3.5" />
                            Pivoteo rápido:
                        </span>
                        {log.ip_address && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() => {
                                    onPivotFilter({
                                        search: log.ip_address ?? '',
                                    });
                                    onClose();
                                }}
                            >
                                Filtrar IP ({log.ip_address})
                            </Button>
                        )}
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => {
                                onPivotFilter({
                                    user_id: log.user
                                        ? String(log.user.id)
                                        : 'system',
                                });
                                onClose();
                            }}
                        >
                            Filtrar este actor
                        </Button>
                        {log.auditable_id && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() => {
                                    onPivotFilter({
                                        search: log.auditable_id ?? '',
                                    });
                                    onClose();
                                }}
                            >
                                Filtrar entidad #{log.auditable_id}
                            </Button>
                        )}
                    </div>

                    {/* View mode switch */}
                    <div className="flex items-center justify-between border-b pb-2">
                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant={
                                    viewMode === 'diff' ? 'default' : 'ghost'
                                }
                                className="h-7 gap-1.5 text-xs"
                                onClick={() => setViewMode('diff')}
                            >
                                <GitCompare className="h-3.5 w-3.5" />
                                Comparación por Campo ({diffs.length})
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant={
                                    viewMode === 'json' ? 'default' : 'ghost'
                                }
                                className="h-7 gap-1.5 text-xs"
                                onClick={() => setViewMode('json')}
                            >
                                <FileCode2 className="h-3.5 w-3.5" />
                                JSON Forense
                            </Button>
                        </div>

                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 gap-1.5 text-xs"
                            onClick={handleCopyJson}
                        >
                            {copied ? (
                                <>
                                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                                    Copiado
                                </>
                            ) : (
                                <>
                                    <Copy className="h-3.5 w-3.5" />
                                    Copiar Registro
                                </>
                            )}
                        </Button>
                    </div>

                    {viewMode === 'diff' ? (
                        diffs.length === 0 ? (
                            <div className="rounded-lg border bg-muted/20 p-4 text-center text-muted-foreground">
                                Este evento no registra cambios de atributos en
                                payload JSON.
                            </div>
                        ) : (
                            <div className="divide-y rounded-lg border">
                                {diffs.map((row) => (
                                    <div
                                        key={row.key}
                                        className="grid gap-2 p-3 sm:grid-cols-12"
                                    >
                                        <div className="space-y-1 sm:col-span-4">
                                            <div className="font-mono font-semibold break-all text-foreground">
                                                {row.key}
                                            </div>
                                            {renderKindBadge(row.kind)}
                                        </div>

                                        <div className="rounded bg-muted/40 p-2 font-mono text-[11px] break-all whitespace-pre-wrap sm:col-span-4">
                                            <div className="mb-0.5 text-[10px] font-semibold text-muted-foreground uppercase">
                                                Antes
                                            </div>
                                            {formatJsonValue(row.before)}
                                        </div>

                                        <div className="rounded bg-muted/40 p-2 font-mono text-[11px] break-all whitespace-pre-wrap sm:col-span-4">
                                            <div className="mb-0.5 text-[10px] font-semibold text-muted-foreground uppercase">
                                                Después
                                            </div>
                                            {formatJsonValue(row.after)}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )
                    ) : (
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <div className="font-semibold text-muted-foreground">
                                    Valores Anteriores (old_values)
                                </div>
                                <pre className="max-h-64 overflow-auto rounded-lg border bg-muted/50 p-3 font-mono text-[11px]">
                                    {log.old_values
                                        ? JSON.stringify(
                                              log.old_values,
                                              null,
                                              2,
                                          )
                                        : 'null'}
                                </pre>
                            </div>

                            <div className="space-y-1.5">
                                <div className="font-semibold text-muted-foreground">
                                    Valores Nuevos (new_values)
                                </div>
                                <pre className="max-h-64 overflow-auto rounded-lg border bg-muted/50 p-3 font-mono text-[11px]">
                                    {log.new_values
                                        ? JSON.stringify(
                                              log.new_values,
                                              null,
                                              2,
                                          )
                                        : 'null'}
                                </pre>
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter className="border-t pt-3">
                    <Button type="button" variant="outline" onClick={onClose}>
                        Cerrar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
