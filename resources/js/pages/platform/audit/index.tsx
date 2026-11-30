import { Head, router, setLayoutProps } from '@inertiajs/react';
import {
    Activity,
    ChevronLeft,
    ChevronRight,
    Database,
    FileSpreadsheet,
    LockKeyhole,
    ScrollText,
    Search,
    Shield,
    ShieldAlert,
    X,
} from 'lucide-react';
import { type FormEventHandler, useState } from 'react';
import {
    exportMethod,
    index,
} from '@/actions/App/Http/Controllers/Platform/PlatformAuditController';
import { AuditDetailDialog } from '@/components/platform/audit/audit-detail-dialog';
import { AuditLogRow } from '@/components/platform/audit/audit-log-row';
import {
    type AuditLogEntry,
    type PlatformAuditPageProps,
    SELECT_CLASS,
} from '@/components/platform/audit/types';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export default function PlatformAuditIndex({
    logs,
    companies = [],
    actors = [],
    stats,
    filters,
}: PlatformAuditPageProps) {
    setLayoutProps({
        breadcrumbs: [
            { title: 'Core Administrativo', href: '/platform/companies' },
            {
                title: 'Bitácora de Auditoría Central',
                href: index.url(),
            },
        ],
    });

    const [search, setSearch] = useState(filters?.search || '');
    const [category, setCategory] = useState(filters?.category || 'all');
    const [severity, setSeverity] = useState(filters?.severity || 'all');
    const [companyId, setCompanyId] = useState(filters?.company_id || 'all');
    const [userId, setUserId] = useState(filters?.user_id || 'all');
    const [dateFrom, setDateFrom] = useState(filters?.date_from || '');
    const [dateTo, setDateTo] = useState(filters?.date_to || '');
    const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

    const buildQuery = (overrides?: {
        search?: string;
        category?: string;
        severity?: string;
        company_id?: string;
        user_id?: string;
        date_from?: string;
        date_to?: string;
        page?: number;
    }): Record<string, string | number> => {
        const nextSearch = overrides?.search ?? search;
        const nextCategory = overrides?.category ?? category;
        const nextSeverity = overrides?.severity ?? severity;
        const nextCompanyId = overrides?.company_id ?? companyId;
        const nextUserId = overrides?.user_id ?? userId;
        const nextDateFrom = overrides?.date_from ?? dateFrom;
        const nextDateTo = overrides?.date_to ?? dateTo;

        const query: Record<string, string | number> = {};
        if (nextSearch.trim()) query.search = nextSearch.trim();
        if (nextCategory !== 'all') query.category = nextCategory;
        if (nextSeverity !== 'all') query.severity = nextSeverity;
        if (nextCompanyId !== 'all') query.company_id = nextCompanyId;
        if (nextUserId !== 'all') query.user_id = nextUserId;
        if (nextDateFrom) query.date_from = nextDateFrom;
        if (nextDateTo) query.date_to = nextDateTo;
        if (overrides?.page && overrides.page > 1) query.page = overrides.page;

        return query;
    };

    const applyFilters = (overrides?: {
        search?: string;
        category?: string;
        severity?: string;
        company_id?: string;
        user_id?: string;
        date_from?: string;
        date_to?: string;
        page?: number;
    }) => {
        if (overrides?.search !== undefined) setSearch(overrides.search);
        if (overrides?.category !== undefined) setCategory(overrides.category);
        if (overrides?.severity !== undefined) setSeverity(overrides.severity);
        if (overrides?.company_id !== undefined) {
            setCompanyId(overrides.company_id);
        }
        if (overrides?.user_id !== undefined) setUserId(overrides.user_id);
        if (overrides?.date_from !== undefined)
            setDateFrom(overrides.date_from);
        if (overrides?.date_to !== undefined) setDateTo(overrides.date_to);

        router.get(
            index.url({ query: buildQuery(overrides) }),
            {},
            { preserveState: true, preserveScroll: true },
        );
    };

    const handleFormSubmit: FormEventHandler = (e) => {
        e.preventDefault();
        applyFilters({ page: 1 });
    };

    const clearFilters = () => {
        setSearch('');
        setCategory('all');
        setSeverity('all');
        setCompanyId('all');
        setUserId('all');
        setDateFrom('');
        setDateTo('');
        router.get(
            index.url(),
            {},
            { preserveState: true, preserveScroll: true },
        );
    };

    const hasActiveFilters = Boolean(
        filters?.search ||
        (filters?.category && filters.category !== 'all') ||
        (filters?.severity && filters.severity !== 'all') ||
        (filters?.company_id && filters.company_id !== 'all') ||
        (filters?.user_id && filters.user_id !== 'all') ||
        filters?.date_from ||
        filters?.date_to,
    );

    const exportHref = exportMethod.url({ query: buildQuery() });

    return (
        <>
            <Head title="Bitácora de Auditoría Central" />

            <div className="mx-auto flex max-w-7xl flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">
                            Bitácora de Auditoría Central
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Trazabilidad append-only inmutable en PostgreSQL con
                            redacción automática de secretos y exportación
                            forense.
                        </p>
                    </div>

                    <Button variant="outline" className="gap-2" asChild>
                        <a href={exportHref}>
                            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                            Exportar CSV Forense
                        </a>
                    </Button>
                </div>

                {/* KPI Summary Cards */}
                {stats && (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1.5">
                                    <ScrollText className="h-3.5 w-3.5" />
                                    Total Eventos
                                </CardDescription>
                                <CardTitle className="text-2xl">
                                    {stats.total_events}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-xs text-muted-foreground">
                                Bitácora append-only protegida
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1.5">
                                    <Shield className="h-3.5 w-3.5 text-primary" />
                                    Core Administrativo
                                </CardDescription>
                                <CardTitle className="text-2xl text-primary">
                                    {stats.platform_events}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-xs text-muted-foreground">
                                Empresas, licencias, facturación y staff
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1.5">
                                    <Database className="h-3.5 w-3.5 text-blue-600" />
                                    Infraestructura
                                </CardDescription>
                                <CardTitle className="text-2xl text-blue-600">
                                    {stats.tenant_events}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-xs text-muted-foreground">
                                Aprovisionamiento y migraciones
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1.5">
                                    <Activity className="h-3.5 w-3.5 text-emerald-600" />
                                    Gobierno Empresas
                                </CardDescription>
                                <CardTitle className="text-2xl text-emerald-600">
                                    {stats.company_events}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-xs text-muted-foreground">
                                Miembros, roles y titularidad
                            </CardContent>
                        </Card>

                        <Card
                            className={
                                stats.security_alerts_24h > 0
                                    ? 'border-destructive/40 bg-destructive/5'
                                    : undefined
                            }
                        >
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1.5">
                                    {stats.security_alerts_24h > 0 ? (
                                        <ShieldAlert className="h-3.5 w-3.5 text-destructive" />
                                    ) : (
                                        <LockKeyhole className="h-3.5 w-3.5 text-amber-600" />
                                    )}
                                    Auth y Alertas 24h
                                </CardDescription>
                                <CardTitle className="flex items-baseline gap-2 text-2xl">
                                    <span>{stats.auth_events}</span>
                                    <span className="text-xs font-medium text-destructive">
                                        ({stats.security_alerts_24h} críticas
                                        24h)
                                    </span>
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-xs text-muted-foreground">
                                Accesos, fallos 2FA y bloqueos
                            </CardContent>
                        </Card>
                    </div>
                )}

                {/* Filters */}
                <Card>
                    <CardContent className="pt-6">
                        <form
                            onSubmit={handleFormSubmit}
                            className="grid gap-3 md:grid-cols-12"
                        >
                            <div className="relative md:col-span-4">
                                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                <Input
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Buscar acción, actor, empresa, entidad o IP..."
                                    className="pl-9"
                                />
                            </div>

                            <div className="md:col-span-2">
                                <select
                                    value={category}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setCategory(val);
                                        applyFilters({
                                            category: val,
                                            page: 1,
                                        });
                                    }}
                                    className={SELECT_CLASS}
                                >
                                    <option value="all">
                                        Categoría: Todas
                                    </option>
                                    <option value="platform">
                                        Plataforma (platform.*)
                                    </option>
                                    <option value="tenant">
                                        Infraestructura (tenant.*)
                                    </option>
                                    <option value="company">
                                        Empresa (company.*)
                                    </option>
                                    <option value="auth">
                                        Autenticación (auth.*)
                                    </option>
                                </select>
                            </div>

                            <div className="md:col-span-2">
                                <select
                                    value={severity}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setSeverity(val);
                                        applyFilters({
                                            severity: val,
                                            page: 1,
                                        });
                                    }}
                                    className={SELECT_CLASS}
                                >
                                    <option value="all">
                                        Severidad: Todas
                                    </option>
                                    <option value="critical">Crítico</option>
                                    <option value="warning">Advertencia</option>
                                    <option value="info">Informativo</option>
                                </select>
                            </div>

                            <div className="md:col-span-2">
                                <select
                                    value={companyId}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setCompanyId(val);
                                        applyFilters({
                                            company_id: val,
                                            page: 1,
                                        });
                                    }}
                                    className={SELECT_CLASS}
                                >
                                    <option value="all">Empresa: Todas</option>
                                    <option value="global">
                                        Ámbito Global Plataforma
                                    </option>
                                    {companies.map((c) => (
                                        <option key={c.id} value={String(c.id)}>
                                            {c.legal_name} ({c.slug})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="md:col-span-2">
                                <select
                                    value={userId}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setUserId(val);
                                        applyFilters({ user_id: val, page: 1 });
                                    }}
                                    className={SELECT_CLASS}
                                >
                                    <option value="all">Actor: Todos</option>
                                    <option value="system">
                                        Sistema / CLI
                                    </option>
                                    {actors.map((a) => (
                                        <option key={a.id} value={String(a.id)}>
                                            {a.name} ({a.email})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="md:col-span-3">
                                <Input
                                    type="date"
                                    value={dateFrom}
                                    onChange={(e) =>
                                        setDateFrom(e.target.value)
                                    }
                                    aria-label="Fecha desde"
                                />
                            </div>

                            <div className="md:col-span-3">
                                <Input
                                    type="date"
                                    value={dateTo}
                                    onChange={(e) => setDateTo(e.target.value)}
                                    aria-label="Fecha hasta"
                                />
                            </div>

                            <div className="flex items-center gap-2 md:col-span-6 md:justify-end">
                                <Button type="submit" variant="secondary">
                                    Aplicar Filtros
                                </Button>
                                {hasActiveFilters && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        className="gap-1"
                                        onClick={clearFilters}
                                    >
                                        <X className="h-3.5 w-3.5" />
                                        Limpiar
                                    </Button>
                                )}
                            </div>
                        </form>
                    </CardContent>
                </Card>

                {/* Audit Log List */}
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base">
                            Eventos Registrados ({logs.total})
                        </CardTitle>
                        <CardDescription>
                            Mostrando {logs.from ?? 0} a {logs.to ?? 0} de{' '}
                            {logs.total} eventos ordenados cronológicamente
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {logs.data.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-12 text-center">
                                <ScrollText className="mb-3 h-10 w-10 text-muted-foreground" />
                                <p className="font-semibold">
                                    Sin eventos de auditoría para los filtros
                                    seleccionados
                                </p>
                            </div>
                        ) : (
                            <div className="divide-y rounded-lg border">
                                {logs.data.map((log) => (
                                    <AuditLogRow
                                        key={log.id}
                                        log={log}
                                        onInspect={setSelectedLog}
                                        onFilterIp={(ip) =>
                                            applyFilters({
                                                search: ip,
                                                page: 1,
                                            })
                                        }
                                        onFilterActor={(actorId) =>
                                            applyFilters({
                                                user_id: actorId,
                                                page: 1,
                                            })
                                        }
                                    />
                                ))}
                            </div>
                        )}

                        {logs.last_page > 1 && (
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs text-muted-foreground">
                                <span>
                                    Página {logs.current_page} de{' '}
                                    {logs.last_page}
                                </span>
                                <div className="flex items-center gap-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={logs.current_page <= 1}
                                        onClick={() =>
                                            applyFilters({
                                                page: logs.current_page - 1,
                                            })
                                        }
                                    >
                                        <ChevronLeft className="mr-1 h-4 w-4" />
                                        Anterior
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={
                                            logs.current_page >= logs.last_page
                                        }
                                        onClick={() =>
                                            applyFilters({
                                                page: logs.current_page + 1,
                                            })
                                        }
                                    >
                                        Siguiente
                                        <ChevronRight className="ml-1 h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            {selectedLog && (
                <AuditDetailDialog
                    log={selectedLog}
                    onClose={() => setSelectedLog(null)}
                    onPivotFilter={(patch) =>
                        applyFilters({ ...patch, page: 1 })
                    }
                />
            )}
        </>
    );
}
