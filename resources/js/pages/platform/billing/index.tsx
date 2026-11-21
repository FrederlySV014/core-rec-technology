import { Head, Link, router, setLayoutProps, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    Banknote,
    Building2,
    CheckCircle2,
    Clock,
    CreditCard,
    Edit2,
    FileSpreadsheet,
    Layers,
    Lock,
    Plus,
    Receipt,
    Search,
    TrendingUp,
    XCircle,
} from 'lucide-react';
import { type FormEventHandler, useMemo, useState } from 'react';
import PlatformBillingController from '@/actions/App/Http/Controllers/Platform/PlatformBillingController';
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

interface FinancialSummary {
    currency_code: string;
    mrr: number;
    arr: number;
    arpu: number;
    active_paying_companies: number;
    collected_total: number;
    collected_last_30_days: number;
    pending_receivables: number;
    overdue_receivables: number;
    paid_invoices_count: number;
    pending_invoices_count: number;
    overdue_invoices_count: number;
    revenue_by_plan: {
        plan_name: string;
        companies_count: number;
        mrr: number;
    }[];
}

interface InvoiceItem {
    id: number;
    company_id: number;
    license_id: number | null;
    invoice_number: string;
    concept: string;
    currency_code: string;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    status: 'pending' | 'paid' | 'overdue' | 'voided';
    issued_at: string;
    due_at: string;
    paid_at: string | null;
    payment_method: string | null;
    payment_reference: string | null;
    notes: string | null;
    company: {
        id: number;
        legal_name: string;
        trade_name: string | null;
        slug: string;
        tax_id_type: string;
        tax_id: string;
    } | null;
    license: {
        id: number;
        license_key: string;
        plan_name: string;
    } | null;
}

interface PlanItem {
    id: number;
    name: string;
    code: string;
    description: string | null;
    billing_cycle: 'monthly' | 'annual';
    currency_code: string;
    price: number;
    mrr_equivalent: number;
    default_max_users: number;
    default_max_branches: number;
    default_grace_days: number;
    is_active: boolean;
    licenses_count: number;
    modules: {
        id: number;
        name: string;
        slug: string;
        is_core: boolean;
    }[];
    module_ids: number[];
}

interface CompanyOption {
    id: number;
    legal_name: string;
    trade_name: string | null;
    slug: string;
    tax_id_type: string;
    tax_id: string;
    licenses: {
        id: number;
        license_key: string;
        plan_name: string;
        net_price: number;
        currency_code: string;
    }[];
}

interface ModuleCatalogItem {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    is_core: boolean;
    status: string;
    dependencies: {
        id: number;
        name: string;
        slug: string;
    }[];
    dependents: {
        id: number;
        name: string;
        slug: string;
    }[];
}

interface Props {
    summary: FinancialSummary;
    invoices: InvoiceItem[];
    plans: PlanItem[];
    companies: CompanyOption[];
    modulesCatalog: ModuleCatalogItem[];
    filters: {
        search: string;
        status: string;
        company: string;
    };
    can: {
        manage_billing: boolean;
        view_licenses: boolean;
        view_companies: boolean;
    };
}

