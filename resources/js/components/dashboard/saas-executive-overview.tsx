import { Link } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowUpRight,
    Boxes,
    Building2,
    CheckCircle2,
    Clock,
    Database,
    KeyRound,
    Layers,
    ShieldAlert,
    ShieldCheck,
    TrendingUp,
    Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { formatDateTime, formatMoney, type SaasOverview } from './types';

interface SaasExecutiveOverviewProps {
    saasOverview: SaasOverview;
}

export function SaasExecutiveOverview({
    saasOverview,
}: SaasExecutiveOverviewProps) {
    const renderAlertBadge = (severity: string) => {
        if (severity === 'critical') {
            return (
                <Badge variant="destructive" className="text-[11px]">
                    <ShieldAlert className="mr-1 h-3 w-3" />
                    Crítico
                </Badge>
            );
        }
        if (severity === 'warning') {
            return (
                <Badge
                    variant="secondary"
                    className="border-amber-500/40 bg-amber-500/15 text-[11px] text-amber-700 dark:text-amber-300"
                >
                    <AlertTriangle className="mr-1 h-3 w-3" />
                    Atención
                </Badge>
            );
        }

        return (
            <Badge variant="outline" className="text-[11px]">
                <Clock className="mr-1 h-3 w-3" />
                Preventivo
            </Badge>
        );
    };

    return (
        <div className="space-y-6">
            {/* ROW 1: FINANCIAL KPIs */}
            <div>
                <div className="mb-3 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wider text-muted-foreground uppercase">
                        <TrendingUp className="h-4 w-4 text-emerald-600" />
                        Rendimiento Económico e Ingresos Recurrentes
                    </h2>
                    <Link
                        href="/platform/billing"
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                        Ir a Finanzas y Planes
                        <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card className="border-emerald-500/30 bg-emerald-500/5">
                        <CardHeader className="pb-2">
                            <CardDescription className="font-medium text-emerald-800 dark:text-emerald-300">
                                Ingreso Mensual Recurrente
                            </CardDescription>
                            <CardTitle className="text-2xl text-emerald-700 dark:text-emerald-300">
                                {formatMoney(
                                    saasOverview.financial.mrr,
                                    saasOverview.financial.currency_code,
                                )}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            Proyección Anual:{' '}
                            <strong className="text-foreground">
                                {formatMoney(
                                    saasOverview.financial.arr,
                                    saasOverview.financial.currency_code,
                                )}
                            </strong>{' '}
                            / año
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>
                                Promedio Mensual por Empresa
                            </CardDescription>
                            <CardTitle className="text-2xl">
                                {formatMoney(
                                    saasOverview.financial.arpu,
                                    saasOverview.financial.currency_code,
                                )}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            Sobre{' '}
                            <strong className="text-foreground">
                                {saasOverview.financial.active_paying_companies}
                            </strong>{' '}
                            empresa(s) con suscripción activa
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>
                                Recaudación (Últimos 30 días)
                            </CardDescription>
                            <CardTitle className="text-2xl text-blue-600 dark:text-blue-400">
                                {formatMoney(
                                    saasOverview.financial
                                        .collected_last_30_days,
                                    saasOverview.financial.currency_code,
                                )}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            Cobrado histórico:{' '}
                            <strong className="text-foreground">
                                {formatMoney(
                                    saasOverview.financial.collected_total,
                                    saasOverview.financial.currency_code,
                                )}
                            </strong>
                        </CardContent>
                    </Card>

                    <Card
                        className={
                            saasOverview.financial.overdue_receivables > 0
                                ? 'border-destructive/40 bg-destructive/5'
                                : ''
                        }
                    >
                        <CardHeader className="pb-2">
                            <CardDescription>
                                Cuentas por Cobrar B2B
                            </CardDescription>
                            <CardTitle className="text-2xl">
                                {formatMoney(
                                    saasOverview.financial.pending_receivables +
                                        saasOverview.financial
                                            .overdue_receivables,
                                    saasOverview.financial.currency_code,
                                )}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs">
                            {saasOverview.financial.overdue_receivables > 0 ? (
                                <span className="font-medium text-destructive">
                                    Morosidad vencida:{' '}
                                    {formatMoney(
                                        saasOverview.financial
                                            .overdue_receivables,
                                        saasOverview.financial.currency_code,
                                    )}{' '}
                                    (
                                    {
                                        saasOverview.financial
                                            .overdue_invoices_count
                                    }{' '}
                                    doc.)
                                </span>
                            ) : (
                                <span className="text-emerald-600">
                                    0 facturas vencidas (Cartera al día)
                                </span>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* ROW 2: OPERATIONAL & MULTI-TENANT INFRASTRUCTURE KPIs */}
            <div>
                <div className="mb-3 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wider text-muted-foreground uppercase">
                        <Database className="h-4 w-4 text-primary" />
                        Salud Operativa e Infraestructura PostgreSQL
                        Multi-Tenant
                    </h2>
                    <Link
                        href="/platform/operations"
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                        Ir a Operaciones y Flota
                        <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center justify-between">
                                <span>Empresas Clientes</span>
                                <Building2 className="h-4 w-4 text-muted-foreground" />
                            </CardDescription>
                            <CardTitle className="text-2xl">
                                {saasOverview.operational.companies_active}{' '}
                                <span className="text-sm font-normal text-muted-foreground">
                                    / {saasOverview.operational.companies_total}{' '}
                                    activas
                                </span>
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            {saasOverview.operational.companies_suspended}{' '}
                            suspendida(s) ·{' '}
                            {saasOverview.operational.companies_pending}{' '}
                            pendiente(s)
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center justify-between">
                                <span>Contratos y Vigencia</span>
                                <KeyRound className="h-4 w-4 text-muted-foreground" />
                            </CardDescription>
                            <CardTitle className="text-2xl text-emerald-600">
                                {saasOverview.operational.licenses_active}{' '}
                                <span className="text-sm font-normal text-muted-foreground">
                                    vigentes
                                </span>
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            <span className="font-medium text-amber-600">
                                {saasOverview.operational.licenses_grace_period}{' '}
                                en gracia
                            </span>{' '}
                            · {saasOverview.operational.licenses_expiring_30d}{' '}
                            vencen ≤30d
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center justify-between">
                                <span>Bases PostgreSQL Tenant</span>
                                <Database className="h-4 w-4 text-muted-foreground" />
                            </CardDescription>
                            <CardTitle className="text-2xl text-blue-600">
                                {saasOverview.operational.tenants_ready}{' '}
                                <span className="text-sm font-normal text-muted-foreground">
                                    listas (Ready)
                                </span>
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            {saasOverview.operational.tenants_failed > 0 ? (
                                <span className="font-semibold text-destructive">
                                    {saasOverview.operational.tenants_failed}{' '}
                                    con fallo ·{' '}
                                    {saasOverview.operational.tenants_pending}{' '}
                                    pendientes
                                </span>
                            ) : (
                                <span>
                                    0 fallos ·{' '}
                                    {saasOverview.operational.tenants_pending}{' '}
                                    pendiente(s)
                                </span>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center justify-between">
                                <span>Identidad Global (IAM)</span>
                                <Users className="h-4 w-4 text-muted-foreground" />
                            </CardDescription>
                            <CardTitle className="text-2xl">
                                {
                                    saasOverview.operational
                                        .commercial_members_active
                                }{' '}
                                <span className="text-sm font-normal text-muted-foreground">
                                    usuarios comerciales
                                </span>
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            +{' '}
                            <strong className="text-foreground">
                                {saasOverview.operational.platform_staff_active}
                            </strong>{' '}
                            operadores del Core Administrativo
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* ROW 3: ACTION ALERTS & MODULE ADOPTION */}
            <div className="grid gap-6 lg:grid-cols-12">
                <Card className="lg:col-span-7">
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                                    Centro de Acción Inmediata y Retención
                                </CardTitle>
                                <CardDescription>
                                    Contratos en periodo de gracia, vencimientos
                                    próximos, facturas vencidas o bases
                                    pendientes.
                                </CardDescription>
                            </div>
                            <Badge variant="secondary">
                                {saasOverview.action_alerts.length} alerta(s)
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent>
                        {saasOverview.action_alerts.length === 0 ? (
                            <div className="flex flex-col items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/5 py-10 text-center">
                                <CheckCircle2 className="mb-2 h-9 w-9 text-emerald-600" />
                                <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                                    Todo el Core Administrativo opera sin
                                    alertas pendientes
                                </p>
                                <p className="mt-1 max-w-md text-xs text-muted-foreground">
                                    No existen licencias por vencer, bases
                                    PostgreSQL fallidas ni facturas B2B vencidas
                                    en este momento.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {saasOverview.action_alerts.map(
                                    (alert, idx) => (
                                        <div
                                            key={`${alert.type}-${idx}`}
                                            className="flex flex-col justify-between gap-3 rounded-lg border p-3.5 sm:flex-row sm:items-center"
                                        >
                                            <div className="space-y-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    {renderAlertBadge(
                                                        alert.severity,
                                                    )}
                                                    <span className="text-sm font-semibold">
                                                        {alert.title}
                                                    </span>
                                                </div>
                                                <p className="text-xs text-muted-foreground">
                                                    {alert.description}
                                                </p>
                                            </div>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                className="shrink-0"
                                                asChild
                                            >
                                                <Link href={alert.action_href}>
                                                    {alert.action_label}
                                                    <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
                                                </Link>
                                            </Button>
                                        </div>
                                    ),
                                )}
                            </div>
                        )}
                    </CardContent>
                </Card>

                <Card className="lg:col-span-5">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Boxes className="h-4 w-4 text-primary" />
                            Adopción de Módulos Comerciales y Planes
                        </CardTitle>
                        <CardDescription>
                            Penetración comercial de cada módulo en empresas
                            operativas.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5">
                        <div className="space-y-3">
                            {saasOverview.module_adoption.map((mod) => (
                                <div key={mod.id} className="space-y-1 text-xs">
                                    <div className="flex items-center justify-between">
                                        <span className="flex items-center gap-1.5 font-medium">
                                            <Layers className="h-3.5 w-3.5 text-primary" />
                                            {mod.name}
                                            {mod.is_core && (
                                                <Badge
                                                    variant="secondary"
                                                    className="px-1.5 py-0 text-[10px]"
                                                >
                                                    Core
                                                </Badge>
                                            )}
                                        </span>
                                        <span className="text-muted-foreground">
                                            <strong className="text-foreground">
                                                {mod.active_companies_count}
                                            </strong>{' '}
                                            emp. ({mod.adoption_percent}%)
                                        </span>
                                    </div>
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                                        <div
                                            className="h-full rounded-full bg-primary transition-all"
                                            style={{
                                                width: `${mod.adoption_percent}%`,
                                            }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>

                        {saasOverview.financial.revenue_by_plan.length > 0 && (
                            <div className="space-y-2 border-t pt-4">
                                <div className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                    Ingresos Mensuales por Plan
                                </div>
                                <div className="space-y-2">
                                    {saasOverview.financial.revenue_by_plan.map(
                                        (item) => (
                                            <div
                                                key={item.plan_name}
                                                className="flex items-center justify-between rounded-md bg-muted/40 px-3 py-2 text-xs"
                                            >
                                                <div>
                                                    <span className="font-medium">
                                                        {item.plan_name}
                                                    </span>
                                                    <span className="ml-2 text-muted-foreground">
                                                        ({item.companies_count}{' '}
                                                        emp.)
                                                    </span>
                                                </div>
                                                <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                                                    {formatMoney(
                                                        item.mrr,
                                                        saasOverview.financial
                                                            .currency_code,
                                                    )}{' '}
                                                    / mes
                                                </span>
                                            </div>
                                        ),
                                    )}
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* ROW 4: RECENT CENTRAL AUDIT ACTIVITY */}
            <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-3">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <ShieldCheck className="h-4 w-4 text-primary" />
                            Actividad Reciente del Plano Central
                        </CardTitle>
                        <CardDescription>
                            Últimos eventos administrativos, financieros y de
                            aprovisionamiento registrados en la bitácora
                            central.
                        </CardDescription>
                    </div>
                    <Button variant="outline" size="sm" asChild>
                        <Link href="/platform/audit">
                            Ver Bitácora Completa
                            <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
                        </Link>
                    </Button>
                </CardHeader>
                <CardContent>
                    {saasOverview.recent_activity.length === 0 ? (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                            Sin eventos registrados recientemente.
                        </p>
                    ) : (
                        <div className="divide-y">
                            {saasOverview.recent_activity.map((ev) => (
                                <div
                                    key={ev.id}
                                    className="flex flex-col justify-between gap-2 py-2.5 text-xs sm:flex-row sm:items-center"
                                >
                                    <div className="flex flex-wrap items-center gap-2">
                                        <code className="rounded bg-muted px-2 py-0.5 font-semibold">
                                            {ev.action}
                                        </code>
                                        <span className="font-medium text-foreground">
                                            {ev.actor_name}
                                        </span>
                                        {ev.company_name && (
                                            <Badge
                                                variant="outline"
                                                className="text-[11px]"
                                            >
                                                {ev.company_name}
                                            </Badge>
                                        )}
                                    </div>
                                    <span className="text-muted-foreground">
                                        {formatDateTime(ev.created_at)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
