import { Head, router, setLayoutProps } from '@inertiajs/react';
import {
    AlertTriangle,
    Banknote,
    ChevronLeft,
    ChevronRight,
    Clock,
    Download,
    FileSpreadsheet,
    Layers,
    Play,
    Plus,
    Receipt,
    Search,
    TrendingUp,
    X,
} from 'lucide-react';
import { type FormEventHandler, useMemo, useState } from 'react';
import PlatformBillingController from '@/actions/App/Http/Controllers/Platform/PlatformBillingController';
import { InvoiceCard } from '@/components/platform/billing/invoice-card';
import { InvoiceDetailDialog } from '@/components/platform/billing/invoice-detail-dialog';
import { InvoiceIssueDialog } from '@/components/platform/billing/invoice-issue-dialog';
import { InvoicePayDialog } from '@/components/platform/billing/invoice-pay-dialog';
import { InvoiceVoidDialog } from '@/components/platform/billing/invoice-void-dialog';
import { PlanFormDialog } from '@/components/platform/billing/plan-form-dialog';
import { PlansCatalogTab } from '@/components/platform/billing/plans-catalog-tab';
import {
    formatMoney,
    type PlanItem,
    type PlatformBillingPageProps,
    SELECT_CLASS,
} from '@/components/platform/billing/types';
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

