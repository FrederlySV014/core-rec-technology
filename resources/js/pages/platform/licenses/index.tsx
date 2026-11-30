import { Head, router, setLayoutProps } from '@inertiajs/react';
import {
    AlertTriangle,
    Boxes,
    CheckCircle2,
    Clock,
    FileText,
    KeyRound,
    Plus,
    RefreshCw,
    Search,
    X,
} from 'lucide-react';
import { type FormEventHandler, useMemo, useState } from 'react';
import PlatformLicenseController from '@/actions/App/Http/Controllers/Platform/PlatformLicenseController';
import { LicenseCard } from '@/components/platform/licenses/license-card';
import { LicenseDetailDialog } from '@/components/platform/licenses/license-detail-dialog';
import { LicenseEditDialog } from '@/components/platform/licenses/license-edit-dialog';
import { LicenseIssueDialog } from '@/components/platform/licenses/license-issue-dialog';
import { LicenseRenewDialog } from '@/components/platform/licenses/license-renew-dialog';
import { LicenseStatusDialog } from '@/components/platform/licenses/license-status-dialog';
import { ModulesCatalogTab } from '@/components/platform/licenses/modules-catalog-tab';
import {
    type LicenseAdminStatus,
    type LicenseItem,
    type PlatformLicensesPageProps,
    SELECT_CLASS,
} from '@/components/platform/licenses/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export default function PlatformLicensesIndex({
    licenses,
    companies,
    modulesCatalog,
    subscriptionPlans = [],
    stats,
    filters,
    can,
}: PlatformLicensesPageProps) {
    setLayoutProps({
        breadcrumbs: [
            { title: 'Core Administrativo', href: '/platform/companies' },
            {
                title: 'Licencias y Módulos',
                href: PlatformLicenseController.index.url(),
            },
        ],
    });

    const [activeTab, setActiveTab] = useState<'licenses' | 'modules'>(
        'licenses',
    );
    const [search, setSearch] = useState(filters.search || '');
    const [companyFilter, setCompanyFilter] = useState(
        filters.company || 'all',
    );
    const [validityFilter, setValidityFilter] = useState(
        filters.validity_status || 'all',
    );
    const [adminStatusFilter, setAdminStatusFilter] = useState(
        filters.administrative_status || 'all',
    );

    const [issueModalCompanyId, setIssueModalCompanyId] = useState<
        number | null
    >(null);
    const [issueOpen, setIssueOpen] = useState(false);
    const [renewModalLicense, setRenewModalLicense] =
        useState<LicenseItem | null>(null);
    const [renewOpen, setRenewOpen] = useState(false);
    const [editingLicenseId, setEditingLicenseId] = useState<number | null>(
        null,
    );
    const [inspectingLicenseId, setInspectingLicenseId] = useState<
        number | null
    >(null);
    const [statusModalState, setStatusModalState] = useState<{
        licenseId: number;
        defaultStatus: LicenseAdminStatus;
    } | null>(null);

    const coreModuleIds = useMemo(
        () =>
            modulesCatalog
                .filter((m) => m.is_core && m.status === 'active')
                .map((m) => m.id),
        [modulesCatalog],
    );

    const editingLicense = useMemo(
        () => licenses.find((l) => l.id === editingLicenseId) ?? null,
        [licenses, editingLicenseId],
    );

    const inspectingLicense = useMemo(
        () => licenses.find((l) => l.id === inspectingLicenseId) ?? null,
        [licenses, inspectingLicenseId],
    );

    const statusModalLicense = useMemo(
        () =>
            statusModalState
                ? (licenses.find((l) => l.id === statusModalState.licenseId) ??
                  null)
                : null,
        [licenses, statusModalState],
    );

    const uncoveredCompanies = useMemo(
        () =>
            companies.filter(
                (c) =>
                    c.administrative_status !== 'cancelled' &&
                    !['active', 'grace_period'].includes(
                        c.effective_license.validity_status,
                    ),
            ),
        [companies],
    );

    const applyFilters: FormEventHandler = (e) => {
        e.preventDefault();
        router.get(
            PlatformLicenseController.index.url({
                query: {
                    search: search.trim() || undefined,
                    company:
                        companyFilter !== 'all' ? companyFilter : undefined,
                    validity_status:
                        validityFilter !== 'all' ? validityFilter : undefined,
                    administrative_status:
                        adminStatusFilter !== 'all'
                            ? adminStatusFilter
                            : undefined,
                },
            }),
            {},
            { preserveState: true, preserveScroll: true },
        );
    };

    const clearFilters = () => {
        setSearch('');
        setCompanyFilter('all');
        setValidityFilter('all');
        setAdminStatusFilter('all');
        router.get(
            PlatformLicenseController.index.url(),
            {},
            { preserveState: true, preserveScroll: true },
        );
    };

    const hasActiveFilters =
        Boolean(filters.search) ||
        filters.company !== 'all' ||
        filters.validity_status !== 'all' ||
        filters.administrative_status !== 'all';

    const openIssueModal = (preselectedCompanyId: number | null = null) => {
        setIssueModalCompanyId(preselectedCompanyId);
        setIssueOpen(true);
    };

    const openRenewModal = (license: LicenseItem | null = null) => {
        setRenewModalLicense(license);
        setRenewOpen(true);
    };

    return (
        <>
            <Head title="Licencias, Renovaciones y Módulos — Core Administrativo" />

            <div className="mx-auto flex max-w-7xl flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">
                            Licencias, Renovaciones y Catálogo de Módulos
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Gobernanza central de contratos empresariales,
                            periodos de gracia, cupos de usuarios y módulos del
                            Sistema de Gestión Comercial.
                        </p>
                    </div>

                    {can.manage_licenses && (
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                variant="outline"
                                onClick={() => openRenewModal(null)}
                            >
                                <RefreshCw className="mr-2 h-4 w-4" />
                                Renovar Contrato
                            </Button>
                            <Button onClick={() => openIssueModal(null)}>
                                <Plus className="mr-2 h-4 w-4" />
                                Emitir Licencia
                            </Button>
                        </div>
                    )}
                </div>

                {/* KPI Summary Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center justify-between gap-2">
                                <span>Total Contratos</span>
                                <FileText className="h-4 w-4 text-muted-foreground" />
                            </CardDescription>
                            <CardTitle className="text-2xl">
                                {stats.total_licenses}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            Historial central de licencias
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center justify-between gap-2">
                                <span>Licencias Activas Hoy</span>
                                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                            </CardDescription>
                            <CardTitle className="text-2xl text-emerald-600 dark:text-emerald-400">
                                {stats.active_licenses}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            Acceso comercial completo
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center justify-between gap-2">
                                <span>Gracia / Por Vencer</span>
                                <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                            </CardDescription>
                            <CardTitle className="text-2xl text-amber-600 dark:text-amber-400">
                                {stats.grace_period_licenses} /{' '}
                                {stats.expiring_soon_licenses}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            En gracia / vencen ≤15 días
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center justify-between gap-2">
                                <span>Sin Licencia Activa</span>
                                <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                            </CardDescription>
                            <CardTitle className="text-2xl text-rose-600 dark:text-rose-400">
                                {stats.companies_without_active_license}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            Empresas sin cobertura vigente
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center justify-between gap-2">
                                <span>Módulos Activos</span>
                                <Boxes className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                            </CardDescription>
                            <CardTitle className="text-2xl text-blue-600 dark:text-blue-400">
                                {stats.active_modules} / {stats.total_modules}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            Catálogo comercial SaaS
                        </CardContent>
                    </Card>
                </div>

                {/* Uncovered Companies Callout */}
                {uncoveredCompanies.length > 0 && can.manage_licenses && (
                    <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 sm:flex-row sm:items-center">
                        <div className="space-y-1 text-xs">
                            <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                                <AlertTriangle className="h-4 w-4" />
                                Empresas sin licencia activa o periodo de gracia
                                ({uncoveredCompanies.length})
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                {uncoveredCompanies.slice(0, 5).map((comp) => (
                                    <Badge
                                        key={comp.id}
                                        variant="outline"
                                        className="border-amber-500/40 bg-background text-[11px]"
                                    >
                                        {comp.legal_name} (
                                        {comp.effective_license.validity_status}
                                        )
                                    </Badge>
                                ))}
                                {uncoveredCompanies.length > 5 && (
                                    <span className="text-muted-foreground">
                                        y {uncoveredCompanies.length - 5} más
                                    </span>
                                )}
                            </div>
                        </div>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                                openIssueModal(uncoveredCompanies[0].id)
                            }
                        >
                            <Plus className="mr-1.5 h-3.5 w-3.5" />
                            Emitir para {uncoveredCompanies[0].legal_name}
                        </Button>
                    </div>
                )}

                {/* Tab Navigation */}
                <div className="flex flex-wrap items-center gap-2 border-b pb-3">
                    <Button
                        variant={
                            activeTab === 'licenses' ? 'default' : 'outline'
                        }
                        size="sm"
                        onClick={() => setActiveTab('licenses')}
                    >
                        <KeyRound className="mr-2 h-4 w-4" />
                        Contratos y Licencias ({licenses.length})
                    </Button>
                    <Button
                        variant={
                            activeTab === 'modules' ? 'default' : 'outline'
                        }
                        size="sm"
                        onClick={() => setActiveTab('modules')}
                    >
                        <Boxes className="mr-2 h-4 w-4" />
                        Catálogo Maestro de Módulos ({modulesCatalog.length})
                    </Button>
                </div>

                {/* TAB 1: LICENSES */}
                {activeTab === 'licenses' && (
                    <div className="space-y-4">
                        {/* Filters */}
                        <Card>
                            <CardContent className="pt-6">
                                <form
                                    onSubmit={applyFilters}
                                    className="grid gap-3 md:grid-cols-12"
                                >
                                    <div className="relative md:col-span-4">
                                        <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                        <Input
                                            value={search}
                                            onChange={(e) =>
                                                setSearch(e.target.value)
                                            }
                                            placeholder="Buscar por clave, plan, empresa o RUC..."
                                            className="pl-9"
                                        />
                                    </div>

                                    <div className="md:col-span-2">
                                        <select
                                            aria-label="Filtrar por empresa"
                                            value={companyFilter}
                                            onChange={(e) =>
                                                setCompanyFilter(e.target.value)
                                            }
                                            className={SELECT_CLASS}
                                        >
                                            <option value="all">
                                                Todas las empresas
                                            </option>
                                            {companies.map((c) => (
                                                <option
                                                    key={c.id}
                                                    value={c.slug}
                                                >
                                                    {c.legal_name} ({c.tax_id})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="md:col-span-2">
                                        <select
                                            aria-label="Filtrar por vigencia"
                                            value={validityFilter}
                                            onChange={(e) =>
                                                setValidityFilter(
                                                    e.target.value,
                                                )
                                            }
                                            className={SELECT_CLASS}
                                        >
                                            <option value="all">
                                                Vigencia: Todas
                                            </option>
                                            <option value="active">
                                                Vigente (Activa)
                                            </option>
                                            <option value="expiring_soon">
                                                Por vencer (≤15 días)
                                            </option>
                                            <option value="grace_period">
                                                En Periodo de Gracia
                                            </option>
                                            <option value="future">
                                                Futura / Programada
                                            </option>
                                            <option value="expired">
                                                Vencida
                                            </option>
                                            <option value="none">
                                                Sin Vigencia
                                            </option>
                                        </select>
                                    </div>

                                    <div className="md:col-span-2">
                                        <select
                                            aria-label="Filtrar por estado administrativo"
                                            value={adminStatusFilter}
                                            onChange={(e) =>
                                                setAdminStatusFilter(
                                                    e.target.value,
                                                )
                                            }
                                            className={SELECT_CLASS}
                                        >
                                            <option value="all">
                                                Estado Admin: Todos
                                            </option>
                                            <option value="active">
                                                Activa
                                            </option>
                                            <option value="draft">
                                                Borrador
                                            </option>
                                            <option value="suspended">
                                                Suspendida
                                            </option>
                                            <option value="cancelled">
                                                Cancelada
                                            </option>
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
                                        {hasActiveFilters && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                title="Limpiar filtros"
                                                aria-label="Limpiar filtros"
                                                onClick={clearFilters}
                                            >
                                                <X className="h-4 w-4" />
                                            </Button>
                                        )}
                                    </div>
                                </form>
                            </CardContent>
                        </Card>

                        {/* License List */}
                        {licenses.length === 0 ? (
                            <Card>
                                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                                    <KeyRound className="mb-3 h-10 w-10 text-muted-foreground" />
                                    <h3 className="text-base font-semibold">
                                        No se encontraron licencias registradas
                                    </h3>
                                    <p className="mt-1 max-w-md text-sm text-muted-foreground">
                                        Emite una licencia inicial para una
                                        empresa o ajusta los filtros de
                                        búsqueda.
                                    </p>
                                </CardContent>
                            </Card>
                        ) : (
                            <div className="grid gap-4">
                                {licenses.map((lic) => (
                                    <LicenseCard
                                        key={lic.id}
                                        license={lic}
                                        can={can}
                                        onInspect={(item) =>
                                            setInspectingLicenseId(item.id)
                                        }
                                        onEdit={(item) =>
                                            setEditingLicenseId(item.id)
                                        }
                                        onRenew={(item) => openRenewModal(item)}
                                        onChangeStatus={(item, nextStatus) =>
                                            setStatusModalState({
                                                licenseId: item.id,
                                                defaultStatus: nextStatus,
                                            })
                                        }
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 2: MODULES CATALOG */}
                {activeTab === 'modules' && (
                    <ModulesCatalogTab
                        modulesCatalog={modulesCatalog}
                        can={can}
                    />
                )}
            </div>

            {/* MODALS */}
            {issueOpen && (
                <LicenseIssueDialog
                    companies={companies}
                    modulesCatalog={modulesCatalog}
                    coreModuleIds={coreModuleIds}
                    subscriptionPlans={subscriptionPlans}
                    preselectedCompanyId={issueModalCompanyId}
                    onClose={() => setIssueOpen(false)}
                />
            )}

            {renewOpen && (
                <LicenseRenewDialog
                    companies={companies}
                    modulesCatalog={modulesCatalog}
                    coreModuleIds={coreModuleIds}
                    subscriptionPlans={subscriptionPlans}
                    initialLicense={renewModalLicense}
                    onClose={() => setRenewOpen(false)}
                />
            )}

            {editingLicense && (
                <LicenseEditDialog
                    key={editingLicense.id}
                    license={editingLicense}
                    modulesCatalog={modulesCatalog}
                    coreModuleIds={coreModuleIds}
                    onClose={() => setEditingLicenseId(null)}
                />
            )}

            {statusModalLicense && statusModalState && (
                <LicenseStatusDialog
                    key={`${statusModalLicense.id}-${statusModalState.defaultStatus}`}
                    license={statusModalLicense}
                    defaultStatus={statusModalState.defaultStatus}
                    onClose={() => setStatusModalState(null)}
                />
            )}

            <LicenseDetailDialog
                license={inspectingLicense}
                onClose={() => setInspectingLicenseId(null)}
            />
        </>
    );
}
