import { Head, Link, router, setLayoutProps, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowUpRight,
    Banknote,
    Building2,
    CheckCircle2,
    Clock,
    Database,
    Edit2,
    Eye,
    HardDrive,
    KeyRound,
    Play,
    Plus,
    RefreshCw,
    Search,
    Server,
    ShieldAlert,
    ShieldCheck,
    Users,
} from 'lucide-react';
import { type FormEventHandler, useMemo, useState } from 'react';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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

interface ProvisioningLogItem {
    id: number;
    stage: string;
    status: string;
    error_message: string | null;
    executed_by: {
        name: string;
        email: string;
    } | null;
    started_at: string | null;
    finished_at: string | null;
}

interface CompanyItem {
    id: number;
    legal_name: string;
    trade_name: string | null;
    country_code: string;
    tax_id_type: string;
    tax_id: string;
    slug: string;
    contact_email: string;
    contact_phone: string | null;
    administrative_status: 'pending' | 'active' | 'suspended' | 'cancelled';
    technical_provisioning_status:
        | 'pending'
        | 'in_progress'
        | 'ready'
        | 'failed';
    active_members_count: number;
    roles_count: number;
    owner: {
        id: number;
        name: string;
        email: string;
    } | null;
    license: {
        validity_status: string;
        is_read_only: boolean;
        plan_name: string | null;
        license_key: string | null;
        expires_at: string | null;
        effective_ends_at: string | null;
        max_users: number | null;
        max_branches?: number | null;
        enabled_modules: string[];
    };
    billing?: {
        currency_code: string;
        mrr: number;
        ltv_paid: number;
        pending_balance: number;
        overdue_balance: number;
        invoices_count: number;
        recent_invoices: Array<{
            id: number;
            invoice_number: string;
            concept: string;
            currency_code: string;
            total_amount: number;
            status: string;
            issued_at: string;
            due_at: string;
            paid_at: string | null;
        }>;
    };
    provisioning: {
        status: string;
        is_ready: boolean;
        database: string | null;
        host: string | null;
        port: number | null;
        app_username: string | null;
        database_size_bytes?: number | null;
        database_size_pretty?: string | null;
        logs: ProvisioningLogItem[];
    };
    created_at: string | null;
}

interface Props {
    companies: CompanyItem[];
    stats: {
        total: number;
        active: number;
        suspended: number;
        provisioned_ready: number;
        provisioning_failed: number;
    };
    filters: {
        search: string;
        administrative_status: string;
        provisioning_status: string;
    };
    can: {
        manage_companies: boolean;
        view_provisioning: boolean;
        manage_provisioning: boolean;
        retry_provisioning: boolean;
        view_licenses: boolean;
        view_billing?: boolean;
    };
}