export default function PlatformBillingIndex({
    summary,
    invoices,
    pagination,
    plans,
    companies,
    modulesCatalog,
    filters,
    can,
}: PlatformBillingPageProps) {
    setLayoutProps({
        breadcrumbs: [
            { title: 'Core Administrativo', href: '/platform/companies' },
            {
                title: 'Finanzas, Planes y Cobranza',
                href: PlatformBillingController.index.url(),
            },
        ],
    });

    const [activeTab, setActiveTab] = useState<'invoices' | 'plans'>(
        'invoices',
    );
    const [search, setSearch] = useState(filters.search || '');
    const [statusFilter, setStatusFilter] = useState(filters.status || 'all');
    const [invoiceTypeFilter, setInvoiceTypeFilter] = useState(
        filters.invoice_type || 'all',
    );
    const [companyFilter, setCompanyFilter] = useState(
        filters.company || 'all',
    );
    const [currencyFilter, setCurrencyFilter] = useState(
        filters.currency || 'all',
    );
    const [dateFrom, setDateFrom] = useState(filters.date_from || '');
    const [dateTo, setDateTo] = useState(filters.date_to || '');
    const [runningCycle, setRunningCycle] = useState(false);

    const [issueInvoiceOpen, setIssueInvoiceOpen] = useState(false);
    const [payingInvoiceId, setPayingInvoiceId] = useState<number | null>(null);
    const [voidingInvoiceId, setVoidingInvoiceId] = useState<number | null>(
        null,
    );
    const [inspectingInvoiceId, setInspectingInvoiceId] = useState<
        number | null
    >(null);
    const [planModalOpen, setPlanModalOpen] = useState(false);
    const [editingPlan, setEditingPlan] = useState<PlanItem | null>(null);

    const coreModuleIds = useMemo(
        () =>
            modulesCatalog
                .filter((m) => m.is_core && m.status === 'active')
                .map((m) => m.id),
        [modulesCatalog],
    );

    const payingInvoice = useMemo(
        () => invoices.find((inv) => inv.id === payingInvoiceId) ?? null,
        [invoices, payingInvoiceId],
    );

    const voidingInvoice = useMemo(
        () => invoices.find((inv) => inv.id === voidingInvoiceId) ?? null,
        [invoices, voidingInvoiceId],
    );

    const inspectingInvoice = useMemo(
        () => invoices.find((inv) => inv.id === inspectingInvoiceId) ?? null,
        [invoices, inspectingInvoiceId],
    );

    const buildFilterQuery = (page?: number) => ({
        search: search.trim() || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        invoice_type:
            invoiceTypeFilter !== 'all' ? invoiceTypeFilter : undefined,
        company: companyFilter !== 'all' ? companyFilter : undefined,
        currency: currencyFilter !== 'all' ? currencyFilter : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
    });

    const applyFilters: FormEventHandler = (e) => {
        e.preventDefault();
        router.get(
            PlatformBillingController.index.url({
                query: buildFilterQuery(),
            }),
            {},
            { preserveState: true, preserveScroll: true },
        );
    };

    const goToPage = (targetPage: number) => {
        router.get(
            PlatformBillingController.index.url({
                query: buildFilterQuery(targetPage),
            }),
            {},
            { preserveState: true, preserveScroll: true },
        );
    };

    const clearFilters = () => {
        setSearch('');
        setStatusFilter('all');
        setInvoiceTypeFilter('all');
        setCompanyFilter('all');
        setCurrencyFilter('all');
        setDateFrom('');
        setDateTo('');
        router.get(
            PlatformBillingController.index.url(),
            {},
            { preserveState: true, preserveScroll: true },
        );
    };

    const hasActiveFilters =
        Boolean(filters.search) ||
        filters.status !== 'all' ||
        filters.invoice_type !== 'all' ||
        filters.company !== 'all' ||
        filters.currency !== 'all' ||
        Boolean(filters.date_from) ||
        Boolean(filters.date_to);

    const handleRunCycle = () => {
        setRunningCycle(true);
        router.post(
            PlatformBillingController.runCycle.url(),
            {},
            {
                preserveScroll: true,
                onFinish: () => setRunningCycle(false),
            },
        );
    };

    const exportCsvUrl = PlatformBillingController.exportInvoices.url({
        query: buildFilterQuery(),
    });

    const openCreatePlanModal = () => {
        setEditingPlan(null);
        setPlanModalOpen(true);
    };

    const openEditPlanModal = (plan: PlanItem) => {
        setEditingPlan(plan);
        setPlanModalOpen(true);
    };

    const showMultiCurrency = summary.totals_by_currency.length > 1;

    return (
        <>
            <Head title="Finanzas, Planes y Cobranza — Core Administrativo" />

            <div className="mx-auto flex max-w-7xl flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">
                            Finanzas, Planes Tarifarios y Cobranza B2B
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Control económico del Core Administrativo: ingresos
                            recurrentes por contratos, catálogo de planes
                            comerciales y cuentas por cobrar por licencias.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" asChild>
                            <a href={exportCsvUrl}>
                                <Download className="mr-2 h-4 w-4" />
                                Exportar CSV
                            </a>
                        </Button>
                        {can.manage_billing && (
                            <>
                                <Button
                                    variant="secondary"
                                    disabled={runningCycle}
                                    onClick={handleRunCycle}
                                >
                                    <Play className="mr-2 h-4 w-4" />
                                    {runningCycle
                                        ? 'Ejecutando Corte...'
                                        : 'Ejecutar Corte B2B'}
                                </Button>
                                <Button
                                    variant="outline"
                                    onClick={openCreatePlanModal}
                                >
                                    <Layers className="mr-2 h-4 w-4" />
                                    Nuevo Plan Tarifario
                                </Button>
                                <Button
                                    onClick={() => setIssueInvoiceOpen(true)}
                                >
                                    <Plus className="mr-2 h-4 w-4" />
                                    Emitir Cargo Extraordinario
                                </Button>
                            </>
                        )}
                    </div>
                </div>

                {/* Economic KPI Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card className="border-primary/20 bg-primary/5">
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center gap-1.5 font-medium text-primary">
                                <TrendingUp className="h-4 w-4" />
                                Ingreso Mensual Recurrente
                            </CardDescription>
                            <CardTitle className="text-2xl">
                                {formatMoney(
                                    summary.mrr,
                                    summary.currency_code,
                                )}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            Proyección Anual:{' '}
                            <strong className="text-foreground">
                                {formatMoney(
                                    summary.arr,
                                    summary.currency_code,
                                )}
                            </strong>{' '}
                            • Promedio/Emp:{' '}
                            {formatMoney(summary.arpu, summary.currency_code)}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center justify-between gap-1.5">
                                <span className="flex items-center gap-1.5">
                                    <Banknote className="h-4 w-4 text-emerald-600" />
                                    Recaudación Confirmada
                                </span>
                                <Badge
                                    variant="secondary"
                                    className="text-[10px]"
                                >
                                    {summary.collection_rate}% cobrado
                                </Badge>
                            </CardDescription>
                            <CardTitle className="text-2xl text-emerald-600">
                                {formatMoney(
                                    summary.collected_total,
                                    summary.currency_code,
                                )}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            {summary.paid_invoices_count} documento(s) pagados •
                            Últ. 30d:{' '}
                            {formatMoney(
                                summary.collected_last_30_days,
                                summary.currency_code,
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center gap-1.5">
                                <Clock className="h-4 w-4 text-amber-600" />
                                Cuentas por Cobrar (En Plazo)
                            </CardDescription>
                            <CardTitle className="text-2xl text-amber-600">
                                {formatMoney(
                                    summary.pending_receivables,
                                    summary.currency_code,
                                )}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            {summary.pending_invoices_count} factura(s)
                            pendientes dentro de fecha
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription className="flex items-center gap-1.5">
                                <AlertTriangle className="h-4 w-4 text-destructive" />
                                Cartera Vencida (Morosidad)
                            </CardDescription>
                            <CardTitle className="text-2xl text-destructive">
                                {formatMoney(
                                    summary.overdue_receivables,
                                    summary.currency_code,
                                )}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-1 text-xs text-muted-foreground">
                            <div>
                                {summary.overdue_invoices_count} factura(s) con
                                vencimiento superado
                            </div>
                            {summary.overdue_invoices_count > 0 && (
                                <div className="flex flex-wrap gap-1.5 text-[11px]">
                                    <span>
                                        1–15d: {summary.aging.days_1_15.count}
                                    </span>
                                    <span>•</span>
                                    <span>
                                        16–30d: {summary.aging.days_16_30.count}
                                    </span>
                                    <span>•</span>
                                    <span className="font-semibold text-destructive">
                                        +30d: {summary.aging.days_over_30.count}
                                    </span>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                {/* Multi-Currency Breakdown if both PEN and USD exist */}
                {showMultiCurrency && (
                    <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/30 px-4 py-2.5 text-xs">
                        <span className="font-semibold text-muted-foreground">
                            Desglose por Moneda:
                        </span>
                        {summary.totals_by_currency.map((item) => (
                            <Badge
                                key={item.currency_code}
                                variant="outline"
                                className="gap-2 bg-background font-normal"
                            >
                                <strong>{item.currency_code}:</strong>
                                <span className="text-emerald-700 dark:text-emerald-400">
                                    Cobrado{' '}
                                    {formatMoney(
                                        item.collected_total,
                                        item.currency_code,
                                    )}
                                </span>
                                <span>·</span>
                                <span>
                                    Por cobrar{' '}
                                    {formatMoney(
                                        item.pending_receivables +
                                            item.overdue_receivables,
                                        item.currency_code,
                                    )}
                                </span>
                            </Badge>
                        ))}
                    </div>
                )}

                {/* Revenue Breakdown by Plan */}
                {summary.revenue_by_plan.length > 0 && (
                    <Card>
                        <CardHeader className="pb-3">
                            <CardTitle className="text-sm font-semibold">
                                Distribución de Ingresos Mensuales por Plan
                                Comercial Activo
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="grid gap-3 md:grid-cols-3">
                                {summary.revenue_by_plan.map((item) => {
                                    const pct =
                                        summary.mrr > 0
                                            ? Math.round(
                                                  (item.mrr / summary.mrr) *
                                                      100,
                                              )
                                            : 0;

                                    return (
                                        <div
                                            key={item.plan_name}
                                            className="space-y-1.5 rounded-lg border bg-muted/20 p-3 text-xs"
                                        >
                                            <div className="flex items-center justify-between font-medium">
                                                <span>{item.plan_name}</span>
                                                <span className="font-bold text-primary">
                                                    {formatMoney(item.mrr)} /
                                                    mes
                                                </span>
                                            </div>
                                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                                <div
                                                    className="h-full rounded-full bg-primary"
                                                    style={{
                                                        width: `${Math.max(5, pct)}%`,
                                                    }}
                                                />
                                            </div>
                                            <div className="flex justify-between text-[11px] text-muted-foreground">
                                                <span>
                                                    {item.companies_count}{' '}
                                                    empresa(s) activa(s)
                                                </span>
                                                <span>{pct}% del total</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Tabs */}
                <div className="flex flex-wrap items-center gap-2 border-b pb-3">
                    <Button
                        variant={
                            activeTab === 'invoices' ? 'default' : 'outline'
                        }
                        size="sm"
                        onClick={() => setActiveTab('invoices')}
                    >
                        <Receipt className="mr-2 h-4 w-4" />
                        Facturación y Cobranza B2B ({pagination.total})
                    </Button>
                    <Button
                        variant={activeTab === 'plans' ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setActiveTab('plans')}
                    >
                        <Layers className="mr-2 h-4 w-4" />
                        Catálogo de Planes Tarifarios ({plans.length})
                    </Button>
                </div>

                {/* TAB 1: INVOICES & COLLECTIONS */}
                {activeTab === 'invoices' && (
                    <div className="space-y-4">
                        <Card>
                            <CardContent className="pt-6">
                                <form
                                    onSubmit={applyFilters}
                                    className="grid gap-3 md:grid-cols-12"
                                >
                                    <div className="relative md:col-span-3">
                                        <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                        <Input
                                            value={search}
                                            onChange={(e) =>
                                                setSearch(e.target.value)
                                            }
                                            placeholder="Buscar N°, empresa, RUC o ref..."
                                            className="pl-9"
                                        />
                                    </div>

                                    <div className="md:col-span-2">
                                        <select
                                            aria-label="Filtrar por tipo de comprobante"
                                            value={invoiceTypeFilter}
                                            onChange={(e) =>
                                                setInvoiceTypeFilter(
                                                    e.target.value,
                                                )
                                            }
                                            className={SELECT_CLASS}
                                        >
                                            <option value="all">
                                                Tipo: Todos
                                            </option>
                                            <option value="subscription">
                                                Suscripción Automática
                                            </option>
                                            <option value="extraordinary">
                                                Cargo Extraordinario
                                            </option>
                                        </select>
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
                                            aria-label="Filtrar por estado de cobranza"
                                            value={statusFilter}
                                            onChange={(e) =>
                                                setStatusFilter(e.target.value)
                                            }
                                            className={SELECT_CLASS}
                                        >
                                            <option value="all">
                                                Estado: Todos
                                            </option>
                                            <option value="paid">
                                                Pagados
                                            </option>
                                            <option value="pending">
                                                Pendientes (En plazo)
                                            </option>
                                            <option value="overdue">
                                                Vencidos (Morosos)
                                            </option>
                                            <option value="voided">
                                                Anulados
                                            </option>
                                        </select>
                                    </div>

                                    <div className="md:col-span-1">
                                        <select
                                            aria-label="Filtrar por moneda"
                                            value={currencyFilter}
                                            onChange={(e) =>
                                                setCurrencyFilter(
                                                    e.target.value,
                                                )
                                            }
                                            className={SELECT_CLASS}
                                        >
                                            <option value="all">Moneda</option>
                                            <option value="PEN">PEN</option>
                                            <option value="USD">USD</option>
                                        </select>
                                    </div>

                                    <div className="grid grid-cols-2 gap-1.5 md:col-span-2">
                                        <Input
                                            type="date"
                                            aria-label="Desde fecha de emisión"
                                            title="Desde fecha de emisión"
                                            value={dateFrom}
                                            onChange={(e) =>
                                                setDateFrom(e.target.value)
                                            }
                                            className="px-2 text-xs"
                                        />
                                        <Input
                                            type="date"
                                            aria-label="Hasta fecha de emisión"
                                            title="Hasta fecha de emisión"
                                            value={dateTo}
                                            onChange={(e) =>
                                                setDateTo(e.target.value)
                                            }
                                            className="px-2 text-xs"
                                        />
                                    </div>

                                    <div className="flex items-center gap-1.5 md:col-span-12 lg:col-span-12 xl:col-span-12">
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

                        {invoices.length === 0 ? (
                            <Card>
                                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                                    <FileSpreadsheet className="mb-3 h-10 w-10 text-muted-foreground" />
                                    <p className="font-semibold">
                                        No se encontraron facturas ni órdenes de
                                        cobro
                                    </p>
                                </CardContent>
                            </Card>
                        ) : (
                            <>
                                <div className="grid gap-3">
                                    {invoices.map((inv) => (
                                        <InvoiceCard
                                            key={inv.id}
                                            invoice={inv}
                                            can={can}
                                            onInspect={(item) =>
                                                setInspectingInvoiceId(item.id)
                                            }
                                            onPay={(item) =>
                                                setPayingInvoiceId(item.id)
                                            }
                                            onVoid={(item) =>
                                                setVoidingInvoiceId(item.id)
                                            }
                                        />
                                    ))}
                                </div>

                                {pagination.last_page > 1 && (
                                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3 text-xs text-muted-foreground">
                                        <span>
                                            Mostrando{' '}
                                            <strong className="text-foreground">
                                                {pagination.from ?? 0}–
                                                {pagination.to ?? 0}
                                            </strong>{' '}
                                            de{' '}
                                            <strong className="text-foreground">
                                                {pagination.total}
                                            </strong>{' '}
                                            comprobantes
                                        </span>
                                        <div className="flex items-center gap-2">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={
                                                    pagination.current_page <= 1
                                                }
                                                onClick={() =>
                                                    goToPage(
                                                        pagination.current_page -
                                                            1,
                                                    )
                                                }
                                            >
                                                <ChevronLeft className="mr-1 h-3.5 w-3.5" />
                                                Anterior
                                            </Button>
                                            <span>
                                                Página{' '}
                                                <strong>
                                                    {pagination.current_page}
                                                </strong>{' '}
                                                de {pagination.last_page}
                                            </span>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={
                                                    pagination.current_page >=
                                                    pagination.last_page
                                                }
                                                onClick={() =>
                                                    goToPage(
                                                        pagination.current_page +
                                                            1,
                                                    )
                                                }
                                            >
                                                Siguiente
                                                <ChevronRight className="ml-1 h-3.5 w-3.5" />
                                            </Button>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                )}

                {/* TAB 2: SUBSCRIPTION PLANS CATALOG */}
                {activeTab === 'plans' && (
                    <PlansCatalogTab
                        plans={plans}
                        can={can}
                        onEditPlan={openEditPlanModal}
                    />
                )}
            </div>

            {/* MODALS */}
            {issueInvoiceOpen && (
                <InvoiceIssueDialog
                    companies={companies}
                    onClose={() => setIssueInvoiceOpen(false)}
                />
            )}

            {payingInvoice && (
                <InvoicePayDialog
                    key={payingInvoice.id}
                    invoice={payingInvoice}
                    onClose={() => setPayingInvoiceId(null)}
                />
            )}

            {voidingInvoice && (
                <InvoiceVoidDialog
                    key={voidingInvoice.id}
                    invoice={voidingInvoice}
                    onClose={() => setVoidingInvoiceId(null)}
                />
            )}

            <InvoiceDetailDialog
                invoice={inspectingInvoice}
                onClose={() => setInspectingInvoiceId(null)}
            />

            {planModalOpen && (
                <PlanFormDialog
                    key={editingPlan ? `plan-${editingPlan.id}` : 'new-plan'}
                    editingPlan={editingPlan}
                    modulesCatalog={modulesCatalog}
                    coreModuleIds={coreModuleIds}
                    onClose={() => setPlanModalOpen(false)}
                />
            )}
        </>
    );
}
