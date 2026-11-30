import { Head, Link, router, setLayoutProps } from '@inertiajs/react';
import {
    AlertTriangle,
    Building2,
    CheckCircle2,
    Database,
    KeyRound,
    PauseCircle,
    Plus,
    Search,
    X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CompanyCard } from '@/components/platform/companies/company-card';
import { CompanyCreateDialog } from '@/components/platform/companies/company-create-dialog';
import { CompanyDossier360Dialog } from '@/components/platform/companies/company-dossier-360-dialog';
import { CompanyEditDialog } from '@/components/platform/companies/company-edit-dialog';
import { CompanyFiscalCorrectionDialog } from '@/components/platform/companies/company-fiscal-correction-dialog';
import { CompanyProvisioningDialog } from '@/components/platform/companies/company-provisioning-dialog';
import { CompanyStatusDialog } from '@/components/platform/companies/company-status-dialog';
import type {
    CompanyItem,
    PlatformCompaniesPageProps,
} from '@/components/platform/companies/types';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export default function PlatformCompaniesIndex({
    companies,
    stats,
    filters,
    fiscalCatalog,
    can,
}: PlatformCompaniesPageProps) {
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
    const [countryFilter, setCountryFilter] = useState('all');

    const [createModalOpen, setCreateModalOpen] = useState(false);
    const [editingCompanyId, setEditingCompanyId] = useState<number | null>(
        null,
    );
    const [correctingFiscalCompanyId, setCorrectingFiscalCompanyId] = useState<
        number | null
    >(null);
    const [statusModalState, setStatusModalState] = useState<{
        companyId: number;
        defaultStatus: 'active' | 'suspended' | 'cancelled';
    } | null>(null);
    const [provisioningCompanyId, setProvisioningCompanyId] = useState<
        number | null
    >(null);
    const [inspecting360CompanyId, setInspecting360CompanyId] = useState<
        number | null
    >(null);

    const editingCompany = useMemo(
        () => companies.find((c) => c.id === editingCompanyId) ?? null,
        [companies, editingCompanyId],
    );

    const correctingFiscalCompany = useMemo(
        () => companies.find((c) => c.id === correctingFiscalCompanyId) ?? null,
        [companies, correctingFiscalCompanyId],
    );

    const statusModalCompany = useMemo(
        () =>
            statusModalState
                ? (companies.find((c) => c.id === statusModalState.companyId) ??
                  null)
                : null,
        [companies, statusModalState],
    );

    const selectedProvisioningCompany = useMemo(
        () => companies.find((c) => c.id === provisioningCompanyId) ?? null,
        [companies, provisioningCompanyId],
    );

    const selected360Company = useMemo(
        () => companies.find((c) => c.id === inspecting360CompanyId) ?? null,
        [companies, inspecting360CompanyId],
    );

    const existingCompanyNames = useMemo(
        () =>
            companies.map((c) => ({
                id: c.id,
                country_code: c.country_code,
                legal_name: c.legal_name,
            })),
        [companies],
    );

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
            if (countryFilter !== 'all' && c.country_code !== countryFilter) {
                return false;
            }
            if (searchQuery.trim() !== '') {
                const q = searchQuery.toLowerCase();
                const matches =
                    c.legal_name.toLowerCase().includes(q) ||
                    (c.trade_name && c.trade_name.toLowerCase().includes(q)) ||
                    c.tax_id.toLowerCase().includes(q) ||
                    c.slug.toLowerCase().includes(q) ||
                    c.contact_email.toLowerCase().includes(q) ||
                    (c.legal_rep_name &&
                        c.legal_rep_name.toLowerCase().includes(q));
                if (!matches) return false;
            }
            return true;
        });
    }, [
        companies,
        adminStatusFilter,
        provStatusFilter,
        countryFilter,
        searchQuery,
    ]);

    const hasActiveFilters =
        searchQuery.trim() !== '' ||
        countryFilter !== 'all' ||
        adminStatusFilter !== 'all' ||
        provStatusFilter !== 'all';

    const handleClearFilters = () => {
        setSearchQuery('');
        setCountryFilter('all');
        setAdminStatusFilter('all');
        setProvStatusFilter('all');
    };

    const handleResendOwnerSetup = (companyId: number) => {
        router.post(
            `/platform/companies/${companyId}/owner/resend-setup`,
            {},
            { preserveScroll: true },
        );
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
                            Gobernanza legal y fiscal de organizaciones
                            clientes, trazabilidad normativa, titularidad e
                            infraestructura aislada en PostgreSQL.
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
                                onClick={() => setCreateModalOpen(true)}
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
                            <CardDescription className="flex items-center justify-between gap-2">
                                <span>Total Empresas</span>
                                <Building2 className="h-4 w-4 text-muted-foreground" />
                            </CardDescription>
                            <CardTitle className="text-2xl">
                                {stats.total}
                            </CardTitle>
                        </CardHeader>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center justify-between gap-2">
                                <span>Empresas Activas</span>
                                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                            </CardDescription>
                            <CardTitle className="text-2xl text-emerald-600 dark:text-emerald-400">
                                {stats.active}
                            </CardTitle>
                        </CardHeader>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center justify-between gap-2">
                                <span>Suspendidas</span>
                                <PauseCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                            </CardDescription>
                            <CardTitle className="text-2xl text-amber-600 dark:text-amber-400">
                                {stats.suspended}
                            </CardTitle>
                        </CardHeader>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center justify-between gap-2">
                                <span>Bases Comerciales Listas</span>
                                <Database className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                            </CardDescription>
                            <CardTitle className="text-2xl text-emerald-600 dark:text-emerald-400">
                                {stats.provisioned_ready}
                            </CardTitle>
                        </CardHeader>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center justify-between gap-2">
                                <span>Aprovisionamientos con Fallo</span>
                                <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                            </CardDescription>
                            <CardTitle className="text-2xl text-rose-600 dark:text-rose-400">
                                {stats.provisioning_failed}
                            </CardTitle>
                        </CardHeader>
                    </Card>
                </div>

                {/* Search & Filters */}
                <div className="space-y-2.5 rounded-xl border bg-card p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="relative flex-1">
                            <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Buscar por razón social, nombre comercial, RUC/Tax ID, representante, slug o correo..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-9"
                            />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <select
                                aria-label="Filtrar por país"
                                value={countryFilter}
                                onChange={(e) =>
                                    setCountryFilter(e.target.value)
                                }
                                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                            >
                                <option value="all">País: Todos</option>
                                {fiscalCatalog.countries.map((c) => (
                                    <option key={c.code} value={c.code}>
                                        {c.name} ({c.code})
                                    </option>
                                ))}
                            </select>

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
                                <option value="pending">
                                    Sin Aprovisionar
                                </option>
                                <option value="in_progress">En Progreso</option>
                                <option value="failed">Con Fallo</option>
                            </select>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span>
                            Mostrando{' '}
                            <strong className="text-foreground">
                                {filteredCompanies.length}
                            </strong>{' '}
                            de{' '}
                            <strong className="text-foreground">
                                {companies.length}
                            </strong>{' '}
                            empresas
                        </span>
                        {hasActiveFilters && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={handleClearFilters}
                                className="h-7 gap-1 px-2 text-xs"
                            >
                                <X className="h-3.5 w-3.5" />
                                Limpiar filtros
                            </Button>
                        )}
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
                        {filteredCompanies.map((company: CompanyItem) => (
                            <CompanyCard
                                key={company.id}
                                company={company}
                                can={can}
                                onInspect360={(c) =>
                                    setInspecting360CompanyId(c.id)
                                }
                                onOpenProvisioning={(c) =>
                                    setProvisioningCompanyId(c.id)
                                }
                                onOpenEdit={(c) => setEditingCompanyId(c.id)}
                                onOpenStatus={(c, nextStatus) =>
                                    setStatusModalState({
                                        companyId: c.id,
                                        defaultStatus: nextStatus,
                                    })
                                }
                                onResendOwnerSetup={handleResendOwnerSetup}
                            />
                        ))}
                    </div>
                )}

                {/* Modals */}
                {createModalOpen && (
                    <CompanyCreateDialog
                        fiscalCatalog={fiscalCatalog}
                        existingCompanyNames={existingCompanyNames}
                        onClose={() => setCreateModalOpen(false)}
                    />
                )}

                {editingCompany && (
                    <CompanyEditDialog
                        key={editingCompany.id}
                        company={editingCompany}
                        fiscalCatalog={fiscalCatalog}
                        can={can}
                        existingCompanyNames={existingCompanyNames}
                        onClose={() => setEditingCompanyId(null)}
                        onOpenFiscalCorrection={(c) =>
                            setCorrectingFiscalCompanyId(c.id)
                        }
                        onResendOwnerSetup={handleResendOwnerSetup}
                    />
                )}

                {correctingFiscalCompany && (
                    <CompanyFiscalCorrectionDialog
                        key={correctingFiscalCompany.id}
                        company={correctingFiscalCompany}
                        fiscalCatalog={fiscalCatalog}
                        onClose={() => setCorrectingFiscalCompanyId(null)}
                        onSuccess={() => {
                            setCorrectingFiscalCompanyId(null);
                            setEditingCompanyId(null);
                        }}
                    />
                )}

                {statusModalCompany && statusModalState && (
                    <CompanyStatusDialog
                        key={`${statusModalCompany.id}-${statusModalState.defaultStatus}`}
                        company={statusModalCompany}
                        defaultStatus={statusModalState.defaultStatus}
                        onClose={() => setStatusModalState(null)}
                    />
                )}

                {selectedProvisioningCompany && (
                    <CompanyProvisioningDialog
                        key={selectedProvisioningCompany.id}
                        company={selectedProvisioningCompany}
                        can={can}
                        onClose={() => setProvisioningCompanyId(null)}
                    />
                )}

                <CompanyDossier360Dialog
                    company={selected360Company}
                    fiscalCatalog={fiscalCatalog}
                    can={can}
                    onClose={() => setInspecting360CompanyId(null)}
                />
            </div>
        </>
    );
}