function formatMoney(amount: number, currency = 'PEN'): string {
    const symbol = currency === 'USD' ? 'US$' : 'S/';

    return `${symbol} ${Number(amount || 0).toLocaleString('es-PE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function slugify(value: string): string {
    return value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

export default function PlatformCompaniesIndex({
    companies,
    stats,
    filters,
    can,
}: Props) {
    setLayoutProps({
        breadcrumbs: [
            { title: 'Core Administrativo', href: '/platform/companies' },
            {
                title: 'Empresas y Aprovisionamiento',
                href: '/platform/companies',
            },
        ],
    });

    const [searchQuery, setSearchQuery] = useState(filters.search || '');
    const [adminStatusFilter, setAdminStatusFilter] = useState(
        filters.administrative_status || 'all',
    );
    const [provStatusFilter, setProvStatusFilter] = useState(
        filters.provisioning_status || 'all',
    );

    const [createModalOpen, setCreateModalOpen] = useState(false);
    const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
    const [editingCompany, setEditingCompany] = useState<CompanyItem | null>(
        null,
    );
    const [provisioningCompanyId, setProvisioningCompanyId] = useState<
        number | null
    >(null);
    const [inspecting360CompanyId, setInspecting360CompanyId] = useState<
        number | null
    >(null);
    const [forceRetry, setForceRetry] = useState(false);
    const [provisioningBusy, setProvisioningBusy] = useState(false);

    const selectedProvisioningCompany = useMemo(
        () => companies.find((c) => c.id === provisioningCompanyId) ?? null,
        [companies, provisioningCompanyId],
    );

    const selected360Company = useMemo(
        () => companies.find((c) => c.id === inspecting360CompanyId) ?? null,
        [companies, inspecting360CompanyId],
    );

    const createForm = useForm({
        legal_name: '',
        trade_name: '',
        country_code: 'PE',
        tax_id_type: 'RUC',
        tax_id: '',
        slug: '',
        contact_email: '',
        contact_phone: '',
        administrative_status: 'active',
        owner_email: '',
        owner_name: '',
    });

    const editForm = useForm({
        legal_name: '',
        trade_name: '',
        country_code: 'PE',
        tax_id_type: 'RUC',
        tax_id: '',
        slug: '',
        contact_email: '',
        contact_phone: '',
        owner_email: '',
        owner_name: '',
    });

    const filteredCompanies = useMemo(() => {
        return companies.filter((c) => {
            if (
                adminStatusFilter !== 'all' &&
                c.administrative_status !== adminStatusFilter
            ) {
                return false;
            }
            if (
                provStatusFilter !== 'all' &&
                c.technical_provisioning_status !== provStatusFilter
            ) {
                return false;
            }
            if (searchQuery.trim() !== '') {
                const q = searchQuery.toLowerCase();
                const matches =
                    c.legal_name.toLowerCase().includes(q) ||
                    (c.trade_name && c.trade_name.toLowerCase().includes(q)) ||
                    c.tax_id.toLowerCase().includes(q) ||
                    c.slug.toLowerCase().includes(q) ||
                    c.contact_email.toLowerCase().includes(q);
                if (!matches) return false;
            }
            return true;
        });
    }, [companies, adminStatusFilter, provStatusFilter, searchQuery]);

    const handleOpenCreate = () => {
        createForm.reset();
        createForm.clearErrors();
        setSlugManuallyEdited(false);
        setCreateModalOpen(true);
    };

    const handleCreateSubmit: FormEventHandler = (e) => {
        e.preventDefault();
        createForm.post('/platform/companies', {
            preserveScroll: true,
            onSuccess: () => {
                setCreateModalOpen(false);
                createForm.reset();
            },
        });
    };

    const handleOpenEdit = (company: CompanyItem) => {
        editForm.clearErrors();
        editForm.setData({
            legal_name: company.legal_name,
            trade_name: company.trade_name ?? '',
            country_code: company.country_code,
            tax_id_type: company.tax_id_type,
            tax_id: company.tax_id,
            slug: company.slug,
            contact_email: company.contact_email,
            contact_phone: company.contact_phone ?? '',
            owner_email: '',
            owner_name: '',
        });
        setEditingCompany(company);
    };

    const handleEditSubmit: FormEventHandler = (e) => {
        e.preventDefault();
        if (!editingCompany) return;

        editForm.put(`/platform/companies/${editingCompany.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setEditingCompany(null);
            },
        });
    };

    const handleStatusChange = (
        company: CompanyItem,
        nextStatus: 'active' | 'suspended' | 'cancelled',
    ) => {
        const labels: Record<string, string> = {
            active: 'activar',
            suspended: 'suspender',
            cancelled: 'cancelar',
        };
        if (
            confirm(
                `¿Confirma que desea ${labels[nextStatus]} administrativamente a la empresa "${company.legal_name}"?`,
            )
        ) {
            router.patch(
                `/platform/companies/${company.id}/status`,
                { administrative_status: nextStatus },
                { preserveScroll: true },
            );
        }
    };

    const handleProvision = (company: CompanyItem) => {
        setProvisioningBusy(true);
        router.post(
            `/platform/companies/${company.id}/provision`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setProvisioningBusy(false),
            },
        );
    };

    const handleRetryProvision = (company: CompanyItem) => {
        setProvisioningBusy(true);
        router.post(
            `/platform/companies/${company.id}/provision/retry`,
            { force: forceRetry },
            {
                preserveScroll: true,
                onFinish: () => setProvisioningBusy(false),
            },
        );
    };

    const handleMigrateTenant = (company: CompanyItem) => {
        setProvisioningBusy(true);
        router.post(
            `/platform/companies/${company.id}/provision/migrate`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setProvisioningBusy(false),
            },
        );
    };

    const renderAdminStatusBadge = (
        status: CompanyItem['administrative_status'],
    ) => {
        switch (status) {
            case 'active':
                return (
                    <Badge
                        variant="secondary"
                        className="gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    >
                        <ShieldCheck className="h-3 w-3" />
                        Activa
                    </Badge>
                );
            case 'suspended':
                return (
                    <Badge
                        variant="destructive"
                        className="gap-1 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                    >
                        <ShieldAlert className="h-3 w-3" />
                        Suspendida
                    </Badge>
                );
            case 'cancelled':
                return (
                    <Badge variant="destructive" className="gap-1">
                        <ShieldAlert className="h-3 w-3" />
                        Cancelada
                    </Badge>
                );
            default:
                return (
                    <Badge variant="outline" className="gap-1">
                        <Clock className="h-3 w-3" />
                        Pendiente
                    </Badge>
                );
        }
    };

    const renderProvisioningBadge = (
        status: CompanyItem['technical_provisioning_status'],
    ) => {
        switch (status) {
            case 'ready':
                return (
                    <Badge
                        variant="secondary"
                        className="gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    >
                        <CheckCircle2 className="h-3 w-3" />
                        BD Lista
                    </Badge>
                );
            case 'failed':
                return (
                    <Badge variant="destructive" className="gap-1">
                        <AlertTriangle className="h-3 w-3" />
                        BD Fallida
                    </Badge>
                );
            case 'in_progress':
                return (
                    <Badge
                        variant="secondary"
                        className="gap-1 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                    >
                        <RefreshCw className="h-3 w-3 animate-spin" />
                        En Progreso
                    </Badge>
                );
            default:
                return (
                    <Badge variant="outline" className="gap-1">
                        <Database className="h-3 w-3" />
                        Sin Aprovisionar
                    </Badge>
                );
        }
    };

    return (
        <>
            <Head title="Empresas y Aprovisionamiento — Core Administrativo" />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">
                            Catálogo Central de Empresas
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Gobernanza de organizaciones clientes, plantillas de
                            roles base y aprovisionamiento de bases de datos
                            comerciales en PostgreSQL.
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        {can.view_licenses && (
                            <Button variant="outline" asChild>
                                <Link href="/platform/licenses">
                                    <KeyRound className="mr-2 h-4 w-4" />
                                    Licencias y Módulos
                                </Link>
                            </Button>
                        )}
                        {can.manage_companies && (
                            <Button
                                onClick={handleOpenCreate}
                                className="gap-2"
                            >
                                <Plus className="h-4 w-4" />
                                Registrar Empresa
                            </Button>
                        )}
                    </div>
                </div>

                {/* KPI Summary Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>Total Empresas</CardDescription>
                            <CardTitle className="text-2xl">
                                {stats.total}
                            </CardTitle>
                        </CardHeader>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>Empresas Activas</CardDescription>
                            <CardTitle className="text-2xl text-emerald-600 dark:text-emerald-400">
                                {stats.active}
                            </CardTitle>
                        </CardHeader>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>Suspendidas</CardDescription>
                            <CardTitle className="text-2xl text-amber-600 dark:text-amber-400">
                                {stats.suspended}
                            </CardTitle>
                        </CardHeader>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>
                                Bases Comerciales Listas
                            </CardDescription>
                            <CardTitle className="text-2xl text-emerald-600 dark:text-emerald-400">
                                {stats.provisioned_ready}
                            </CardTitle>
                        </CardHeader>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>
                                Aprovisionamientos con Fallo
                            </CardDescription>
                            <CardTitle className="text-2xl text-rose-600 dark:text-rose-400">
                                {stats.provisioning_failed}
                            </CardTitle>
                        </CardHeader>
                    </Card>
                </div>

                {/* Search & Filters */}
                <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1">
                        <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Buscar por razón social, nombre comercial, RUC/Tax ID, slug o correo..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-9"
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            aria-label="Filtrar por estado administrativo"
                            value={adminStatusFilter}
                            onChange={(e) =>
                                setAdminStatusFilter(e.target.value)
                            }
                            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                        >
                            <option value="all">Estado Admin: Todos</option>
                            <option value="active">Activas</option>
                            <option value="pending">Pendientes</option>
                            <option value="suspended">Suspendidas</option>
                            <option value="cancelled">Canceladas</option>
                        </select>

                        <select
                            aria-label="Filtrar por estado de base de datos"
                            value={provStatusFilter}
                            onChange={(e) =>
                                setProvStatusFilter(e.target.value)
                            }
                            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                        >
                            <option value="all">Estado BD: Todos</option>
                            <option value="ready">BD Lista (Ready)</option>
                            <option value="pending">Sin Aprovisionar</option>
                            <option value="in_progress">En Progreso</option>
                            <option value="failed">Con Fallo</option>
                        </select>
                    </div>
                </div>

                {/* Companies List */}
                {filteredCompanies.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-12 text-center">
                        <Building2 className="mb-3 h-10 w-10 text-muted-foreground" />
                        <p className="text-base font-medium">
                            No se encontraron empresas
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Ajusta los filtros de búsqueda o registra una nueva
                            organización en la plataforma.
                        </p>
                    </div>
                ) : (
                    <div className="grid gap-4">
                        {filteredCompanies.map((company) => (
                            <Card key={company.id}>
                                <CardHeader className="flex flex-col justify-between gap-4 pb-3 lg:flex-row lg:items-start">
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <CardTitle className="text-lg font-semibold">
                                                {company.legal_name}
                                            </CardTitle>
                                            {renderAdminStatusBadge(
                                                company.administrative_status,
                                            )}
                                            {renderProvisioningBadge(
                                                company.technical_provisioning_status,
                                            )}
                                            {company.provisioning
                                                .database_size_pretty && (
                                                <Badge
                                                    variant="outline"
                                                    className="gap-1 font-mono text-[11px]"
                                                >
                                                    <HardDrive className="h-3 w-3 text-primary" />
                                                    {
                                                        company.provisioning
                                                            .database_size_pretty
                                                    }
                                                </Badge>
                                            )}
                                            {company.billing &&
                                                company.billing.mrr > 0 && (
                                                    <Badge
                                                        variant="outline"
                                                        className="border-emerald-500/40 bg-emerald-500/5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                                                    >
                                                        Mensualidad:{' '}
                                                        {formatMoney(
                                                            company.billing.mrr,
                                                            company.billing
                                                                .currency_code,
                                                        )}
                                                    </Badge>
                                                )}
                                            {company.billing &&
                                                company.billing
                                                    .overdue_balance > 0 && (
                                                    <Badge
                                                        variant="destructive"
                                                        className="text-[11px]"
                                                    >
                                                        Mora:{' '}
                                                        {formatMoney(
                                                            company.billing
                                                                .overdue_balance,
                                                            company.billing
                                                                .currency_code,
                                                        )}
                                                    </Badge>
                                                )}
                                        </div>
                                        <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                                            <span>
                                                <strong>
                                                    {company.tax_id_type}:
                                                </strong>{' '}
                                                {company.tax_id} (
                                                {company.country_code})
                                            </span>
                                            <span>•</span>
                                            <span>
                                                <strong>Slug:</strong>{' '}
                                                <code className="rounded bg-muted px-1 py-0.5">
                                                    /app/{company.slug}
                                                </code>
                                            </span>
                                            {company.trade_name && (
                                                <>
                                                    <span>•</span>
                                                    <span>
                                                        <strong>
                                                            Comercial:
                                                        </strong>{' '}
                                                        {company.trade_name}
                                                    </span>
                                                </>
                                            )}
                                            <span>•</span>
                                            <span>{company.contact_email}</span>
                                        </CardDescription>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            className="gap-1.5"
                                            onClick={() =>
                                                setInspecting360CompanyId(
                                                    company.id,
                                                )
                                            }
                                        >
                                            <Eye className="h-3.5 w-3.5" />
                                            Expediente 360°
                                        </Button>

                                        {can.view_provisioning && (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="gap-1.5"
                                                onClick={() => {
                                                    setForceRetry(false);
                                                    setProvisioningCompanyId(
                                                        company.id,
                                                    );
                                                }}
                                            >
                                                <Server className="h-3.5 w-3.5" />
                                                Infraestructura BD
                                            </Button>
                                        )}

                                        {can.manage_companies && (
                                            <>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="gap-1.5"
                                                    onClick={() =>
                                                        handleOpenEdit(company)
                                                    }
                                                >
                                                    <Edit2 className="h-3.5 w-3.5" />
                                                    Editar
                                                </Button>

                                                {company.administrative_status ===
                                                'active' ? (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="text-amber-600 hover:text-amber-700"
                                                        onClick={() =>
                                                            handleStatusChange(
                                                                company,
                                                                'suspended',
                                                            )
                                                        }
                                                    >
                                                        Suspender
                                                    </Button>
                                                ) : (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="text-emerald-600 hover:text-emerald-700"
                                                        onClick={() =>
                                                            handleStatusChange(
                                                                company,
                                                                'active',
                                                            )
                                                        }
                                                    >
                                                        Activar
                                                    </Button>
                                                )}
                                            </>
                                        )}
                                    </div>
                                </CardHeader>

                                <CardContent>
                                    <div className="grid gap-4 border-t pt-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                                        {/* Owner & Members */}
                                        <div className="space-y-1">
                                            <p className="font-medium text-muted-foreground">
                                                Titular y Miembros
                                            </p>
                                            {company.owner ? (
                                                <p className="text-foreground">
                                                    <span className="font-medium">
                                                        {company.owner.name}
                                                    </span>{' '}
                                                    <span className="text-muted-foreground">
                                                        ({company.owner.email})
                                                    </span>
                                                </p>
                                            ) : (
                                                <p className="text-amber-600 dark:text-amber-400">
                                                    Sin titular designado
                                                </p>
                                            )}
                                            <p className="flex items-center gap-2 text-muted-foreground">
                                                <Users className="h-3.5 w-3.5" />
                                                {company.active_members_count}{' '}
                                                miembros activos •{' '}
                                                {company.roles_count} roles
                                            </p>
                                        </div>

                                        {/* License Info */}
                                        <div className="space-y-1">
                                            <p className="font-medium text-muted-foreground">
                                                Licencia Efectiva
                                            </p>
                                            <div className="flex items-center gap-2">
                                                <Badge
                                                    variant="outline"
                                                    className="capitalize"
                                                >
                                                    {company.license.validity_status.replace(
                                                        '_',
                                                        ' ',
                                                    )}
                                                </Badge>
                                                {company.license.plan_name && (
                                                    <span className="font-medium text-foreground">
                                                        {
                                                            company.license
                                                                .plan_name
                                                        }
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-muted-foreground">
                                                {
                                                    company.license
                                                        .enabled_modules.length
                                                }{' '}
                                                módulos activos
                                                {company.license.max_users
                                                    ? ` • Máx. ${company.license.max_users} usuarios`
                                                    : ''}
                                            </p>
                                        </div>

                                        {/* Economic Summary (LTV & Balance) */}
                                        <div className="space-y-1">
                                            <p className="font-medium text-muted-foreground">
                                                Salud Económica (B2B)
                                            </p>
                                            <p className="text-foreground">
                                                Total Cobrado:{' '}
                                                <strong className="text-emerald-700 dark:text-emerald-400">
                                                    {formatMoney(
                                                        company.billing
                                                            ?.ltv_paid ?? 0,
                                                        company.billing
                                                            ?.currency_code ??
                                                            'PEN',
                                                    )}
                                                </strong>
                                            </p>
                                            <p className="text-muted-foreground">
                                                Por cobrar:{' '}
                                                <span
                                                    className={
                                                        (company.billing
                                                            ?.overdue_balance ??
                                                            0) > 0
                                                            ? 'font-semibold text-destructive'
                                                            : 'font-medium text-foreground'
                                                    }
                                                >
                                                    {formatMoney(
                                                        company.billing
                                                            ?.pending_balance ??
                                                            0,
                                                        company.billing
                                                            ?.currency_code ??
                                                            'PEN',
                                                    )}
                                                </span>
                                            </p>
                                        </div>

                                        {/* Database Info */}
                                        <div className="space-y-1">
                                            <p className="font-medium text-muted-foreground">
                                                Base Comercial PostgreSQL
                                            </p>
                                            {company.provisioning.database ? (
                                                <>
                                                    <p className="font-mono text-foreground">
                                                        {
                                                            company.provisioning
                                                                .database
                                                        }
                                                        {company.provisioning
                                                            .database_size_pretty && (
                                                            <span className="ml-1.5 font-sans text-xs font-semibold text-primary">
                                                                (
                                                                {
                                                                    company
                                                                        .provisioning
                                                                        .database_size_pretty
                                                                }
                                                                )
                                                            </span>
                                                        )}
                                                    </p>
                                                    <p className="text-muted-foreground">
                                                        Rol DML:{' '}
                                                        <code className="rounded bg-muted px-1">
                                                            {
                                                                company
                                                                    .provisioning
                                                                    .app_username
                                                            }
                                                        </code>
                                                    </p>
                                                </>
                                            ) : (
                                                <p className="text-muted-foreground">
                                                    Pendiente de aprovisionar (
                                                    <code>
                                                        rec_tenant_{company.id}
                                                    </code>
                                                    )
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}

                {/* Create Company Dialog */}
                <Dialog
                    open={createModalOpen}
                    onOpenChange={setCreateModalOpen}
                >
                    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
                        <form
                            onSubmit={handleCreateSubmit}
                            className="space-y-4"
                        >
                            <DialogHeader>
                                <DialogTitle>
                                    Registrar Nueva Empresa en Plataforma
                                </DialogTitle>
                                <DialogDescription>
                                    Crea el registro central de la organización,
                                    clona automáticamente las plantillas de
                                    roles empresariales y asigna opcionalmente a
                                    su titular.
                                </DialogDescription>
                            </DialogHeader>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1 sm:col-span-2">
                                    <Label htmlFor="create-legal-name">
                                        Razón Social *
                                    </Label>
                                    <Input
                                        id="create-legal-name"
                                        required
                                        value={createForm.data.legal_name}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            createForm.setData((prev) => ({
                                                ...prev,
                                                legal_name: val,
                                                slug: slugManuallyEdited
                                                    ? prev.slug
                                                    : slugify(
                                                          prev.trade_name ||
                                                              val,
                                                      ),
                                            }));
                                        }}
                                        placeholder="Ej. Inversiones Tecnológicas S.A.C."
                                    />
                                    <InputError
                                        message={createForm.errors.legal_name}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label htmlFor="create-trade-name">
                                        Nombre Comercial
                                    </Label>
                                    <Input
                                        id="create-trade-name"
                                        value={createForm.data.trade_name}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            createForm.setData((prev) => ({
                                                ...prev,
                                                trade_name: val,
                                                slug: slugManuallyEdited
                                                    ? prev.slug
                                                    : slugify(
                                                          val ||
                                                              prev.legal_name,
                                                      ),
                                            }));
                                        }}
                                        placeholder="Ej. InvTech Store"
                                    />
                                    <InputError
                                        message={createForm.errors.trade_name}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label htmlFor="create-slug">
                                        Identificador de Ruta (Slug) *
                                    </Label>
                                    <Input
                                        id="create-slug"
                                        required
                                        value={createForm.data.slug}
                                        onChange={(e) => {
                                            setSlugManuallyEdited(true);
                                            createForm.setData(
                                                'slug',
                                                e.target.value,
                                            );
                                        }}
                                        placeholder="invtech-store"
                                    />
                                    <InputError
                                        message={createForm.errors.slug}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label htmlFor="create-country">
                                        País (ISO-2) *
                                    </Label>
                                    <Input
                                        id="create-country"
                                        maxLength={2}
                                        required
                                        value={createForm.data.country_code}
                                        onChange={(e) =>
                                            createForm.setData(
                                                'country_code',
                                                e.target.value.toUpperCase(),
                                            )
                                        }
                                    />
                                    <InputError
                                        message={createForm.errors.country_code}
                                    />
                                </div>

                                <div className="grid grid-cols-3 gap-2">
                                    <div className="space-y-1">
                                        <Label htmlFor="create-tax-type">
                                            Tipo Doc *
                                        </Label>
                                        <Input
                                            id="create-tax-type"
                                            required
                                            value={createForm.data.tax_id_type}
                                            onChange={(e) =>
                                                createForm.setData(
                                                    'tax_id_type',
                                                    e.target.value.toUpperCase(),
                                                )
                                            }
                                        />
                                    </div>
                                    <div className="col-span-2 space-y-1">
                                        <Label htmlFor="create-tax-id">
                                            Número Fiscal *
                                        </Label>
                                        <Input
                                            id="create-tax-id"
                                            required
                                            value={createForm.data.tax_id}
                                            onChange={(e) =>
                                                createForm.setData(
                                                    'tax_id',
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="20601234567"
                                        />
                                    </div>
                                    <div className="col-span-3">
                                        <InputError
                                            message={createForm.errors.tax_id}
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <Label htmlFor="create-contact-email">
                                        Correo de Contacto *
                                    </Label>
                                    <Input
                                        id="create-contact-email"
                                        type="email"
                                        required
                                        value={createForm.data.contact_email}
                                        onChange={(e) =>
                                            createForm.setData(
                                                'contact_email',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="contacto@empresa.com"
                                    />
                                    <InputError
                                        message={
                                            createForm.errors.contact_email
                                        }
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label htmlFor="create-contact-phone">
                                        Teléfono de Contacto
                                    </Label>
                                    <Input
                                        id="create-contact-phone"
                                        value={createForm.data.contact_phone}
                                        onChange={(e) =>
                                            createForm.setData(
                                                'contact_phone',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="+51 999 888 777"
                                    />
                                    <InputError
                                        message={
                                            createForm.errors.contact_phone
                                        }
                                    />
                                </div>

                                <div className="space-y-2 border-t pt-3 sm:col-span-2">
                                    <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                                        Titular Inicial de la Empresa (Opcional)
                                    </p>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <div className="space-y-1">
                                            <Label htmlFor="create-owner-email">
                                                Correo del Propietario
                                            </Label>
                                            <Input
                                                id="create-owner-email"
                                                type="email"
                                                value={
                                                    createForm.data.owner_email
                                                }
                                                onChange={(e) =>
                                                    createForm.setData(
                                                        'owner_email',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="gerencia@empresa.com"
                                            />
                                            <InputError
                                                message={
                                                    createForm.errors
                                                        .owner_email
                                                }
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label htmlFor="create-owner-name">
                                                Nombre del Propietario
                                            </Label>
                                            <Input
                                                id="create-owner-name"
                                                value={
                                                    createForm.data.owner_name
                                                }
                                                onChange={(e) =>
                                                    createForm.setData(
                                                        'owner_name',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="Nombre completo"
                                            />
                                            <InputError
                                                message={
                                                    createForm.errors.owner_name
                                                }
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setCreateModalOpen(false)}
                                >
                                    Cancelar
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={createForm.processing}
                                >
                                    Registrar Empresa
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>

                {/* Edit Company Dialog */}
                {editingCompany && (
                    <Dialog
                        open={true}
                        onOpenChange={(open) =>
                            !open && setEditingCompany(null)
                        }
                    >
                        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
                            <form
                                onSubmit={handleEditSubmit}
                                className="space-y-4"
                            >
                                <DialogHeader>
                                    <DialogTitle>
                                        Editar Empresa:{' '}
                                        {editingCompany.legal_name}
                                    </DialogTitle>
                                    <DialogDescription>
                                        Actualice los datos fiscales, de
                                        contacto o el identificador de ruta.
                                    </DialogDescription>
                                </DialogHeader>

                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1 sm:col-span-2">
                                        <Label htmlFor="edit-legal-name">
                                            Razón Social *
                                        </Label>
                                        <Input
                                            id="edit-legal-name"
                                            required
                                            value={editForm.data.legal_name}
                                            onChange={(e) =>
                                                editForm.setData(
                                                    'legal_name',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                        <InputError
                                            message={editForm.errors.legal_name}
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <Label htmlFor="edit-trade-name">
                                            Nombre Comercial
                                        </Label>
                                        <Input
                                            id="edit-trade-name"
                                            value={editForm.data.trade_name}
                                            onChange={(e) =>
                                                editForm.setData(
                                                    'trade_name',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                        <InputError
                                            message={editForm.errors.trade_name}
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <Label htmlFor="edit-slug">
                                            Slug *
                                        </Label>
                                        <Input
                                            id="edit-slug"
                                            required
                                            value={editForm.data.slug}
                                            onChange={(e) =>
                                                editForm.setData(
                                                    'slug',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                        <InputError
                                            message={editForm.errors.slug}
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <Label htmlFor="edit-country">
                                            País (ISO-2) *
                                        </Label>
                                        <Input
                                            id="edit-country"
                                            maxLength={2}
                                            required
                                            value={editForm.data.country_code}
                                            onChange={(e) =>
                                                editForm.setData(
                                                    'country_code',
                                                    e.target.value.toUpperCase(),
                                                )
                                            }
                                        />
                                        <InputError
                                            message={
                                                editForm.errors.country_code
                                            }
                                        />
                                    </div>

                                    <div className="grid grid-cols-3 gap-2">
                                        <div className="space-y-1">
                                            <Label htmlFor="edit-tax-type">
                                                Tipo Doc *
                                            </Label>
                                            <Input
                                                id="edit-tax-type"
                                                required
                                                value={
                                                    editForm.data.tax_id_type
                                                }
                                                onChange={(e) =>
                                                    editForm.setData(
                                                        'tax_id_type',
                                                        e.target.value.toUpperCase(),
                                                    )
                                                }
                                            />
                                        </div>
                                        <div className="col-span-2 space-y-1">
                                            <Label htmlFor="edit-tax-id">
                                                Número Fiscal *
                                            </Label>
                                            <Input
                                                id="edit-tax-id"
                                                required
                                                value={editForm.data.tax_id}
                                                onChange={(e) =>
                                                    editForm.setData(
                                                        'tax_id',
                                                        e.target.value,
                                                    )
                                                }
                                            />
                                        </div>
                                        <div className="col-span-3">
                                            <InputError
                                                message={editForm.errors.tax_id}
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1">
                                        <Label htmlFor="edit-contact-email">
                                            Correo de Contacto *
                                        </Label>
                                        <Input
                                            id="edit-contact-email"
                                            type="email"
                                            required
                                            value={editForm.data.contact_email}
                                            onChange={(e) =>
                                                editForm.setData(
                                                    'contact_email',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                        <InputError
                                            message={
                                                editForm.errors.contact_email
                                            }
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <Label htmlFor="edit-contact-phone">
                                            Teléfono de Contacto
                                        </Label>
                                        <Input
                                            id="edit-contact-phone"
                                            value={editForm.data.contact_phone}
                                            onChange={(e) =>
                                                editForm.setData(
                                                    'contact_phone',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                        <InputError
                                            message={
                                                editForm.errors.contact_phone
                                            }
                                        />
                                    </div>

                                    {!editingCompany.owner && (
                                        <div className="space-y-2 border-t pt-3 sm:col-span-2">
                                            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                                                Asignar Titular Inicial (Sin
                                                propietario actual)
                                            </p>
                                            <div className="grid gap-3 sm:grid-cols-2">
                                                <div className="space-y-1">
                                                    <Label htmlFor="edit-owner-email">
                                                        Correo del Propietario
                                                    </Label>
                                                    <Input
                                                        id="edit-owner-email"
                                                        type="email"
                                                        value={
                                                            editForm.data
                                                                .owner_email
                                                        }
                                                        onChange={(e) =>
                                                            editForm.setData(
                                                                'owner_email',
                                                                e.target.value,
                                                            )
                                                        }
                                                    />
                                                </div>
                                                <div className="space-y-1">
                                                    <Label htmlFor="edit-owner-name">
                                                        Nombre del Propietario
                                                    </Label>
                                                    <Input
                                                        id="edit-owner-name"
                                                        value={
                                                            editForm.data
                                                                .owner_name
                                                        }
                                                        onChange={(e) =>
                                                            editForm.setData(
                                                                'owner_name',
                                                                e.target.value,
                                                            )
                                                        }
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <DialogFooter>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setEditingCompany(null)}
                                    >
                                        Cancelar
                                    </Button>
                                    <Button
                                        type="submit"
                                        disabled={editForm.processing}
                                    >
                                        Guardar Cambios
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                )}

                {/* Infrastructure & Provisioning Dialog */}
                {selectedProvisioningCompany && (
                    <Dialog
                        open={true}
                        onOpenChange={(open) =>
                            !open && setProvisioningCompanyId(null)
                        }
                    >
                        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-2">
                                    <Database className="h-5 w-5" />
                                    Infraestructura PostgreSQL:{' '}
                                    {selectedProvisioningCompany.legal_name}
                                </DialogTitle>
                                <DialogDescription>
                                    Estado de aislamiento físico, roles de base
                                    de datos segregados (DDL vs DML) y bitácora
                                    de etapas de aprovisionamiento.
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-4">
                                <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 text-xs sm:grid-cols-2">
                                    <div>
                                        <span className="text-muted-foreground">
                                            Estado Técnico:
                                        </span>{' '}
                                        <span className="font-semibold uppercase">
                                            {
                                                selectedProvisioningCompany
                                                    .provisioning.status
                                            }
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">
                                            Base de Datos:
                                        </span>{' '}
                                        <code className="font-semibold">
                                            {selectedProvisioningCompany
                                                .provisioning.database ??
                                                `rec_tenant_${selectedProvisioningCompany.id}`}
                                        </code>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">
                                            Servidor:
                                        </span>{' '}
                                        <code>
                                            {selectedProvisioningCompany
                                                .provisioning.host ??
                                                '127.0.0.1'}
                                            :
                                            {selectedProvisioningCompany
                                                .provisioning.port ?? 5432}
                                        </code>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">
                                            Usuario DML de Aplicación:
                                        </span>{' '}
                                        <code>
                                            {selectedProvisioningCompany
                                                .provisioning.app_username ??
                                                `rec_app_${selectedProvisioningCompany.id}`}
                                        </code>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">
                                            Tamaño Físico en Disco:
                                        </span>{' '}
                                        <strong className="font-mono text-primary">
                                            {selectedProvisioningCompany
                                                .provisioning
                                                .database_size_pretty ??
                                                'No disponible'}
                                        </strong>
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                        {can.manage_provisioning &&
                                            selectedProvisioningCompany.technical_provisioning_status ===
                                                'pending' && (
                                                <Button
                                                    size="sm"
                                                    disabled={provisioningBusy}
                                                    onClick={() =>
                                                        handleProvision(
                                                            selectedProvisioningCompany,
                                                        )
                                                    }
                                                    className="gap-1.5"
                                                >
                                                    <Play className="h-3.5 w-3.5" />
                                                    Aprovisionar Base Comercial
                                                </Button>
                                            )}

                                        {can.retry_provisioning &&
                                            selectedProvisioningCompany.technical_provisioning_status !==
                                                'pending' && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={provisioningBusy}
                                                    onClick={() =>
                                                        handleRetryProvision(
                                                            selectedProvisioningCompany,
                                                        )
                                                    }
                                                    className="gap-1.5"
                                                >
                                                    <RefreshCw className="h-3.5 w-3.5" />
                                                    Reintentar / Verificar
                                                </Button>
                                            )}

                                        {can.manage_provisioning &&
                                            selectedProvisioningCompany
                                                .provisioning.is_ready && (
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    disabled={provisioningBusy}
                                                    onClick={() =>
                                                        handleMigrateTenant(
                                                            selectedProvisioningCompany,
                                                        )
                                                    }
                                                    className="gap-1.5"
                                                >
                                                    <Database className="h-3.5 w-3.5" />
                                                    Ejecutar Migraciones
                                                    Comerciales
                                                </Button>
                                            )}
                                    </div>

                                    {can.retry_provisioning &&
                                        selectedProvisioningCompany.technical_provisioning_status ===
                                            'in_progress' && (
                                            <div className="flex items-center space-x-2">
                                                <Checkbox
                                                    id="force-retry-check"
                                                    checked={forceRetry}
                                                    onCheckedChange={(v) =>
                                                        setForceRetry(
                                                            Boolean(v),
                                                        )
                                                    }
                                                />
                                                <label
                                                    htmlFor="force-retry-check"
                                                    className="text-xs text-muted-foreground"
                                                >
                                                    Forzar recuperación si quedó
                                                    abandonado
                                                </label>
                                            </div>
                                        )}
                                </div>

                                {/* Execution Logs */}
                                <div className="space-y-2">
                                    <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                                        Historial de Etapas de Aprovisionamiento
                                    </h4>
                                    {selectedProvisioningCompany.provisioning
                                        .logs.length === 0 ? (
                                        <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                                            Aún no se han registrado ejecuciones
                                            de aprovisionamiento para esta
                                            empresa.
                                        </p>
                                    ) : (
                                        <div className="max-h-60 space-y-2 overflow-y-auto rounded-md border p-3">
                                            {selectedProvisioningCompany.provisioning.logs.map(
                                                (log) => (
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
                                                                    log.status ===
                                                                    'ready'
                                                                        ? 'secondary'
                                                                        : 'destructive'
                                                                }
                                                            >
                                                                {log.status}
                                                            </Badge>
                                                        </div>
                                                        {log.error_message && (
                                                            <p className="rounded bg-destructive/10 p-1.5 text-destructive">
                                                                {
                                                                    log.error_message
                                                                }
                                                            </p>
                                                        )}
                                                        <div className="flex justify-between text-[11px] text-muted-foreground">
                                                            <span>
                                                                Actor:{' '}
                                                                {log.executed_by
                                                                    ?.email ??
                                                                    'Sistema / CLI'}
                                                            </span>
                                                            <span>
                                                                {log.finished_at ??
                                                                    log.started_at}
                                                            </span>
                                                        </div>
                                                    </div>
                                                ),
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() =>
                                        setProvisioningCompanyId(null)
                                    }
                                >
                                    Cerrar
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                )}

                {/* 360° Customer Company Dossier Dialog */}
                {selected360Company && (
                    <Dialog
                        open={true}
                        onOpenChange={(open) =>
                            !open && setInspecting360CompanyId(null)
                        }
                    >
                        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
                            <DialogHeader>
                                <DialogTitle className="flex flex-wrap items-center gap-2 text-lg">
                                    <Building2 className="h-5 w-5 text-primary" />
                                    <span>
                                        Expediente 360°:{' '}
                                        {selected360Company.legal_name}
                                    </span>
                                    {renderAdminStatusBadge(
                                        selected360Company.administrative_status,
                                    )}
                                </DialogTitle>
                                <DialogDescription>
                                    {selected360Company.tax_id_type}:{' '}
                                    {selected360Company.tax_id} • Ruta:{' '}
                                    <code>/app/{selected360Company.slug}</code>{' '}
                                    • Contacto:{' '}
                                    {selected360Company.contact_email}
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-5">
                                {/* 1. Financial KPIs of the Customer */}
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                            <Banknote className="h-4 w-4 text-emerald-600" />
                                            1. Resumen Económico e Historial de
                                            Cobranza B2B
                                        </h4>
                                        <Link
                                            href={`/platform/billing?company=${encodeURIComponent(selected360Company.slug)}`}
                                            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                        >
                                            Ver Libro de Cobranza
                                            <ArrowUpRight className="h-3.5 w-3.5" />
                                        </Link>
                                    </div>

                                    <div className="grid gap-3 sm:grid-cols-4">
                                        <div className="rounded-lg border bg-emerald-500/5 p-3">
                                            <div className="text-[11px] text-muted-foreground">
                                                Mensualidad Activa
                                            </div>
                                            <div className="mt-0.5 text-base font-bold text-emerald-700 dark:text-emerald-300">
                                                {formatMoney(
                                                    selected360Company.billing
                                                        ?.mrr ?? 0,
                                                    selected360Company.billing
                                                        ?.currency_code ??
                                                        'PEN',
                                                )}
                                            </div>
                                        </div>

                                        <div className="rounded-lg border bg-muted/30 p-3">
                                            <div className="text-[11px] text-muted-foreground">
                                                Total Histórico Cobrado
                                            </div>
                                            <div className="mt-0.5 text-base font-bold">
                                                {formatMoney(
                                                    selected360Company.billing
                                                        ?.ltv_paid ?? 0,
                                                    selected360Company.billing
                                                        ?.currency_code ??
                                                        'PEN',
                                                )}
                                            </div>
                                        </div>

                                        <div className="rounded-lg border bg-muted/30 p-3">
                                            <div className="text-[11px] text-muted-foreground">
                                                Saldo por Cobrar
                                            </div>
                                            <div className="mt-0.5 text-base font-bold">
                                                {formatMoney(
                                                    selected360Company.billing
                                                        ?.pending_balance ?? 0,
                                                    selected360Company.billing
                                                        ?.currency_code ??
                                                        'PEN',
                                                )}
                                            </div>
                                        </div>

                                        <div
                                            className={`rounded-lg border p-3 ${
                                                (selected360Company.billing
                                                    ?.overdue_balance ?? 0) > 0
                                                    ? 'border-destructive/40 bg-destructive/5'
                                                    : 'bg-muted/30'
                                            }`}
                                        >
                                            <div className="text-[11px] text-muted-foreground">
                                                Deuda Vencida (Mora)
                                            </div>
                                            <div
                                                className={`mt-0.5 text-base font-bold ${
                                                    (selected360Company.billing
                                                        ?.overdue_balance ??
                                                        0) > 0
                                                        ? 'text-destructive'
                                                        : 'text-emerald-600'
                                                }`}
                                            >
                                                {formatMoney(
                                                    selected360Company.billing
                                                        ?.overdue_balance ?? 0,
                                                    selected360Company.billing
                                                        ?.currency_code ??
                                                        'PEN',
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Recent B2B Invoices */}
                                    {selected360Company.billing &&
                                        selected360Company.billing
                                            .recent_invoices.length > 0 && (
                                            <div className="rounded-lg border p-3 text-xs">
                                                <div className="mb-2 font-medium text-muted-foreground">
                                                    Últimos Documentos de Cobro
                                                    B2B (
                                                    {
                                                        selected360Company
                                                            .billing
                                                            .invoices_count
                                                    }{' '}
                                                    emitidos)
                                                </div>
                                                <div className="divide-y">
                                                    {selected360Company.billing.recent_invoices.map(
                                                        (inv) => (
                                                            <div
                                                                key={inv.id}
                                                                className="flex flex-wrap items-center justify-between gap-2 py-2"
                                                            >
                                                                <div className="flex items-center gap-2">
                                                                    <code className="rounded bg-muted px-1.5 py-0.5 font-semibold">
                                                                        {
                                                                            inv.invoice_number
                                                                        }
                                                                    </code>
                                                                    <span>
                                                                        {
                                                                            inv.concept
                                                                        }
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center gap-2">
                                                                    <span className="font-semibold">
                                                                        {formatMoney(
                                                                            inv.total_amount,
                                                                            inv.currency_code,
                                                                        )}
                                                                    </span>
                                                                    <Badge
                                                                        variant={
                                                                            inv.status ===
                                                                            'paid'
                                                                                ? 'secondary'
                                                                                : inv.status ===
                                                                                    'overdue'
                                                                                  ? 'destructive'
                                                                                  : 'outline'
                                                                        }
                                                                        className="text-[10px] uppercase"
                                                                    >
                                                                        {inv.status ===
                                                                        'paid'
                                                                            ? 'Pagada'
                                                                            : inv.status ===
                                                                                'overdue'
                                                                              ? 'Vencida'
                                                                              : inv.status ===
                                                                                  'pending'
                                                                                ? 'Pendiente'
                                                                                : 'Anulada'}
                                                                    </Badge>
                                                                </div>
                                                            </div>
                                                        ),
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                </div>

                                {/* 2. Contract, Seats & Enabled Commercial Modules */}
                                <div className="space-y-2 border-t pt-4">
                                    <div className="flex items-center justify-between">
                                        <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                            <KeyRound className="h-4 w-4 text-primary" />
                                            2. Contrato de Licencia, Asientos y
                                            Módulos Comerciales
                                        </h4>
                                        {can.view_licenses && (
                                            <Link
                                                href={`/platform/licenses?company=${encodeURIComponent(selected360Company.slug)}`}
                                                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                            >
                                                Gestionar Contrato
                                                <ArrowUpRight className="h-3.5 w-3.5" />
                                            </Link>
                                        )}
                                    </div>

                                    <div className="grid gap-3 rounded-lg border bg-muted/30 p-3.5 text-xs sm:grid-cols-2">
                                        <div className="space-y-1">
                                            <div>
                                                <span className="text-muted-foreground">
                                                    Plan Vigente:
                                                </span>{' '}
                                                <strong>
                                                    {selected360Company.license
                                                        .plan_name ??
                                                        'Sin licencia activa'}
                                                </strong>
                                            </div>
                                            <div>
                                                <span className="text-muted-foreground">
                                                    Clave:
                                                </span>{' '}
                                                <code>
                                                    {selected360Company.license
                                                        .license_key ?? 'N/A'}
                                                </code>
                                            </div>
                                            <div>
                                                <span className="text-muted-foreground">
                                                    Cupo de Usuarios:
                                                </span>{' '}
                                                <strong>
                                                    {
                                                        selected360Company.active_members_count
                                                    }{' '}
                                                    /{' '}
                                                    {selected360Company.license
                                                        .max_users ?? 0}{' '}
                                                    asientos ocupados
                                                </strong>
                                            </div>
                                        </div>

                                        <div className="space-y-1.5">
                                            <div className="text-muted-foreground">
                                                Módulos Habilitados (
                                                {
                                                    selected360Company.license
                                                        .enabled_modules.length
                                                }
                                                ):
                                            </div>
                                            <div className="flex flex-wrap gap-1">
                                                {selected360Company.license
                                                    .enabled_modules.length ===
                                                0 ? (
                                                    <span className="text-muted-foreground">
                                                        Ninguno
                                                    </span>
                                                ) : (
                                                    selected360Company.license.enabled_modules.map(
                                                        (slug) => (
                                                            <Badge
                                                                key={slug}
                                                                variant="secondary"
                                                                className="text-[11px]"
                                                            >
                                                                {slug}
                                                            </Badge>
                                                        ),
                                                    )
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* 3. PostgreSQL Multi-Tenant Storage & Identity */}
                                <div className="space-y-2 border-t pt-4">
                                    <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                        <Database className="h-4 w-4 text-blue-600" />
                                        3. Aislamiento PostgreSQL y
                                        Almacenamiento Físico
                                    </h4>
                                    <div className="grid gap-3 rounded-lg border bg-muted/30 p-3.5 text-xs sm:grid-cols-3">
                                        <div>
                                            <span className="text-muted-foreground">
                                                Base de Datos:
                                            </span>
                                            <div className="mt-0.5 font-mono font-semibold">
                                                {selected360Company.provisioning
                                                    .database ??
                                                    `rec_tenant_${selected360Company.id}`}
                                            </div>
                                        </div>
                                        <div>
                                            <span className="text-muted-foreground">
                                                Tamaño en Disco (
                                                <code>pg_database_size</code>):
                                            </span>
                                            <div className="mt-0.5 font-mono font-bold text-primary">
                                                {selected360Company.provisioning
                                                    .database_size_pretty ??
                                                    'Sin aprovisionar'}
                                            </div>
                                        </div>
                                        <div>
                                            <span className="text-muted-foreground">
                                                Rol DML de Aplicación:
                                            </span>
                                            <div className="mt-0.5 font-mono">
                                                {selected360Company.provisioning
                                                    .app_username ??
                                                    `rec_app_${selected360Company.id}`}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() =>
                                        setInspecting360CompanyId(null)
                                    }
                                >
                                    Cerrar Expediente
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                )}
            </div>
        </>
    );
}