function formatMoney(amount: number, currency = 'PEN'): string {
    const symbol = currency === 'USD' ? 'US$' : 'S/';

    return `${symbol} ${amount.toLocaleString('es-PE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function formatPaymentMethod(method: string | null): string {
    switch (method) {
        case 'transfer':
            return 'Transferencia Bancaria';
        case 'card':
            return 'Tarjeta Corporativa';
        case 'yape_plin':
            return 'Yape / Plin Empresarial';
        case 'cash':
            return 'Efectivo / Depósito';
        default:
            return method || '—';
    }
}

export default function PlatformBillingIndex({
    summary,
    invoices,
    plans,
    companies,
    modulesCatalog,
    filters,
    can,
}: Props) {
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
    const [companyFilter, setCompanyFilter] = useState(
        filters.company || 'all',
    );

    const [issueInvoiceOpen, setIssueInvoiceOpen] = useState(false);
    const [payingInvoice, setPayingInvoice] = useState<InvoiceItem | null>(
        null,
    );
    const [planModalOpen, setPlanModalOpen] = useState(false);
    const [editingPlan, setEditingPlan] = useState<PlanItem | null>(null);

    const coreModuleIds = useMemo(
        () =>
            modulesCatalog
                .filter((m) => m.is_core && m.status === 'active')
                .map((m) => m.id),
        [modulesCatalog],
    );

    const moduleById = useMemo(() => {
        const map = new Map<number, ModuleCatalogItem>();
        modulesCatalog.forEach((m) => map.set(m.id, m));

        return map;
    }, [modulesCatalog]);

    const toggleModuleWithCascade = (
        currentIds: number[],
        targetId: number,
        checked: boolean,
    ): number[] => {
        const set = new Set<number>([...coreModuleIds, ...currentIds]);

        if (checked) {
            const addWithDeps = (id: number) => {
                set.add(id);
                const mod = moduleById.get(id);
                if (mod) {
                    mod.dependencies.forEach((dep) => {
                        if (!set.has(dep.id)) {
                            addWithDeps(dep.id);
                        }
                    });
                }
            };
            addWithDeps(targetId);
        } else {
            const targetMod = moduleById.get(targetId);
            if (targetMod?.is_core) {
                return Array.from(set);
            }

            const removeWithDependents = (id: number) => {
                set.delete(id);
                const mod = moduleById.get(id);
                if (mod) {
                    mod.dependents.forEach((dep) => {
                        if (set.has(dep.id)) {
                            removeWithDependents(dep.id);
                        }
                    });
                }
            };
            removeWithDependents(targetId);
        }

        return Array.from(set);
    };

    const todayStr = new Date().toISOString().slice(0, 10);
    const nextWeekDate = new Date();
    nextWeekDate.setDate(nextWeekDate.getDate() + 7);
    const nextWeekStr = nextWeekDate.toISOString().slice(0, 10);

    // Issue Invoice Form
    const invoiceForm = useForm<{
        company_id: number | '';
        license_id: number | '';
        invoice_number: string;
        concept: string;
        currency_code: string;
        total_amount: number;
        include_igv: boolean;
        issued_at: string;
        due_at: string;
        mark_as_paid: boolean;
        payment_method: string;
        payment_reference: string;
        notes: string;
    }>({
        company_id: companies[0]?.id ?? '',
        license_id: companies[0]?.licenses[0]?.id ?? '',
        invoice_number: '',
        concept: 'Suscripción Licencia — Sistema de Gestión Comercial',
        currency_code: 'PEN',
        total_amount: companies[0]?.licenses[0]?.net_price || 349,
        include_igv: true,
        issued_at: todayStr,
        due_at: nextWeekStr,
        mark_as_paid: false,
        payment_method: 'transfer',
        payment_reference: '',
        notes: '',
    });

    // Record Payment Form
    const payForm = useForm<{
        payment_method: string;
        payment_reference: string;
        paid_at: string;
        notes: string;
    }>({
        payment_method: 'transfer',
        payment_reference: '',
        paid_at: todayStr,
        notes: '',
    });

    // Subscription Plan Form
    const planForm = useForm<{
        name: string;
        code: string;
        description: string;
        billing_cycle: 'monthly' | 'annual';
        currency_code: string;
        price: number;
        default_max_users: number;
        default_max_branches: number;
        default_grace_days: number;
        is_active: boolean;
        module_ids: number[];
    }>({
        name: '',
        code: '',
        description: '',
        billing_cycle: 'monthly',
        currency_code: 'PEN',
        price: 199,
        default_max_users: 10,
        default_max_branches: 2,
        default_grace_days: 5,
        is_active: true,
        module_ids: coreModuleIds,
    });

    const applyFilters: FormEventHandler = (e) => {
        e.preventDefault();
        router.get(
            PlatformBillingController.index.url({
                query: {
                    search: search || undefined,
                    status: statusFilter !== 'all' ? statusFilter : undefined,
                    company:
                        companyFilter !== 'all' ? companyFilter : undefined,
                },
            }),
            {},
            { preserveState: true, preserveScroll: true },
        );
    };

    const clearFilters = () => {
        setSearch('');
        setStatusFilter('all');
        setCompanyFilter('all');
        router.get(
            PlatformBillingController.index.url(),
            {},
            { preserveState: true, preserveScroll: true },
        );
    };

    const handleCompanyChangeInInvoiceModal = (companyId: number) => {
        const selectedComp = companies.find((c) => c.id === companyId);
        const firstLicense = selectedComp?.licenses[0];

        invoiceForm.setData({
            ...invoiceForm.data,
            company_id: companyId,
            license_id: firstLicense ? firstLicense.id : '',
            concept: firstLicense
                ? `Suscripción ${firstLicense.plan_name} (${firstLicense.license_key})`
                : 'Suscripción Licencia — Sistema de Gestión Comercial',
            total_amount:
                firstLicense && firstLicense.net_price > 0
                    ? firstLicense.net_price
                    : 349,
            currency_code: firstLicense?.currency_code || 'PEN',
        });
    };

    const openIssueInvoiceModal = () => {
        invoiceForm.clearErrors();
        const firstCompany = companies[0];
        const firstLic = firstCompany?.licenses[0];

        invoiceForm.setData({
            company_id: firstCompany?.id ?? '',
            license_id: firstLic?.id ?? '',
            invoice_number: '',
            concept: firstLic
                ? `Suscripción ${firstLic.plan_name} (${firstLic.license_key})`
                : 'Suscripción Licencia — Sistema de Gestión Comercial',
            currency_code: firstLic?.currency_code || 'PEN',
            total_amount:
                firstLic && firstLic.net_price > 0 ? firstLic.net_price : 349,
            include_igv: true,
            issued_at: todayStr,
            due_at: nextWeekStr,
            mark_as_paid: false,
            payment_method: 'transfer',
            payment_reference: '',
            notes: '',
        });
        setIssueInvoiceOpen(true);
    };

    const openPayModal = (invoice: InvoiceItem) => {
        setPayingInvoice(invoice);
        payForm.clearErrors();
        payForm.setData({
            payment_method: 'transfer',
            payment_reference: '',
            paid_at: todayStr,
            notes: invoice.notes || '',
        });
    };

    const openCreatePlanModal = () => {
        setEditingPlan(null);
        planForm.clearErrors();
        planForm.setData({
            name: '',
            code: '',
            description: '',
            billing_cycle: 'monthly',
            currency_code: 'PEN',
            price: 249,
            default_max_users: 10,
            default_max_branches: 2,
            default_grace_days: 5,
            is_active: true,
            module_ids: coreModuleIds,
        });
        setPlanModalOpen(true);
    };

    const openEditPlanModal = (plan: PlanItem) => {
        setEditingPlan(plan);
        planForm.clearErrors();
        planForm.setData({
            name: plan.name,
            code: plan.code,
            description: plan.description || '',
            billing_cycle: plan.billing_cycle,
            currency_code: plan.currency_code,
            price: plan.price,
            default_max_users: plan.default_max_users,
            default_max_branches: plan.default_max_branches,
            default_grace_days: plan.default_grace_days,
            is_active: plan.is_active,
            module_ids: Array.from(
                new Set([...coreModuleIds, ...plan.module_ids]),
            ),
        });
        setPlanModalOpen(true);
    };

    const submitInvoice: FormEventHandler = (e) => {
        e.preventDefault();
        invoiceForm.post(PlatformBillingController.storeInvoice.url(), {
            preserveScroll: true,
            onSuccess: () => setIssueInvoiceOpen(false),
        });
    };

    const submitPayment: FormEventHandler = (e) => {
        e.preventDefault();
        if (!payingInvoice) {
            return;
        }
        payForm.post(
            PlatformBillingController.recordPayment.url(payingInvoice.id),
            {
                preserveScroll: true,
                onSuccess: () => setPayingInvoice(null),
            },
        );
    };

    const handleVoidInvoice = (invoice: InvoiceItem) => {
        router.post(
            PlatformBillingController.voidInvoice.url(invoice.id),
            {
                reason: 'Anulado administrativamente desde el Core Administrativo',
            },
            { preserveScroll: true },
        );
    };

    const submitPlan: FormEventHandler = (e) => {
        e.preventDefault();
        if (editingPlan) {
            planForm.put(
                PlatformBillingController.updatePlan.url(editingPlan.id),
                {
                    preserveScroll: true,
                    onSuccess: () => setPlanModalOpen(false),
                },
            );
        } else {
            planForm.post(PlatformBillingController.storePlan.url(), {
                preserveScroll: true,
                onSuccess: () => setPlanModalOpen(false),
            });
        }
    };

    const renderInvoiceStatusBadge = (status: string) => {
        switch (status) {
            case 'paid':
                return (
                    <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        Pagado
                    </Badge>
                );
            case 'overdue':
                return (
                    <Badge variant="destructive">
                        <AlertTriangle className="mr-1 h-3 w-3" />
                        Vencido (Morosidad)
                    </Badge>
                );
            case 'voided':
                return (
                    <Badge variant="secondary">
                        <XCircle className="mr-1 h-3 w-3" />
                        Anulado
                    </Badge>
                );
            default:
                return (
                    <Badge
                        variant="secondary"
                        className="border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    >
                        <Clock className="mr-1 h-3 w-3" />
                        Pendiente de Pago
                    </Badge>
                );
        }
    };

    const selectedCompanyForInvoice = companies.find(
        (c) => c.id === Number(invoiceForm.data.company_id),
    );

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

                    {can.manage_billing && (
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                variant="outline"
                                onClick={openCreatePlanModal}
                            >
                                <Layers className="mr-2 h-4 w-4" />
                                Nuevo Plan Tarifario
                            </Button>
                            <Button onClick={openIssueInvoiceModal}>
                                <Plus className="mr-2 h-4 w-4" />
                                Emitir Factura / Cobro
                            </Button>
                        </div>
                    )}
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
                            <CardDescription className="flex items-center gap-1.5">
                                <Banknote className="h-4 w-4 text-emerald-600" />
                                Recaudación Confirmada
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
                        <CardContent className="text-xs text-muted-foreground">
                            {summary.overdue_invoices_count} factura(s) con
                            vencimiento superado
                        </CardContent>
                    </Card>
                </div>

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
                        Facturación y Cobranza B2B ({invoices.length})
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
                                    <div className="relative md:col-span-4">
                                        <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                        <Input
                                            value={search}
                                            onChange={(e) =>
                                                setSearch(e.target.value)
                                            }
                                            placeholder="Buscar por N° comprobante, empresa, RUC o referencia..."
                                            className="pl-9"
                                        />
                                    </div>

                                    <div className="md:col-span-3">
                                        <select
                                            value={companyFilter}
                                            onChange={(e) =>
                                                setCompanyFilter(e.target.value)
                                            }
                                            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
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
                                            value={statusFilter}
                                            onChange={(e) =>
                                                setStatusFilter(e.target.value)
                                            }
                                            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                                        >
                                            <option value="all">
                                                Estado: Todos
                                            </option>
                                            <option value="paid">
                                                Pagados
                                            </option>
                                            <option value="pending">
                                                Pendientes
                                            </option>
                                            <option value="overdue">
                                                Vencidos (Morosos)
                                            </option>
                                            <option value="voided">
                                                Anulados
                                            </option>
                                        </select>
                                    </div>

                                    <div className="flex items-center gap-2 md:col-span-3">
                                        <Button
                                            type="submit"
                                            variant="secondary"
                                            className="flex-1"
                                        >
                                            Filtrar
                                        </Button>
                                        {(filters.search ||
                                            filters.status !== 'all' ||
                                            filters.company !== 'all') && (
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
                            <div className="grid gap-3">
                                {invoices.map((inv) => (
                                    <Card key={inv.id}>
                                        <CardContent className="p-5">
                                            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                                                <div className="space-y-1.5">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <code className="rounded bg-muted px-2 py-0.5 text-sm font-bold">
                                                            {inv.invoice_number}
                                                        </code>
                                                        <span className="font-semibold">
                                                            {inv.concept}
                                                        </span>
                                                        {renderInvoiceStatusBadge(
                                                            inv.status,
                                                        )}
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                                        {inv.company && (
                                                            <span className="flex items-center gap-1 font-medium text-foreground">
                                                                <Building2 className="h-3.5 w-3.5 text-primary" />
                                                                {
                                                                    inv.company
                                                                        .legal_name
                                                                }{' '}
                                                                (
                                                                {
                                                                    inv.company
                                                                        .tax_id_type
                                                                }
                                                                :{' '}
                                                                {
                                                                    inv.company
                                                                        .tax_id
                                                                }
                                                                )
                                                            </span>
                                                        )}
                                                        {inv.license && (
                                                            <Link
                                                                href={`/platform/licenses?search=${encodeURIComponent(inv.license.license_key)}`}
                                                                className="text-primary hover:underline"
                                                            >
                                                                Licencia:{' '}
                                                                {
                                                                    inv.license
                                                                        .license_key
                                                                }
                                                            </Link>
                                                        )}
                                                        <span>
                                                            Emisión:{' '}
                                                            {inv.issued_at}
                                                        </span>
                                                        <span>
                                                            Vencimiento:{' '}
                                                            <strong>
                                                                {inv.due_at}
                                                            </strong>
                                                        </span>
                                                    </div>

                                                    {inv.status === 'paid' && (
                                                        <div className="flex flex-wrap items-center gap-3 text-xs text-emerald-700 dark:text-emerald-400">
                                                            <span>
                                                                Medio:{' '}
                                                                <strong>
                                                                    {formatPaymentMethod(
                                                                        inv.payment_method,
                                                                    )}
                                                                </strong>
                                                            </span>
                                                            {inv.payment_reference && (
                                                                <span>
                                                                    Ref:{' '}
                                                                    <code>
                                                                        {
                                                                            inv.payment_reference
                                                                        }
                                                                    </code>
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="flex flex-wrap items-center justify-between gap-4 lg:justify-end">
                                                    <div className="text-right">
                                                        <div className="text-lg font-bold">
                                                            {formatMoney(
                                                                inv.total_amount,
                                                                inv.currency_code,
                                                            )}
                                                        </div>
                                                        <div className="text-[11px] text-muted-foreground">
                                                            Subt:{' '}
                                                            {formatMoney(
                                                                inv.subtotal,
                                                                inv.currency_code,
                                                            )}{' '}
                                                            + IGV:{' '}
                                                            {formatMoney(
                                                                inv.tax_amount,
                                                                inv.currency_code,
                                                            )}
                                                        </div>
                                                    </div>

                                                    {can.manage_billing &&
                                                        (inv.status ===
                                                            'pending' ||
                                                            inv.status ===
                                                                'overdue') && (
                                                            <div className="flex items-center gap-2">
                                                                <Button
                                                                    size="sm"
                                                                    onClick={() =>
                                                                        openPayModal(
                                                                            inv,
                                                                        )
                                                                    }
                                                                >
                                                                    <CreditCard className="mr-1.5 h-3.5 w-3.5" />
                                                                    Registrar
                                                                    Pago
                                                                </Button>
                                                                <Button
                                                                    size="sm"
                                                                    variant="ghost"
                                                                    className="text-destructive hover:text-destructive"
                                                                    onClick={() =>
                                                                        handleVoidInvoice(
                                                                            inv,
                                                                        )
                                                                    }
                                                                >
                                                                    Anular
                                                                </Button>
                                                            </div>
                                                        )}
                                                </div>
                                            </div>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 2: SUBSCRIPTION PLANS CATALOG */}
                {activeTab === 'plans' && (
                    <div className="grid gap-4 md:grid-cols-3">
                        {plans.map((plan) => (
                            <Card
                                key={plan.id}
                                className="flex flex-col justify-between"
                            >
                                <CardHeader className="pb-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <CardTitle className="text-base">
                                                {plan.name}
                                            </CardTitle>
                                            <code className="text-xs text-muted-foreground">
                                                {plan.code}
                                            </code>
                                        </div>
                                        <Badge
                                            variant={
                                                plan.is_active
                                                    ? 'default'
                                                    : 'secondary'
                                            }
                                        >
                                            {plan.is_active
                                                ? 'Activo'
                                                : 'Inactivo'}
                                        </Badge>
                                    </div>
                                    <CardDescription className="pt-1">
                                        {plan.description}
                                    </CardDescription>
                                </CardHeader>

                                <CardContent className="space-y-4 text-xs">
                                    <div className="rounded-lg border bg-primary/5 p-3">
                                        <div className="text-2xl font-bold text-primary">
                                            {formatMoney(
                                                plan.price,
                                                plan.currency_code,
                                            )}
                                            <span className="text-xs font-normal text-muted-foreground">
                                                {' '}
                                                /{' '}
                                                {plan.billing_cycle === 'annual'
                                                    ? 'año'
                                                    : 'mes'}
                                            </span>
                                        </div>
                                        {plan.billing_cycle === 'annual' && (
                                            <div className="mt-0.5 text-[11px] text-muted-foreground">
                                                Equivalente mensual:{' '}
                                                {formatMoney(
                                                    plan.mrr_equivalent,
                                                    plan.currency_code,
                                                )}{' '}
                                                / mes
                                            </div>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-3 gap-2 rounded-md border p-2.5 text-center">
                                        <div>
                                            <div className="text-sm font-bold">
                                                {plan.default_max_users}
                                            </div>
                                            <div className="text-[10px] text-muted-foreground">
                                                Usuarios
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-sm font-bold">
                                                {plan.default_max_branches}
                                            </div>
                                            <div className="text-[10px] text-muted-foreground">
                                                Sedes
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-sm font-bold">
                                                {plan.default_grace_days}d
                                            </div>
                                            <div className="text-[10px] text-muted-foreground">
                                                Gracia
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <div className="font-medium text-muted-foreground">
                                            Módulos Incluidos (
                                            {plan.modules.length})
                                        </div>
                                        <div className="flex flex-wrap gap-1">
                                            {plan.modules.map((m) => (
                                                <Badge
                                                    key={m.id}
                                                    variant="secondary"
                                                    className="text-[11px]"
                                                >
                                                    {m.name}
                                                </Badge>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between border-t pt-3">
                                        <span className="text-muted-foreground">
                                            <strong>
                                                {plan.licenses_count}
                                            </strong>{' '}
                                            licencia(s) vinculadas
                                        </span>
                                        {can.manage_billing && (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    openEditPlanModal(plan)
                                                }
                                            >
                                                <Edit2 className="mr-1.5 h-3.5 w-3.5" />
                                                Editar Plan
                                            </Button>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}
            </div>

            {/* ISSUE INVOICE DIALOG */}
            <Dialog open={issueInvoiceOpen} onOpenChange={setIssueInvoiceOpen}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>
                            Emitir Factura / Orden de Cobro B2B
                        </DialogTitle>
                        <DialogDescription>
                            Registra un documento de cobro por suscripción o
                            renovación de licencia para una empresa cliente.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={submitInvoice} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2 sm:col-span-2">
                                <Label htmlFor="inv-company">
                                    Empresa Cliente *
                                </Label>
                                <select
                                    id="inv-company"
                                    value={invoiceForm.data.company_id}
                                    onChange={(e) =>
                                        handleCompanyChangeInInvoiceModal(
                                            Number(e.target.value),
                                        )
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                                    required
                                >
                                    {companies.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.legal_name} ({c.tax_id_type}:{' '}
                                            {c.tax_id})
                                        </option>
                                    ))}
                                </select>
                                <InputError
                                    message={invoiceForm.errors.company_id}
                                />
                            </div>

                            {selectedCompanyForInvoice &&
                                selectedCompanyForInvoice.licenses.length >
                                    0 && (
                                    <div className="space-y-2 sm:col-span-2">
                                        <Label htmlFor="inv-license">
                                            Licencia Vinculada
                                        </Label>
                                        <select
                                            id="inv-license"
                                            value={invoiceForm.data.license_id}
                                            onChange={(e) =>
                                                invoiceForm.setData(
                                                    'license_id',
                                                    e.target.value
                                                        ? Number(e.target.value)
                                                        : '',
                                                )
                                            }
                                            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                                        >
                                            <option value="">
                                                Sin licencia específica
                                            </option>
                                            {selectedCompanyForInvoice.licenses.map(
                                                (l) => (
                                                    <option
                                                        key={l.id}
                                                        value={l.id}
                                                    >
                                                        {l.license_key} —{' '}
                                                        {l.plan_name} (
                                                        {formatMoney(
                                                            l.net_price,
                                                            l.currency_code,
                                                        )}
                                                        )
                                                    </option>
                                                ),
                                            )}
                                        </select>
                                    </div>
                                )}

                            <div className="space-y-2 sm:col-span-2">
                                <Label htmlFor="inv-concept">
                                    Concepto de Facturación *
                                </Label>
                                <Input
                                    id="inv-concept"
                                    value={invoiceForm.data.concept}
                                    onChange={(e) =>
                                        invoiceForm.setData(
                                            'concept',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={invoiceForm.errors.concept}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="inv-total">
                                    Importe Total *
                                </Label>
                                <Input
                                    id="inv-total"
                                    type="number"
                                    step="0.01"
                                    min={0}
                                    value={invoiceForm.data.total_amount}
                                    onChange={(e) =>
                                        invoiceForm.setData(
                                            'total_amount',
                                            Number(e.target.value),
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={invoiceForm.errors.total_amount}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="inv-currency">Moneda *</Label>
                                <select
                                    id="inv-currency"
                                    value={invoiceForm.data.currency_code}
                                    onChange={(e) =>
                                        invoiceForm.setData(
                                            'currency_code',
                                            e.target.value,
                                        )
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                                >
                                    <option value="PEN">Soles (PEN)</option>
                                    <option value="USD">Dólares (USD)</option>
                                </select>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="inv-issued">
                                    Fecha Emisión *
                                </Label>
                                <Input
                                    id="inv-issued"
                                    type="date"
                                    value={invoiceForm.data.issued_at}
                                    onChange={(e) =>
                                        invoiceForm.setData(
                                            'issued_at',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="inv-due">
                                    Fecha Vencimiento *
                                </Label>
                                <Input
                                    id="inv-due"
                                    type="date"
                                    value={invoiceForm.data.due_at}
                                    onChange={(e) =>
                                        invoiceForm.setData(
                                            'due_at',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                            </div>

                            <div className="sm:col-span-2">
                                <label className="flex cursor-pointer items-center gap-2 text-sm">
                                    <Checkbox
                                        checked={invoiceForm.data.mark_as_paid}
                                        onCheckedChange={(c) =>
                                            invoiceForm.setData(
                                                'mark_as_paid',
                                                c === true,
                                            )
                                        }
                                    />
                                    <span>
                                        Marcar como pagada inmediatamente (pago
                                        al contado)
                                    </span>
                                </label>
                            </div>
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIssueInvoiceOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={invoiceForm.processing}
                            >
                                {invoiceForm.processing
                                    ? 'Emitiendo...'
                                    : 'Emitir Comprobante'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* RECORD PAYMENT DIALOG */}
            <Dialog
                open={payingInvoice !== null}
                onOpenChange={(open) => !open && setPayingInvoice(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            Registrar Pago — {payingInvoice?.invoice_number}
                        </DialogTitle>
                        <DialogDescription>
                            Importe a cancelar:{' '}
                            <strong>
                                {payingInvoice
                                    ? formatMoney(
                                          payingInvoice.total_amount,
                                          payingInvoice.currency_code,
                                      )
                                    : ''}
                            </strong>{' '}
                            ({payingInvoice?.company?.legal_name})
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={submitPayment} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="pay-method">Método de Pago *</Label>
                            <select
                                id="pay-method"
                                value={payForm.data.payment_method}
                                onChange={(e) =>
                                    payForm.setData(
                                        'payment_method',
                                        e.target.value,
                                    )
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                            >
                                <option value="transfer">
                                    Transferencia Bancaria (BCP / BBVA /
                                    Interbank)
                                </option>
                                <option value="yape_plin">
                                    Yape / Plin Corporativo
                                </option>
                                <option value="card">
                                    Tarjeta de Crédito / Débito
                                </option>
                                <option value="cash">
                                    Efectivo / Depósito en Ventanilla
                                </option>
                            </select>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="pay-ref">
                                N° de Operación / Referencia Bancaria
                            </Label>
                            <Input
                                id="pay-ref"
                                value={payForm.data.payment_reference}
                                onChange={(e) =>
                                    payForm.setData(
                                        'payment_reference',
                                        e.target.value,
                                    )
                                }
                                placeholder="Ej. OP-BCP-992831"
                            />
                            <InputError
                                message={payForm.errors.payment_reference}
                            />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="pay-date">Fecha de Pago</Label>
                            <Input
                                id="pay-date"
                                type="date"
                                value={payForm.data.paid_at}
                                onChange={(e) =>
                                    payForm.setData('paid_at', e.target.value)
                                }
                            />
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setPayingInvoice(null)}
                            >
                                Cancelar
                            </Button>
                            <Button type="submit" disabled={payForm.processing}>
                                {payForm.processing
                                    ? 'Registrando...'
                                    : 'Confirmar Pago'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* CREATE / EDIT PLAN DIALOG */}
            <Dialog open={planModalOpen} onOpenChange={setPlanModalOpen}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>
                            {editingPlan
                                ? `Editar Plan: ${editingPlan.name}`
                                : 'Crear Nuevo Plan Tarifario'}
                        </DialogTitle>
                        <DialogDescription>
                            Define el precio base, ciclo de cobro, límites
                            operativos y módulos incluidos por defecto.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={submitPlan} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                                <Label htmlFor="plan-name">
                                    Nombre Comercial del Plan *
                                </Label>
                                <Input
                                    id="plan-name"
                                    value={planForm.data.name}
                                    onChange={(e) =>
                                        planForm.setData('name', e.target.value)
                                    }
                                    required
                                />
                                <InputError message={planForm.errors.name} />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="plan-code">
                                    Código Técnico Único *
                                </Label>
                                <Input
                                    id="plan-code"
                                    value={planForm.data.code}
                                    onChange={(e) =>
                                        planForm.setData('code', e.target.value)
                                    }
                                    placeholder="ej. plan_ecommerce_plus"
                                    required
                                />
                                <InputError message={planForm.errors.code} />
                            </div>

                            <div className="space-y-2 sm:col-span-2">
                                <Label htmlFor="plan-desc">Descripción</Label>
                                <Input
                                    id="plan-desc"
                                    value={planForm.data.description}
                                    onChange={(e) =>
                                        planForm.setData(
                                            'description',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="plan-price">
                                    Precio del Plan *
                                </Label>
                                <Input
                                    id="plan-price"
                                    type="number"
                                    step="0.01"
                                    min={0}
                                    value={planForm.data.price}
                                    onChange={(e) =>
                                        planForm.setData(
                                            'price',
                                            Number(e.target.value),
                                        )
                                    }
                                    required
                                />
                                <InputError message={planForm.errors.price} />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-2">
                                    <Label htmlFor="plan-cycle">Ciclo *</Label>
                                    <select
                                        id="plan-cycle"
                                        value={planForm.data.billing_cycle}
                                        onChange={(e) =>
                                            planForm.setData(
                                                'billing_cycle',
                                                e.target.value as
                                                    | 'monthly'
                                                    | 'annual',
                                            )
                                        }
                                        className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                                    >
                                        <option value="monthly">Mensual</option>
                                        <option value="annual">Anual</option>
                                    </select>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="plan-currency">
                                        Moneda *
                                    </Label>
                                    <select
                                        id="plan-currency"
                                        value={planForm.data.currency_code}
                                        onChange={(e) =>
                                            planForm.setData(
                                                'currency_code',
                                                e.target.value,
                                            )
                                        }
                                        className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                                    >
                                        <option value="PEN">PEN (S/)</option>
                                        <option value="USD">USD ($)</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                                <div className="space-y-2">
                                    <Label htmlFor="plan-users">
                                        Máx. Usuarios *
                                    </Label>
                                    <Input
                                        id="plan-users"
                                        type="number"
                                        min={1}
                                        value={planForm.data.default_max_users}
                                        onChange={(e) =>
                                            planForm.setData(
                                                'default_max_users',
                                                Number(e.target.value),
                                            )
                                        }
                                        required
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="plan-branches">
                                        Máx. Sedes *
                                    </Label>
                                    <Input
                                        id="plan-branches"
                                        type="number"
                                        min={1}
                                        value={
                                            planForm.data.default_max_branches
                                        }
                                        onChange={(e) =>
                                            planForm.setData(
                                                'default_max_branches',
                                                Number(e.target.value),
                                            )
                                        }
                                        required
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="plan-grace">
                                        Días de Gracia *
                                    </Label>
                                    <Input
                                        id="plan-grace"
                                        type="number"
                                        min={0}
                                        value={planForm.data.default_grace_days}
                                        onChange={(e) =>
                                            planForm.setData(
                                                'default_grace_days',
                                                Number(e.target.value),
                                            )
                                        }
                                        required
                                    />
                                </div>
                            </div>

                            <div className="space-y-2 sm:col-span-2">
                                <Label>Módulos Incluidos en el Plan</Label>
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {modulesCatalog.map((mod) => {
                                        const isSelected =
                                            planForm.data.module_ids.includes(
                                                mod.id,
                                            );
                                        const isLocked =
                                            mod.is_core ||
                                            mod.status !== 'active';

                                        return (
                                            <label
                                                key={mod.id}
                                                className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 text-xs ${
                                                    isSelected
                                                        ? 'border-primary/50 bg-primary/5'
                                                        : ''
                                                }`}
                                            >
                                                <Checkbox
                                                    checked={isSelected}
                                                    disabled={isLocked}
                                                    onCheckedChange={(c) =>
                                                        planForm.setData(
                                                            'module_ids',
                                                            toggleModuleWithCascade(
                                                                planForm.data
                                                                    .module_ids,
                                                                mod.id,
                                                                c === true,
                                                            ),
                                                        )
                                                    }
                                                />
                                                <span className="font-medium">
                                                    {mod.name}
                                                </span>
                                                {mod.is_core && (
                                                    <Lock className="h-3 w-3 text-muted-foreground" />
                                                )}
                                            </label>
                                        );
                                    })}
                                </div>
                                <InputError
                                    message={planForm.errors.module_ids}
                                />
                            </div>
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setPlanModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={planForm.processing}
                            >
                                {planForm.processing
                                    ? 'Guardando...'
                                    : 'Guardar Plan'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
