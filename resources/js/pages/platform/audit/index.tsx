import { Head, Link, router, setLayoutProps } from '@inertiajs/react';
import {
    Activity,
    Building2,
    Database,
    Eye,
    FileCode2,
    Globe,
    ScrollText,
    Search,
    Shield,
    User as UserIcon,
} from 'lucide-react';
import { type FormEventHandler, useState } from 'react';
import PlatformStaffController from '@/actions/App/Http/Controllers/Platform/PlatformStaffController';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

interface AuditLogEntry {
    id: number;
    action: string;
    user: {
        id: number;
        name: string;
        email: string;
    } | null;
    company: {
        id: number;
        legal_name: string;
        slug: string;
    } | null;
    auditable_type: string;
    auditable_id: string;
    ip_address: string | null;
    user_agent?: string | null;
    old_values: Record<string, unknown> | null;
    new_values: Record<string, unknown> | null;
    created_at: string | null;
}

interface PaginationLink {
    url: string | null;
    label: string;
    active: boolean;
}

interface PaginatedAuditLogs {
    data: AuditLogEntry[];
    current_page: number;
    last_page: number;
    total: number;
    from: number | null;
    to: number | null;
    links: PaginationLink[];
}

interface CompanyOption {
    id: number;
    legal_name: string;
    slug: string;
}

interface Props {
    logs: PaginatedAuditLogs;
    companies?: CompanyOption[];
    stats?: {
        total_events: number;
        platform_events: number;
        tenant_events: number;
        company_events: number;
    };
    filters?: {
        search: string;
        category: string;
        company_id: string;
    };
}

function formatDateTime(iso: string | null): string {
    if (!iso) {
        return '—';
    }

    return new Date(iso).toLocaleString('es-PE', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });
}

function shortModelName(fqcn: string): string {
    const parts = fqcn.split('\\');

    return parts[parts.length - 1] || fqcn;
}

