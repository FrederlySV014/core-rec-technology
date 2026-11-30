import { router } from '@inertiajs/react';
import {
    AlertTriangle,
    Building2,
    CheckCircle2,
    Clock,
    Database,
    RefreshCw,
    RotateCcw,
} from 'lucide-react';
import {
    migrate,
    retry,
} from '@/actions/App/Http/Controllers/Platform/PlatformProvisioningController';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
    type FleetTenantItem,
    formatDateTime,
    type PlatformOperationsPermissions,
} from './types';

interface FleetTenantsTabProps {
    tenants: FleetTenantItem[];
    can: PlatformOperationsPermissions;
    busyKey: string | null;
    setBusyKey: (key: string | null) => void;
}

export function FleetTenantsTab({
    tenants,
    can,
    busyKey,
    setBusyKey,
}: FleetTenantsTabProps) {
    const handleMigrateSingle = (tenant: FleetTenantItem) => {
        const key = `migrate-${tenant.id}`;
        setBusyKey(key);
        router.post(
            migrate.url(tenant.id),
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyKey(null),
            },
        );
    };

    const handleRetryProvisioning = (tenant: FleetTenantItem) => {
        const key = `retry-${tenant.id}`;
        setBusyKey(key);
        router.post(
            retry.url(tenant.id),
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyKey(null),
            },
        );
    };

    const renderProvisioningBadge = (status: string) => {
        switch (status) {
            case 'ready':
                return (
                    <Badge
                        variant="secondary"
                        className="gap-1 border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    >
                        <CheckCircle2 className="h-3 w-3" />
                        Ready
                    </Badge>
                );
            case 'failed':
                return (
                    <Badge variant="destructive" className="gap-1">
                        <AlertTriangle className="h-3 w-3" />
                        Failed
                    </Badge>
                );
            case 'provisioning':
                return (
                    <Badge variant="secondary" className="gap-1">
                        <RefreshCw className="h-3 w-3 animate-spin" />
                        Provisioning
                    </Badge>
                );
            default:
                return (
                    <Badge variant="outline" className="gap-1">
                        <Clock className="h-3 w-3" />
                        Pending
                    </Badge>
                );
        }
    };

    if (tenants.length === 0) {
        return (
            <Card>
                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                    <Database className="mb-3 h-10 w-10 text-muted-foreground/50" />
                    <p className="font-medium">
                        No hay empresas registradas en la flota
                    </p>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="divide-y rounded-lg border bg-card">
            {tenants.map((tenant) => {
                const isDunningSuspended =
                    tenant.administrative_status === 'suspended' &&
                    tenant.status_reason?.startsWith('DUNNING:');

                return (
                    <div
                        key={tenant.id}
                        className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
                    >
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <Building2 className="h-4 w-4 text-primary" />
                                <span className="font-semibold">
                                    {tenant.legal_name}
                                </span>
                                <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                                    {tenant.slug}
                                </code>
                                {renderProvisioningBadge(
                                    tenant.provisioning_status,
                                )}
                                {isDunningSuspended && (
                                    <Badge
                                        variant="destructive"
                                        className="text-[11px]"
                                    >
                                        Suspendida por Mora
                                    </Badge>
                                )}
                                {tenant.administrative_status === 'suspended' &&
                                    !isDunningSuspended && (
                                        <Badge variant="secondary">
                                            Suspendida
                                        </Badge>
                                    )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                <span>
                                    BD:{' '}
                                    <code className="text-foreground">
                                        {tenant.database ??
                                            'Pendiente de aprovisionar'}
                                    </code>
                                </span>
                                {tenant.host && (
                                    <span>Host: {tenant.host}</span>
                                )}
                                {tenant.last_log_at && (
                                    <span>
                                        Último evento:{' '}
                                        {formatDateTime(tenant.last_log_at)} (
                                        {tenant.last_stage})
                                    </span>
                                )}
                            </div>

                            {tenant.last_error && (
                                <p className="text-xs text-destructive">
                                    Último error: {tenant.last_error}
                                </p>
                            )}
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                            {can.manage_provisioning &&
                                tenant.provisioning_status === 'ready' && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="gap-1.5"
                                        disabled={busyKey !== null}
                                        onClick={() =>
                                            handleMigrateSingle(tenant)
                                        }
                                    >
                                        <Database className="h-3.5 w-3.5" />
                                        {busyKey === `migrate-${tenant.id}`
                                            ? 'Migrando...'
                                            : 'Migrar BD'}
                                    </Button>
                                )}

                            {can.retry_provisioning &&
                                tenant.provisioning_status === 'failed' && (
                                    <Button
                                        type="button"
                                        variant="destructive"
                                        size="sm"
                                        className="gap-1.5"
                                        disabled={busyKey !== null}
                                        onClick={() =>
                                            handleRetryProvisioning(tenant)
                                        }
                                    >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                        {busyKey === `retry-${tenant.id}`
                                            ? 'Reintentando...'
                                            : 'Reintentar'}
                                    </Button>
                                )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
