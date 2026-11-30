import { Head, router, setLayoutProps } from '@inertiajs/react';
import {
    Activity,
    AlertTriangle,
    BellRing,
    CheckCircle2,
    Database,
    Play,
    ServerCog,
} from 'lucide-react';
import { useState } from 'react';
import { runCycle } from '@/actions/App/Http/Controllers/Platform/PlatformBillingController';
import {
    index,
    migrateFleet,
    runDunning,
} from '@/actions/App/Http/Controllers/Platform/PlatformOperationsController';
import { FailedJobsTab } from '@/components/platform/operations/failed-jobs-tab';
import { FleetTenantsTab } from '@/components/platform/operations/fleet-tenants-tab';
import {
    formatDateTime,
    type PlatformOperationsPageProps,
} from '@/components/platform/operations/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';

export default function PlatformOperationsIndex({
    central_health,
    automation_pulse,
    fleet_summary,
    tenants,
    failed_jobs,
    can,
}: PlatformOperationsPageProps) {
    setLayoutProps({
        breadcrumbs: [
            { title: 'Core Administrativo', href: '/platform/companies' },
            { title: 'Operaciones y Flota', href: index.url() },
        ],
    });

    const [activeTab, setActiveTab] = useState<'tenants' | 'jobs'>('tenants');
    const [busyKey, setBusyKey] = useState<string | null>(null);

    const triggerBulkAction = (key: string, url: string) => {
        setBusyKey(key);
        router.post(
            url,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyKey(null),
            },
        );
    };

    return (
        <>
            <Head title="Operaciones y Flota Multi-Tenant" />

            <div className="mx-auto flex max-w-7xl flex-col gap-6 p-6">
                <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">
                            Operaciones y Flota Multi-Tenant
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Centro de salud PostgreSQL central, migraciones
                            masivas ERP, pulso de cron B2B y recuperación de
                            trabajos fallidos.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {can.manage_billing && (
                            <>
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="gap-1.5"
                                    disabled={busyKey !== null}
                                    onClick={() =>
                                        triggerBulkAction(
                                            'cycle',
                                            runCycle.url(),
                                        )
                                    }
                                >
                                    <Play className="h-4 w-4" />
                                    {busyKey === 'cycle'
                                        ? 'Ejecutando...'
                                        : 'Corte B2B'}
                                </Button>

                                <Button
                                    type="button"
                                    variant="outline"
                                    className="gap-1.5"
                                    disabled={busyKey !== null}
                                    onClick={() =>
                                        triggerBulkAction(
                                            'dunning',
                                            runDunning.url(),
                                        )
                                    }
                                >
                                    <BellRing className="h-4 w-4 text-amber-600" />
                                    {busyKey === 'dunning'
                                        ? 'Ejecutando...'
                                        : 'Ejecutar Dunning'}
                                </Button>
                            </>
                        )}

                        {can.manage_provisioning && (
                            <Button
                                type="button"
                                className="gap-1.5"
                                disabled={busyKey !== null}
                                onClick={() =>
                                    triggerBulkAction(
                                        'migrate-fleet',
                                        migrateFleet.url(),
                                    )
                                }
                            >
                                <Database className="h-4 w-4" />
                                {busyKey === 'migrate-fleet'
                                    ? 'Migrando Flota...'
                                    : 'Migrar Flota Tenant'}
                            </Button>
                        )}
                    </div>
                </div>

                {/* KPI Strip */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardDescription>
                                Motor PostgreSQL Central
                            </CardDescription>
                            {central_health.healthy ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            ) : (
                                <AlertTriangle className="h-4 w-4 text-destructive" />
                            )}
                        </CardHeader>
                        <CardContent>
                            <CardTitle className="text-2xl">
                                {central_health.healthy
                                    ? `${central_health.latency_ms} ms`
                                    : 'Sin conexión'}
                            </CardTitle>
                            <p className="mt-1 truncate text-xs text-muted-foreground">
                                {central_health.pg_version} •{' '}
                                {central_health.tenant_migration_files}{' '}
                                migración(es) ERP
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardDescription>
                                Flota de Bases Tenant
                            </CardDescription>
                            <ServerCog className="h-4 w-4 text-primary" />
                        </CardHeader>
                        <CardContent>
                            <CardTitle className="text-2xl">
                                {fleet_summary.ready} / {fleet_summary.total}{' '}
                                <span className="text-xs font-normal text-muted-foreground">
                                    Ready
                                </span>
                            </CardTitle>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {fleet_summary.failed} fallida(s) •{' '}
                                {fleet_summary.suspended_dunning} suspendida(s)
                                por mora
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className={
                            central_health.failed_jobs_count > 0
                                ? 'border-destructive/40 bg-destructive/5'
                                : undefined
                        }
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardDescription>
                                Cola y Jobs Fallidos
                            </CardDescription>
                            <Activity className="h-4 w-4 text-amber-600" />
                        </CardHeader>
                        <CardContent>
                            <CardTitle className="flex items-baseline gap-2 text-2xl">
                                <span>{central_health.failed_jobs_count}</span>
                                <span className="text-xs font-normal text-muted-foreground">
                                    fallidos
                                </span>
                            </CardTitle>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {central_health.pending_jobs_count} trabajo(s)
                                en cola
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardDescription>
                                Pulso de Automatizaciones
                            </CardDescription>
                            <BellRing className="h-4 w-4 text-sky-600" />
                        </CardHeader>
                        <CardContent className="space-y-1 text-xs">
                            <div className="flex justify-between gap-2">
                                <span className="text-muted-foreground">
                                    Corte B2B:
                                </span>
                                <span className="font-medium">
                                    {formatDateTime(
                                        automation_pulse.billing_cycle_last_run,
                                    )}
                                </span>
                            </div>
                            <div className="flex justify-between gap-2">
                                <span className="text-muted-foreground">
                                    Dunning:
                                </span>
                                <span className="font-medium">
                                    {formatDateTime(
                                        automation_pulse.dunning_last_run,
                                    )}
                                </span>
                            </div>
                            <div className="flex justify-between gap-2">
                                <span className="text-muted-foreground">
                                    Migración Flota:
                                </span>
                                <span className="font-medium">
                                    {formatDateTime(
                                        automation_pulse.fleet_migrations_last_run,
                                    )}
                                </span>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Tabs */}
                <div className="flex flex-wrap items-center gap-2 border-b pb-3">
                    <Button
                        type="button"
                        size="sm"
                        variant={activeTab === 'tenants' ? 'default' : 'ghost'}
                        className="gap-2"
                        onClick={() => setActiveTab('tenants')}
                    >
                        <Database className="h-4 w-4" />
                        Flota de Bases Tenant ({tenants.length})
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant={activeTab === 'jobs' ? 'default' : 'ghost'}
                        className="gap-2"
                        onClick={() => setActiveTab('jobs')}
                    >
                        <AlertTriangle className="h-4 w-4" />
                        Jobs Fallidos
                        {failed_jobs.length > 0 && (
                            <Badge variant="destructive" className="ml-1">
                                {failed_jobs.length}
                            </Badge>
                        )}
                    </Button>
                </div>

                {activeTab === 'tenants' ? (
                    <FleetTenantsTab
                        tenants={tenants}
                        can={can}
                        busyKey={busyKey}
                        setBusyKey={setBusyKey}
                    />
                ) : (
                    <FailedJobsTab
                        jobs={failed_jobs}
                        canManage={can.manage_provisioning}
                        busyKey={busyKey}
                        setBusyKey={setBusyKey}
                    />
                )}
            </div>
        </>
    );
}
