import { router } from '@inertiajs/react';
import {
    AlertTriangle,
    Database,
    Play,
    RefreshCw,
    ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import { formatLocalDateTime } from '@/lib/fiscal-validation';
import type {
    CompanyItem,
    LiveProvisioningStatus,
    PlatformCompaniesPermissions,
} from './types';

interface CompanyProvisioningDialogProps {
    company: CompanyItem;
    can: PlatformCompaniesPermissions;
    onClose: () => void;
}

export function CompanyProvisioningDialog({
    company,
    can,
    onClose,
}: CompanyProvisioningDialogProps) {
    const [provisioningError, setProvisioningError] = useState<string | null>(
        null,
    );
    const [liveProvisioning, setLiveProvisioning] =
        useState<LiveProvisioningStatus | null>(null);
    const [refreshingProvisioning, setRefreshingProvisioning] = useState(false);
    const [forceRetry, setForceRetry] = useState(false);
    const [provisioningBusy, setProvisioningBusy] = useState(false);

    const effectiveProvStatus =
        liveProvisioning?.status ?? company.provisioning.status;
    const effectiveProvReady =
        liveProvisioning?.is_ready ?? company.provisioning.is_ready;

    const handleRefreshStatus = async () => {
        setRefreshingProvisioning(true);
        setProvisioningError(null);

        try {
            const response = await fetch(
                `/platform/companies/${company.id}/provisioning`,
                {
                    headers: { Accept: 'application/json' },
                },
            );

            if (!response.ok) {
                throw new Error(
                    'No fue posible consultar el estado técnico de aprovisionamiento.',
                );
            }

            const payload = (await response.json()) as {
                provisioning?: LiveProvisioningStatus;
            };
            if (payload.provisioning) {
                setLiveProvisioning(payload.provisioning);
            }
            router.reload({ only: ['companies', 'stats'] });
        } catch (err) {
            setProvisioningError(
                err instanceof Error
                    ? err.message
                    : 'Error al consultar estado de infraestructura.',
            );
        } finally {
            setRefreshingProvisioning(false);
        }
    };

    const handleProvision = () => {
        setProvisioningBusy(true);
        setProvisioningError(null);
        router.post(
            `/platform/companies/${company.id}/provision`,
            {},
            {
                preserveScroll: true,
                onError: (errors) => {
                    setProvisioningError(
                        errors.provisioning ??
                            Object.values(errors)[0] ??
                            'Error durante el aprovisionamiento.',
                    );
                },
                onFinish: () => setProvisioningBusy(false),
            },
        );
    };

    const handleRetryProvision = (verifyOnly = false) => {
        if (
            verifyOnly &&
            !confirm(
                `¿Desea verificar la integridad de privilegios y conexión de [${company.legal_name}]?`,
            )
        ) {
            return;
        }

        setProvisioningBusy(true);
        setProvisioningError(null);
        router.post(
            `/platform/companies/${company.id}/provision/retry`,
            { force: forceRetry },
            {
                preserveScroll: true,
                onError: (errors) => {
                    setProvisioningError(
                        errors.provisioning ??
                            Object.values(errors)[0] ??
                            'Error durante el reintento/verificación.',
                    );
                },
                onFinish: () => setProvisioningBusy(false),
            },
        );
    };

    const handleMigrateTenant = () => {
        setProvisioningBusy(true);
        setProvisioningError(null);
        router.post(
            `/platform/companies/${company.id}/provision/migrate`,
            {},
            {
                preserveScroll: true,
                onError: (errors) => {
                    setProvisioningError(
                        errors.provisioning ??
                            Object.values(errors)[0] ??
                            'Error al ejecutar migraciones comerciales.',
                    );
                },
                onFinish: () => setProvisioningBusy(false),
            },
        );
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                        <DialogTitle className="flex items-center gap-2">
                            <Database className="h-5 w-5" />
                            Infraestructura PostgreSQL: {company.legal_name}
                        </DialogTitle>
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={refreshingProvisioning}
                            onClick={handleRefreshStatus}
                            className="gap-1.5"
                        >
                            <RefreshCw
                                className={`h-3.5 w-3.5 ${
                                    refreshingProvisioning ? 'animate-spin' : ''
                                }`}
                            />
                            Actualizar Estado
                        </Button>
                    </div>
                    <DialogDescription>
                        Estado de aislamiento físico, roles de base de datos
                        segregados (DDL vs DML) y bitácora de etapas de
                        aprovisionamiento.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    {provisioningError && (
                        <Alert
                            variant="destructive"
                            className="border-destructive/50 bg-destructive/10 text-destructive"
                        >
                            <AlertTriangle className="h-4 w-4" />
                            <AlertTitle>Error de Infraestructura</AlertTitle>
                            <AlertDescription className="text-destructive">
                                {provisioningError}
                            </AlertDescription>
                        </Alert>
                    )}

                    <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 text-xs sm:grid-cols-2">
                        <div>
                            <span className="text-muted-foreground">
                                Estado Técnico:
                            </span>{' '}
                            <span className="font-semibold uppercase">
                                {effectiveProvStatus}
                            </span>
                        </div>
                        <div>
                            <span className="text-muted-foreground">
                                Base de Datos:
                            </span>{' '}
                            <code className="font-semibold">
                                {company.provisioning.database ??
                                    `rec_tenant_${company.id}`}
                            </code>
                        </div>
                        <div>
                            <span className="text-muted-foreground">
                                Servidor:
                            </span>{' '}
                            {company.provisioning.host ? (
                                <code>
                                    {company.provisioning.host}:
                                    {company.provisioning.port}
                                </code>
                            ) : (
                                <span className="text-muted-foreground">
                                    Pendiente de aprovisionar
                                </span>
                            )}
                        </div>
                        <div>
                            <span className="text-muted-foreground">
                                Usuario DML de Aplicación:
                            </span>{' '}
                            <code>
                                {company.provisioning.app_username ??
                                    `rec_app_${company.id}`}
                            </code>
                        </div>
                        <div>
                            <span className="text-muted-foreground">
                                Tamaño Físico en Disco:
                            </span>{' '}
                            <strong className="font-mono text-primary">
                                {company.provisioning.database_size_pretty ??
                                    'No disponible'}
                            </strong>
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                        <div className="flex flex-wrap items-center gap-2">
                            {can.manage_provisioning &&
                                effectiveProvStatus === 'pending' && (
                                    <Button
                                        size="sm"
                                        disabled={provisioningBusy}
                                        onClick={handleProvision}
                                        className="gap-1.5"
                                    >
                                        <Play className="h-3.5 w-3.5" />
                                        Aprovisionar Base Comercial
                                    </Button>
                                )}

                            {can.retry_provisioning &&
                                (effectiveProvStatus === 'failed' ||
                                    effectiveProvStatus === 'in_progress') && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={provisioningBusy}
                                        onClick={() =>
                                            handleRetryProvision(false)
                                        }
                                        className="gap-1.5"
                                    >
                                        <RefreshCw className="h-3.5 w-3.5" />
                                        Reintentar Aprovisionamiento
                                    </Button>
                                )}

                            {can.manage_provisioning && effectiveProvReady && (
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    disabled={provisioningBusy}
                                    onClick={handleMigrateTenant}
                                    className="gap-1.5"
                                >
                                    <Database className="h-3.5 w-3.5" />
                                    Ejecutar Migraciones Comerciales
                                </Button>
                            )}

                            {can.retry_provisioning && effectiveProvReady && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={provisioningBusy}
                                    onClick={() => handleRetryProvision(true)}
                                    className="gap-1.5"
                                >
                                    <ShieldCheck className="h-3.5 w-3.5" />
                                    Verificar Integridad
                                </Button>
                            )}
                        </div>

                        {can.retry_provisioning &&
                            effectiveProvStatus === 'in_progress' && (
                                <div className="flex items-center space-x-2">
                                    <Checkbox
                                        id="force-retry-check"
                                        checked={forceRetry}
                                        onCheckedChange={(v) =>
                                            setForceRetry(Boolean(v))
                                        }
                                    />
                                    <label
                                        htmlFor="force-retry-check"
                                        className="text-xs text-muted-foreground"
                                    >
                                        Forzar recuperación si quedó abandonado
                                    </label>
                                </div>
                            )}
                    </div>

                    {/* Execution Logs */}
                    <div className="space-y-2">
                        <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                            Historial de Etapas de Aprovisionamiento
                        </h4>
                        {company.provisioning.logs.length === 0 ? (
                            <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                                Aún no se han registrado ejecuciones de
                                aprovisionamiento para esta empresa.
                            </p>
                        ) : (
                            <div className="max-h-60 space-y-2 overflow-y-auto rounded-md border p-3">
                                {company.provisioning.logs.map((log) => (
                                    <div
                                        key={log.id}
                                        className="flex flex-col gap-1 border-b pb-2 text-xs last:border-b-0 last:pb-0"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="font-mono font-medium">
                                                [{log.stage}]
                                            </span>
                                            <Badge
                                                variant={
                                                    log.status === 'ready'
                                                        ? 'secondary'
                                                        : 'destructive'
                                                }
                                            >
                                                {log.status}
                                            </Badge>
                                        </div>
                                        {log.error_message && (
                                            <p className="rounded bg-destructive/10 p-1.5 text-destructive">
                                                {log.error_message}
                                            </p>
                                        )}
                                        <div className="flex justify-between text-[11px] text-muted-foreground">
                                            <span>
                                                Actor:{' '}
                                                {log.executed_by?.email ??
                                                    'Sistema / CLI'}
                                            </span>
                                            <span>
                                                {formatLocalDateTime(
                                                    log.finished_at ??
                                                        log.started_at,
                                                )}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        Cerrar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