export default function PlatformAuditIndex({
    logs,
    companies = [],
    stats,
    filters,
}: Props) {
    setLayoutProps({
        breadcrumbs: [
            { title: 'Core Administrativo', href: '/platform/companies' },
            {
                title: 'Bitácora de Auditoría Central',
                href: PlatformStaffController.audit.url(),
            },
        ],
    });

    const [search, setSearch] = useState(filters?.search || '');
    const [category, setCategory] = useState(filters?.category || 'all');
    const [companyId, setCompanyId] = useState(filters?.company_id || 'all');
    const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

    const applyFilters: FormEventHandler = (e) => {
        e.preventDefault();
        router.get(
            PlatformStaffController.audit.url({
                query: {
                    search: search || undefined,
                    category: category !== 'all' ? category : undefined,
                    company_id: companyId !== 'all' ? companyId : undefined,
                },
            }),
            {},
            { preserveState: true, preserveScroll: true },
        );
    };

    const clearFilters = () => {
        setSearch('');
        setCategory('all');
        setCompanyId('all');
        router.get(
            PlatformStaffController.audit.url(),
            {},
            { preserveState: true, preserveScroll: true },
        );
    };

    const renderActionCategoryBadge = (action: string) => {
        if (action.startsWith('platform.')) {
            return (
                <Badge className="bg-primary text-primary-foreground">
                    Core Administrativo
                </Badge>
            );
        }
        if (action.startsWith('tenant.')) {
            return (
                <Badge
                    variant="secondary"
                    className="border-blue-500/40 bg-blue-500/15 text-blue-700 dark:text-blue-300"
                >
                    Infraestructura Tenant
                </Badge>
            );
        }
        if (action.startsWith('company.')) {
            return (
                <Badge
                    variant="secondary"
                    className="border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                >
                    Gobierno Empresa
                </Badge>
            );
        }

        return <Badge variant="outline">Autenticación / Sistema</Badge>;
    };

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
                            Trazabilidad inmutable de eventos del Core
                            Administrativo, aprovisionamiento PostgreSQL,
                            licencias, membresías y seguridad.
                        </p>
                    </div>
                </div>

                {/* KPI Summary Cards */}
                {stats && (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1.5">
                                    <ScrollText className="h-3.5 w-3.5" />
                                    Total Eventos Auditados
                                </CardDescription>
                                <CardTitle className="text-2xl">
                                    {stats.total_events}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-xs text-muted-foreground">
                                Registros en central_audit_logs
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1.5">
                                    <Shield className="h-3.5 w-3.5 text-primary" />
                                    Gobierno Core Administrativo
                                </CardDescription>
                                <CardTitle className="text-2xl text-primary">
                                    {stats.platform_events}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-xs text-muted-foreground">
                                Empresas, licencias, módulos y operadores
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1.5">
                                    <Database className="h-3.5 w-3.5 text-blue-600" />
                                    Infraestructura y Bases
                                </CardDescription>
                                <CardTitle className="text-2xl text-blue-600">
                                    {stats.tenant_events}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-xs text-muted-foreground">
                                Aprovisionamiento, reintentos y migraciones
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1.5">
                                    <Activity className="h-3.5 w-3.5 text-emerald-600" />
                                    Seguridad de Empresas
                                </CardDescription>
                                <CardTitle className="text-2xl text-emerald-600">
                                    {stats.company_events}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-xs text-muted-foreground">
                                Miembros, roles y transferencia de titularidad
                            </CardContent>
                        </Card>
                    </div>
                )}

                {/* Filters */}
                <Card>
                    <CardContent className="pt-6">
                        <form
                            onSubmit={applyFilters}
                            className="grid gap-3 md:grid-cols-12"
                        >
                            <div className="relative md:col-span-5">
                                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                <Input
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Buscar por acción, actor, empresa, entidad o IP..."
                                    className="pl-9"
                                />
                            </div>

                            <div className="md:col-span-2">
                                <select
                                    value={category}
                                    onChange={(e) =>
                                        setCategory(e.target.value)
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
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

                            <div className="md:col-span-3">
                                <select
                                    value={companyId}
                                    onChange={(e) =>
                                        setCompanyId(e.target.value)
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                                >
                                    <option value="all">Empresa: Todas</option>
                                    {companies.map((c) => (
                                        <option key={c.id} value={String(c.id)}>
                                            {c.legal_name} ({c.slug})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex items-center gap-2 md:col-span-2">
                                <Button
                                    type="submit"
                                    variant="secondary"
                                    className="flex-1"
                                >
                                    Filtrar
                                </Button>
                                {(filters?.search ||
                                    (filters?.category &&
                                        filters.category !== 'all') ||
                                    (filters?.company_id &&
                                        filters.company_id !== 'all')) && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        onClick={clearFilters}
                                    >
                                        Limpiar
                                    </Button>
                                )}
                            </div>
                        </form>
                    </CardContent>
                </Card>

                {/* Audit Log Table / Cards */}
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
                                    <div
                                        key={log.id}
                                        className="flex flex-col justify-between gap-4 p-4 transition-colors hover:bg-muted/30 md:flex-row md:items-center"
                                    >
                                        <div className="space-y-1.5">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <code className="rounded bg-muted px-2 py-0.5 text-xs font-bold">
                                                    {log.action}
                                                </code>
                                                {renderActionCategoryBadge(
                                                    log.action,
                                                )}
                                                <span className="text-xs text-muted-foreground">
                                                    {shortModelName(
                                                        log.auditable_type,
                                                    )}{' '}
                                                    #{log.auditable_id}
                                                </span>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                                <span className="flex items-center gap-1">
                                                    <UserIcon className="h-3.5 w-3.5" />
                                                    {log.user ? (
                                                        <span>
                                                            <strong className="text-foreground">
                                                                {log.user.name}
                                                            </strong>{' '}
                                                            ({log.user.email})
                                                        </span>
                                                    ) : (
                                                        <span>
                                                            Sistema / Consola
                                                        </span>
                                                    )}
                                                </span>

                                                {log.company && (
                                                    <span className="flex items-center gap-1">
                                                        <Building2 className="h-3.5 w-3.5 text-primary" />
                                                        <span className="font-medium text-foreground">
                                                            {
                                                                log.company
                                                                    .legal_name
                                                            }
                                                        </span>{' '}
                                                        ({log.company.slug})
                                                    </span>
                                                )}

                                                {log.ip_address && (
                                                    <span className="flex items-center gap-1">
                                                        <Globe className="h-3.5 w-3.5" />
                                                        {log.ip_address}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between gap-3 md:justify-end">
                                            <span className="text-xs text-muted-foreground">
                                                {formatDateTime(log.created_at)}
                                            </span>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    setSelectedLog(log)
                                                }
                                            >
                                                <Eye className="mr-1.5 h-3.5 w-3.5" />
                                                Inspeccionar
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Pagination */}
                        {logs.last_page > 1 && (
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs text-muted-foreground">
                                    Página {logs.current_page} de{' '}
                                    {logs.last_page}
                                </span>
                                <div className="flex flex-wrap items-center gap-1">
                                    {logs.links.map((link, idx) =>
                                        link.url ? (
                                            <Button
                                                key={idx}
                                                variant={
                                                    link.active
                                                        ? 'default'
                                                        : 'outline'
                                                }
                                                size="sm"
                                                asChild
                                            >
                                                <Link
                                                    href={link.url}
                                                    preserveScroll
                                                    dangerouslySetInnerHTML={{
                                                        __html: link.label,
                                                    }}
                                                />
                                            </Button>
                                        ) : null,
                                    )}
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* PAYLOAD INSPECTION DIALOG */}
            <Dialog
                open={selectedLog !== null}
                onOpenChange={(open) => !open && setSelectedLog(null)}
            >
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <FileCode2 className="h-5 w-5 text-primary" />
                            <span>
                                Detalle de Evento #{selectedLog?.id}:{' '}
                                <code>{selectedLog?.action}</code>
                            </span>
                        </DialogTitle>
                        <DialogDescription>
                            Registro forense almacenado en central_audit_logs el{' '}
                            {formatDateTime(selectedLog?.created_at ?? null)}
                        </DialogDescription>
                    </DialogHeader>

                    {selectedLog && (
                        <div className="space-y-4 text-xs">
                            <div className="grid gap-3 rounded-lg border bg-muted/30 p-3.5 sm:grid-cols-2">
                                <div>
                                    <span className="font-medium text-muted-foreground">
                                        Actor Ejecutor:
                                    </span>
                                    <div className="mt-0.5 font-semibold text-foreground">
                                        {selectedLog.user
                                            ? `${selectedLog.user.name} (${selectedLog.user.email})`
                                            : 'Proceso de Sistema / CLI'}
                                    </div>
                                </div>

                                <div>
                                    <span className="font-medium text-muted-foreground">
                                        Empresa Asociada:
                                    </span>
                                    <div className="mt-0.5 font-semibold text-foreground">
                                        {selectedLog.company
                                            ? `${selectedLog.company.legal_name} (${selectedLog.company.slug})`
                                            : 'Ámbito Global Plataforma'}
                                    </div>
                                </div>

                                <div>
                                    <span className="font-medium text-muted-foreground">
                                        Entidad Afectada:
                                    </span>
                                    <div className="mt-0.5 font-mono text-foreground">
                                        {selectedLog.auditable_type} #
                                        {selectedLog.auditable_id}
                                    </div>
                                </div>

                                <div>
                                    <span className="font-medium text-muted-foreground">
                                        Dirección IP:
                                    </span>
                                    <div className="mt-0.5 font-mono text-foreground">
                                        {selectedLog.ip_address ||
                                            'No registrada'}
                                    </div>
                                </div>
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <div className="font-semibold text-muted-foreground">
                                        Valores Anteriores (old_values)
                                    </div>
                                    <pre className="max-h-64 overflow-auto rounded-lg border bg-muted/50 p-3 font-mono text-[11px]">
                                        {selectedLog.old_values
                                            ? JSON.stringify(
                                                  selectedLog.old_values,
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
                                        {selectedLog.new_values
                                            ? JSON.stringify(
                                                  selectedLog.new_values,
                                                  null,
                                                  2,
                                              )
                                            : 'null'}
                                    </pre>
                                </div>
                            </div>
                        </div>
                    )}

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setSelectedLog(null)}
                        >
                            Cerrar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
