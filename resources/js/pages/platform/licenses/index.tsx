import { Head, Link, router, setLayoutProps, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    Boxes,
    Building2,
    Calendar,
    CheckCircle2,
    Clock,
    Edit2,
    GitBranch,
    Infinity as InfinityIcon,
    KeyRound,
    Layers,
    Lock,
    Plus,
    RefreshCw,
    Search,
    ShieldAlert,
    ShieldCheck,
    Users,
} from 'lucide-react';
import { type FormEventHandler, useMemo, useState } from 'react';
import PlatformLicenseController from '@/actions/App/Http/Controllers/Platform/PlatformLicenseController';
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

interface LicenseModuleRef {
    id: number;
    name: string;
    slug: string;
    is_core: boolean;
    status: string;
}

interface LicenseCompanySummary {
    id: number;
    legal_name: string;
    trade_name: string | null;
    slug: string;
    tax_id_type: string;
    tax_id: string;
    administrative_status: string;
    active_members_count: number;
    pending_invitations_count: number;
    occupied_seats: number;
}

interface LicenseItem {
    id: number;
    company_id: number;
    subscription_plan_id: number | null;
    license_key: string;
    plan_name: string;
    billing_cycle: 'monthly' | 'annual' | 'one_time' | 'custom';
    currency_code: string;
    price: number;
    discount_amount: number;
    net_price: number;
    mrr_equivalent: number;
    administrative_status: 'draft' | 'active' | 'suspended' | 'cancelled';
    validity_status: 'active' | 'grace_period' | 'expired' | 'future' | 'none';
    is_read_only: boolean;
    is_indefinite: boolean;
    starts_at: string;
    expires_at: string | null;
    grace_period_days: number;
    effective_ends_at: string | null;
    max_users: number;
    max_branches: number;
    notes: string | null;
    company: LicenseCompanySummary | null;
    modules: LicenseModuleRef[];
    module_ids: number[];
    created_at: string | null;
}

interface SubscriptionPlanOption {
    id: number;
    name: string;
    code: string;
    billing_cycle: 'monthly' | 'annual' | 'one_time' | 'custom';
    currency_code: string;
    price: number;
    default_max_users: number;
    default_max_branches: number;
    default_grace_days: number;
    module_ids: number[];
}

interface CompanyOption {
    id: number;
    legal_name: string;
    trade_name: string | null;
    slug: string;
    tax_id_type: string;
    tax_id: string;
    administrative_status: string;
    occupied_seats: number;
    effective_license: {
        validity_status: string;
        license_id: number | null;
        license_key: string | null;
        plan_name: string | null;
        expires_at: string | null;
        effective_ends_at: string | null;
        grace_period_days: number | null;
        max_users: number | null;
        max_branches: number | null;
        enabled_modules: string[];
    };
}

interface ModuleCatalogItem {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    is_core: boolean;
    status: 'active' | 'inactive';
    licenses_count: number;
    dependencies: {
        id: number;
        name: string;
        slug: string;
    }[];
    dependents: {
        id: number;
        name: string;
        slug: string;
        status: string;
    }[];
    permissions: {
        id: number;
        name: string;
        slug: string;
        description: string | null;
    }[];
}

interface Props {
    licenses: LicenseItem[];
    companies: CompanyOption[];
    modulesCatalog: ModuleCatalogItem[];
    subscriptionPlans?: SubscriptionPlanOption[];
    stats: {
        total_licenses: number;
        active_licenses: number;
        grace_period_licenses: number;
        expired_or_suspended: number;
        active_modules: number;
        total_modules: number;
    };
    filters: {
        search: string;
        company: string;
        administrative_status: string;
        validity_status: string;
    };
    can: {
        manage_licenses: boolean;
        manage_modules: boolean;
        view_companies: boolean;
    };
}

function formatMoney(amount: number, currency = 'PEN'): string {
    const symbol = currency === 'USD' ? 'US$' : 'S/';

    return `${symbol} ${Number(amount || 0).toLocaleString('es-PE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function billingCycleLabel(cycle: string): string {
    switch (cycle) {
        case 'monthly':
            return 'Mensual';
        case 'annual':
            return 'Anual';
        case 'one_time':
            return 'Pago Único';
        default:
            return 'Personalizado';
    }
}

function toDateInputValue(iso: string | null | undefined): string {
    if (!iso) {
        return '';
    }

    return iso.slice(0, 10);
}

function formatDateDisplay(iso: string | null | undefined): string {
    if (!iso) {
        return 'Indefinida';
    }

    return new Date(iso).toLocaleDateString('es-PE', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
    });
}

export default function PlatformLicensesIndex({
    licenses,
    companies,
    modulesCatalog,
    subscriptionPlans = [],
    stats,
    filters,
    can,
}: Props) {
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

    const [issueOpen, setIssueOpen] = useState(false);
    const [renewOpen, setRenewOpen] = useState(false);
    const [editingLicense, setEditingLicense] = useState<LicenseItem | null>(
        null,
    );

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

    /**
     * Compute cascading module selection:
     * - Checking a module recursively checks all its dependencies.
     * - Unchecking a module recursively unchecks all modules that depend on it.
     * - Core modules always remain checked.
     */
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
    const nextYearDate = new Date();
    nextYearDate.setFullYear(nextYearDate.getFullYear() + 1);
    const nextYearStr = nextYearDate.toISOString().slice(0, 10);

    // Issue License Form
    const issueForm = useForm<{
        company_id: number | '';
        subscription_plan_id: number | '';
        license_key: string;
        plan_name: string;
        billing_cycle: string;
        currency_code: string;
        price: number;
        discount_amount: number;
        administrative_status: string;
        starts_at: string;
        expires_at: string;
        grace_period_days: number;
        max_users: number;
        max_branches: number;
        notes: string;
        module_ids: number[];
        generate_invoice: boolean;
        mark_invoice_paid: boolean;
    }>({
        company_id: companies[0]?.id ?? '',
        subscription_plan_id: subscriptionPlans[0]?.id ?? '',
        license_key: '',
        plan_name: subscriptionPlans[0]?.name ?? 'Plan Corporativo E-Commerce',
        billing_cycle: subscriptionPlans[0]?.billing_cycle ?? 'monthly',
        currency_code: subscriptionPlans[0]?.currency_code ?? 'PEN',
        price: subscriptionPlans[0]?.price ?? 349,
        discount_amount: 0,
        administrative_status: 'active',
        starts_at: todayStr,
        expires_at: nextYearStr,
        grace_period_days: subscriptionPlans[0]?.default_grace_days ?? 5,
        max_users: subscriptionPlans[0]?.default_max_users ?? 10,
        max_branches: subscriptionPlans[0]?.default_max_branches ?? 2,
        notes: '',
        module_ids: subscriptionPlans[0]?.module_ids?.length
            ? Array.from(
                  new Set([
                      ...coreModuleIds,
                      ...subscriptionPlans[0].module_ids,
                  ]),
              )
            : coreModuleIds,
        generate_invoice: true,
        mark_invoice_paid: false,
    });

    // Renew License Form
    const renewForm = useForm<{
        company_id: number | '';
        subscription_plan_id: number | '';
        license_key: string;
        plan_name: string;
        billing_cycle: string;
        currency_code: string;
        price: number;
        discount_amount: number;
        starts_at: string;
        expires_at: string;
        grace_period_days: number;
        max_users: number;
        max_branches: number;
        notes: string;
        module_ids: number[];
        generate_invoice: boolean;
        mark_invoice_paid: boolean;
    }>({
        company_id: companies[0]?.id ?? '',
        subscription_plan_id: subscriptionPlans[0]?.id ?? '',
        license_key: '',
        plan_name: 'Plan Corporativo Renovado',
        billing_cycle: 'monthly',
        currency_code: 'PEN',
        price: 349,
        discount_amount: 0,
        starts_at: todayStr,
        expires_at: nextYearStr,
        grace_period_days: 5,
        max_users: 10,
        max_branches: 2,
        notes: '',
        module_ids: coreModuleIds,
        generate_invoice: true,
        mark_invoice_paid: false,
    });

    // Edit License Form
    const editForm = useForm<{
        subscription_plan_id: number | '';
        plan_name: string;
        billing_cycle: string;
        currency_code: string;
        price: number;
        discount_amount: number;
        starts_at: string;
        expires_at: string;
        grace_period_days: number;
        max_users: number;
        max_branches: number;
        notes: string;
        module_ids: number[];
    }>({
        subscription_plan_id: '',
        plan_name: '',
        billing_cycle: 'monthly',
        currency_code: 'PEN',
        price: 0,
        discount_amount: 0,
        starts_at: todayStr,
        expires_at: '',
        grace_period_days: 5,
        max_users: 5,
        max_branches: 1,
        notes: '',
        module_ids: coreModuleIds,
    });

    const applyIssuePlanPreset = (planIdValue: string) => {
        if (!planIdValue) {
            issueForm.setData('subscription_plan_id', '');
            return;
        }
        const plan = subscriptionPlans.find(
            (p) => p.id === Number(planIdValue),
        );
        if (!plan) {
            return;
        }
        issueForm.setData({
            ...issueForm.data,
            subscription_plan_id: plan.id,
            plan_name: plan.name,
            billing_cycle: plan.billing_cycle,
            currency_code: plan.currency_code,
            price: plan.price,
            grace_period_days: plan.default_grace_days,
            max_users: plan.default_max_users,
            max_branches: plan.default_max_branches,
            module_ids: Array.from(
                new Set([...coreModuleIds, ...plan.module_ids]),
            ),
        });
    };

    const applyRenewPlanPreset = (planIdValue: string) => {
        if (!planIdValue) {
            renewForm.setData('subscription_plan_id', '');
            return;
        }
        const plan = subscriptionPlans.find(
            (p) => p.id === Number(planIdValue),
        );
        if (!plan) {
            return;
        }
        renewForm.setData({
            ...renewForm.data,
            subscription_plan_id: plan.id,
            plan_name: plan.name,
            billing_cycle: plan.billing_cycle,
            currency_code: plan.currency_code,
            price: plan.price,
            grace_period_days: plan.default_grace_days,
            max_users: plan.default_max_users,
            max_branches: plan.default_max_branches,
            module_ids: Array.from(
                new Set([...coreModuleIds, ...plan.module_ids]),
            ),
        });
    };

    const applyFilters: FormEventHandler = (e) => {
        e.preventDefault();
        router.get(
            PlatformLicenseController.index.url({
                query: {
                    search: search || undefined,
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

    const openIssueModal = (preselectedCompanyId?: number) => {
        const defaultPlan = subscriptionPlans[0];
        issueForm.clearErrors();
        issueForm.setData({
            company_id: preselectedCompanyId ?? companies[0]?.id ?? '',
            subscription_plan_id: defaultPlan?.id ?? '',
            license_key: '',
            plan_name: defaultPlan?.name ?? 'Plan Corporativo E-Commerce',
            billing_cycle: defaultPlan?.billing_cycle ?? 'monthly',
            currency_code: defaultPlan?.currency_code ?? 'PEN',
            price: defaultPlan?.price ?? 349,
            discount_amount: 0,
            administrative_status: 'active',
            starts_at: todayStr,
            expires_at: nextYearStr,
            grace_period_days: defaultPlan?.default_grace_days ?? 5,
            max_users: defaultPlan?.default_max_users ?? 10,
            max_branches: defaultPlan?.default_max_branches ?? 2,
            notes: '',
            module_ids: defaultPlan?.module_ids?.length
                ? Array.from(
                      new Set([...coreModuleIds, ...defaultPlan.module_ids]),
                  )
                : coreModuleIds,
            generate_invoice: true,
            mark_invoice_paid: false,
        });
        setIssueOpen(true);
    };

    const openRenewModal = (license?: LicenseItem) => {
        renewForm.clearErrors();

        const baseStartsAt =
            license?.expires_at && new Date(license.expires_at) > new Date()
                ? toDateInputValue(license.expires_at)
                : todayStr;

        const baseStartObj = new Date(baseStartsAt);
        baseStartObj.setFullYear(baseStartObj.getFullYear() + 1);
        const suggestedExpiresAt = baseStartObj.toISOString().slice(0, 10);

        renewForm.setData({
            company_id: license?.company_id ?? companies[0]?.id ?? '',
            subscription_plan_id: license?.subscription_plan_id ?? '',
            license_key: '',
            plan_name: license?.plan_name ?? 'Plan Corporativo Renovado',
            billing_cycle: license?.billing_cycle ?? 'monthly',
            currency_code: license?.currency_code ?? 'PEN',
            price: license?.price ?? 349,
            discount_amount: license?.discount_amount ?? 0,
            starts_at: baseStartsAt,
            expires_at: suggestedExpiresAt,
            grace_period_days: license?.grace_period_days ?? 5,
            max_users: license?.max_users ?? 10,
            max_branches: license?.max_branches ?? 2,
            notes: 'Renovación de contrato comercial',
            module_ids: Array.from(
                new Set([...coreModuleIds, ...(license?.module_ids ?? [])]),
            ),
            generate_invoice: true,
            mark_invoice_paid: false,
        });
        setRenewOpen(true);
    };

    const openEditModal = (license: LicenseItem) => {
        setEditingLicense(license);
        editForm.clearErrors();
        editForm.setData({
            subscription_plan_id: license.subscription_plan_id ?? '',
            plan_name: license.plan_name,
            billing_cycle: license.billing_cycle ?? 'monthly',
            currency_code: license.currency_code ?? 'PEN',
            price: license.price ?? 0,
            discount_amount: license.discount_amount ?? 0,
            starts_at: toDateInputValue(license.starts_at),
            expires_at: toDateInputValue(license.expires_at),
            grace_period_days: license.grace_period_days,
            max_users: license.max_users,
            max_branches: license.max_branches,
            notes: license.notes || '',
            module_ids: Array.from(
                new Set([...coreModuleIds, ...license.module_ids]),
            ),
        });
    };

    const submitIssue: FormEventHandler = (e) => {
        e.preventDefault();
        issueForm.post(PlatformLicenseController.store.url(), {
            preserveScroll: true,
            onSuccess: () => setIssueOpen(false),
        });
    };

    const submitRenew: FormEventHandler = (e) => {
        e.preventDefault();
        renewForm.post(PlatformLicenseController.renew.url(), {
            preserveScroll: true,
            onSuccess: () => setRenewOpen(false),
        });
    };

    const submitEdit: FormEventHandler = (e) => {
        e.preventDefault();
        if (!editingLicense) {
            return;
        }

        editForm.put(PlatformLicenseController.update.url(editingLicense.id), {
            preserveScroll: true,
            onSuccess: () => setEditingLicense(null),
        });
    };

    const handleChangeLicenseStatus = (
        license: LicenseItem,
        nextStatus: 'active' | 'suspended' | 'cancelled',
    ) => {
        router.patch(
            PlatformLicenseController.updateStatus.url(license.id),
            { administrative_status: nextStatus },
            { preserveScroll: true },
        );
    };

    const handleToggleModuleStatus = (mod: ModuleCatalogItem) => {
        const nextStatus = mod.status === 'active' ? 'inactive' : 'active';
        router.patch(
            PlatformLicenseController.updateModuleStatus.url(mod.id),
            { status: nextStatus },
            { preserveScroll: true },
        );
    };

    const renderValidityBadge = (status: string) => {
        switch (status) {
            case 'active':
                return (
                    <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        Vigente (Escritura)
                    </Badge>
                );
            case 'grace_period':
                return (
                    <Badge
                        variant="secondary"
                        className="border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    >
                        <Clock className="mr-1 h-3 w-3" />
                        En Gracia (Solo Lectura)
                    </Badge>
                );
            case 'future':
                return (
                    <Badge variant="outline">
                        <Calendar className="mr-1 h-3 w-3" />
                        Programada (Futura)
                    </Badge>
                );
            case 'expired':
                return (
                    <Badge variant="destructive">
                        <AlertTriangle className="mr-1 h-3 w-3" />
                        Vencida
                    </Badge>
                );
            default:
                return (
                    <Badge variant="secondary">Inactiva / Sin Vigencia</Badge>
                );
        }
    };

    const renderAdminStatusBadge = (status: string) => {
        switch (status) {
            case 'active':
                return (
                    <Badge
                        variant="outline"
                        className="border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                    >
                        Activa
                    </Badge>
                );
            case 'suspended':
                return <Badge variant="destructive">Suspendida</Badge>;
            case 'cancelled':
                return <Badge variant="secondary">Cancelada</Badge>;
            default:
                return <Badge variant="outline">Borrador</Badge>;
        }
    };

    const renderModuleSelector = (
        selectedIds: number[],
        onChange: (nextIds: number[]) => void,
    ) => (
        <div className="grid gap-2.5 sm:grid-cols-2">
            {modulesCatalog.map((mod) => {
                const isSelected = selectedIds.includes(mod.id);
                const isLocked = mod.is_core || mod.status !== 'active';

                return (
                    <label
                        key={mod.id}
                        className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors ${
                            isSelected
                                ? 'border-primary/50 bg-primary/5'
                                : 'hover:bg-muted/40'
                        } ${mod.status !== 'active' ? 'cursor-not-allowed opacity-60' : ''}`}
                    >
                        <Checkbox
                            checked={isSelected}
                            disabled={isLocked}
                            onCheckedChange={(checked) =>
                                onChange(
                                    toggleModuleWithCascade(
                                        selectedIds,
                                        mod.id,
                                        checked === true,
                                    ),
                                )
                            }
                            className="mt-0.5"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5 font-medium">
                                <span>{mod.name}</span>
                                <code className="rounded bg-muted px-1 py-0.5 text-[10px]">
                                    {mod.slug}
                                </code>
                                {mod.is_core && (
                                    <Badge
                                        variant="secondary"
                                        className="text-[10px]"
                                    >
                                        <Lock className="mr-1 h-2.5 w-2.5" />
                                        Core Obligatorio
                                    </Badge>
                                )}
                                {mod.status !== 'active' && (
                                    <Badge
                                        variant="destructive"
                                        className="text-[10px]"
                                    >
                                        Inactivo
                                    </Badge>
                                )}
                            </div>
                            {mod.description && (
                                <p className="text-xs text-muted-foreground">
                                    {mod.description}
                                </p>
                            )}
                            {mod.dependencies.length > 0 && (
                                <p className="text-[11px] text-muted-foreground">
                                    Requiere:{' '}
                                    <span className="font-medium text-foreground">
                                        {mod.dependencies
                                            .map((d) => d.name)
                                            .join(', ')}
                                    </span>
                                </p>
                            )}
                        </div>
                    </label>
                );
            })}
        </div>
    );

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
                                onClick={() => openRenewModal()}
                            >
                                <RefreshCw className="mr-2 h-4 w-4" />
                                Renovar Contrato
                            </Button>
                            <Button onClick={() => openIssueModal()}>
                                <Plus className="mr-2 h-4 w-4" />
                                Emitir Licencia
                            </Button>
                        </div>
                    )}
                </div>

                {/* KPI Summary Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>Total Contratos</CardDescription>
                            <CardTitle className="text-2xl">
                                {stats.total_licenses}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            Historial central de licencias emitidas
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>
                                Licencias Activas Hoy
                            </CardDescription>
                            <CardTitle className="text-2xl text-emerald-600">
                                {stats.active_licenses}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            Acceso comercial completo de lectura y escritura
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>
                                En Periodo de Gracia
                            </CardDescription>
                            <CardTitle className="text-2xl text-amber-600">
                                {stats.grace_period_licenses}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            Modo solo lectura pendiente de renovación
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardDescription>
                                Módulos Comerciales Activos
                            </CardDescription>
                            <CardTitle className="text-2xl text-blue-600">
                                {stats.active_modules} / {stats.total_modules}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-xs text-muted-foreground">
                            Catálogo funcional habilitado para contratos
                        </CardContent>
                    </Card>
                </div>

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
                                            value={validityFilter}
                                            onChange={(e) =>
                                                setValidityFilter(
                                                    e.target.value,
                                                )
                                            }
                                            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                                        >
                                            <option value="all">
                                                Vigencia: Todas
                                            </option>
                                            <option value="active">
                                                Vigente (Activa)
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

                                    <div className="flex items-center gap-2 md:col-span-3">
                                        <Button
                                            type="submit"
                                            variant="secondary"
                                            className="flex-1"
                                        >
                                            Filtrar
                                        </Button>
                                        {(filters.search ||
                                            filters.company !== 'all' ||
                                            filters.validity_status !== 'all' ||
                                            filters.administrative_status !==
                                                'all') && (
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
                                {licenses.map((lic) => {
                                    const occupied =
                                        lic.company?.occupied_seats ?? 0;
                                    const seatPercent = Math.min(
                                        100,
                                        Math.round(
                                            (occupied /
                                                Math.max(1, lic.max_users)) *
                                                100,
                                        ),
                                    );

                                    return (
                                        <Card
                                            key={lic.id}
                                            className="overflow-hidden"
                                        >
                                            <CardContent className="p-6">
                                                <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
                                                    {/* Left: License & Company Identity */}
                                                    <div className="min-w-0 flex-1 space-y-2.5">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <code className="rounded bg-muted px-2 py-0.5 text-sm font-bold">
                                                                {
                                                                    lic.license_key
                                                                }
                                                            </code>
                                                            <span className="text-base font-semibold">
                                                                {lic.plan_name}
                                                            </span>
                                                            {renderValidityBadge(
                                                                lic.validity_status,
                                                            )}
                                                            {renderAdminStatusBadge(
                                                                lic.administrative_status,
                                                            )}
                                                            <Badge
                                                                variant="outline"
                                                                className="border-primary/40 bg-primary/5 font-semibold text-primary"
                                                            >
                                                                {formatMoney(
                                                                    lic.net_price,
                                                                    lic.currency_code,
                                                                )}{' '}
                                                                /{' '}
                                                                {billingCycleLabel(
                                                                    lic.billing_cycle,
                                                                )}
                                                            </Badge>
                                                            {lic.mrr_equivalent >
                                                                0 && (
                                                                <Badge
                                                                    variant="secondary"
                                                                    className="text-[11px]"
                                                                >
                                                                    Mensual:{' '}
                                                                    {formatMoney(
                                                                        lic.mrr_equivalent,
                                                                        lic.currency_code,
                                                                    )}
                                                                </Badge>
                                                            )}
                                                        </div>

                                                        {lic.company && (
                                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                                                <span className="flex items-center gap-1 font-medium text-foreground">
                                                                    <Building2 className="h-3.5 w-3.5 text-primary" />
                                                                    {
                                                                        lic
                                                                            .company
                                                                            .legal_name
                                                                    }
                                                                </span>
                                                                <span>
                                                                    {
                                                                        lic
                                                                            .company
                                                                            .tax_id_type
                                                                    }
                                                                    :{' '}
                                                                    {
                                                                        lic
                                                                            .company
                                                                            .tax_id
                                                                    }
                                                                </span>
                                                                <Link
                                                                    href={`/platform/companies?search=${encodeURIComponent(lic.company.slug)}`}
                                                                    className="text-primary hover:underline"
                                                                >
                                                                    /app/
                                                                    {
                                                                        lic
                                                                            .company
                                                                            .slug
                                                                    }
                                                                </Link>
                                                            </div>
                                                        )}

                                                        {/* Enabled Modules */}
                                                        <div className="space-y-1 pt-1">
                                                            <div className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                                                                Módulos
                                                                Habilitados (
                                                                {
                                                                    lic.modules
                                                                        .length
                                                                }
                                                                )
                                                            </div>
                                                            <div className="flex flex-wrap gap-1.5">
                                                                {lic.modules.map(
                                                                    (m) => (
                                                                        <Badge
                                                                            key={
                                                                                m.id
                                                                            }
                                                                            variant={
                                                                                m.is_core
                                                                                    ? 'default'
                                                                                    : 'secondary'
                                                                            }
                                                                            className="text-[11px]"
                                                                        >
                                                                            {
                                                                                m.name
                                                                            }{' '}
                                                                            (
                                                                            {
                                                                                m.slug
                                                                            }
                                                                            )
                                                                        </Badge>
                                                                    ),
                                                                )}
                                                            </div>
                                                        </div>

                                                        {lic.notes && (
                                                            <p className="text-xs text-muted-foreground italic">
                                                                Nota:{' '}
                                                                {lic.notes}
                                                            </p>
                                                        )}
                                                    </div>

                                                    {/* Middle: Dates & Seat Quota */}
                                                    <div className="grid gap-3 rounded-lg border bg-muted/30 p-3.5 text-xs sm:grid-cols-2 lg:w-[400px]">
                                                        <div className="space-y-1">
                                                            <div className="font-medium text-muted-foreground">
                                                                Vigencia
                                                                Contractual
                                                            </div>
                                                            <div>
                                                                Inicio:{' '}
                                                                <span className="font-medium text-foreground">
                                                                    {formatDateDisplay(
                                                                        lic.starts_at,
                                                                    )}
                                                                </span>
                                                            </div>
                                                            <div className="flex items-center gap-1">
                                                                Vence:{' '}
                                                                {lic.is_indefinite ? (
                                                                    <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
                                                                        <InfinityIcon className="h-3.5 w-3.5" />
                                                                        Perpetua
                                                                    </span>
                                                                ) : (
                                                                    <span className="font-medium text-foreground">
                                                                        {formatDateDisplay(
                                                                            lic.expires_at,
                                                                        )}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {!lic.is_indefinite && (
                                                                <div className="text-muted-foreground">
                                                                    Gracia:{' '}
                                                                    {
                                                                        lic.grace_period_days
                                                                    }
                                                                    d (hasta{' '}
                                                                    {formatDateDisplay(
                                                                        lic.effective_ends_at,
                                                                    )}
                                                                    )
                                                                </div>
                                                            )}
                                                        </div>

                                                        <div className="space-y-1.5">
                                                            <div className="flex items-center justify-between font-medium text-muted-foreground">
                                                                <span className="flex items-center gap-1">
                                                                    <Users className="h-3.5 w-3.5" />
                                                                    Asientos
                                                                </span>
                                                                <span className="font-semibold text-foreground">
                                                                    {occupied} /{' '}
                                                                    {
                                                                        lic.max_users
                                                                    }
                                                                </span>
                                                            </div>
                                                            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                                                                <div
                                                                    className={`h-full rounded-full transition-all ${
                                                                        seatPercent >=
                                                                        100
                                                                            ? 'bg-destructive'
                                                                            : seatPercent >=
                                                                                80
                                                                              ? 'bg-amber-500'
                                                                              : 'bg-primary'
                                                                    }`}
                                                                    style={{
                                                                        width: `${seatPercent}%`,
                                                                    }}
                                                                />
                                                            </div>
                                                            <div className="text-[11px] text-muted-foreground">
                                                                Sucursales máx:{' '}
                                                                <span className="font-medium text-foreground">
                                                                    {
                                                                        lic.max_branches
                                                                    }
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Right: Actions */}
                                                    {can.manage_licenses && (
                                                        <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-end">
                                                            <div className="flex items-center gap-2">
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() =>
                                                                        openEditModal(
                                                                            lic,
                                                                        )
                                                                    }
                                                                >
                                                                    <Edit2 className="mr-1.5 h-3.5 w-3.5" />
                                                                    Editar
                                                                </Button>
                                                                <Button
                                                                    variant="secondary"
                                                                    size="sm"
                                                                    onClick={() =>
                                                                        openRenewModal(
                                                                            lic,
                                                                        )
                                                                    }
                                                                >
                                                                    <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                                                                    Renovar
                                                                </Button>
                                                            </div>

                                                            <div className="flex items-center gap-1.5">
                                                                {lic.administrative_status ===
                                                                'active' ? (
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        className="text-destructive hover:text-destructive"
                                                                        onClick={() =>
                                                                            handleChangeLicenseStatus(
                                                                                lic,
                                                                                'suspended',
                                                                            )
                                                                        }
                                                                    >
                                                                        <ShieldAlert className="mr-1 h-3.5 w-3.5" />
                                                                        Suspender
                                                                    </Button>
                                                                ) : (
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        className="text-emerald-600 hover:text-emerald-700"
                                                                        onClick={() =>
                                                                            handleChangeLicenseStatus(
                                                                                lic,
                                                                                'active',
                                                                            )
                                                                        }
                                                                    >
                                                                        <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                                                                        Reactivar
                                                                    </Button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </CardContent>
                                        </Card>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 2: MODULES CATALOG */}
                {activeTab === 'modules' && (
                    <div className="grid gap-4 md:grid-cols-2">
                        {modulesCatalog.map((mod) => {
                            const hasActiveDependents = mod.dependents.some(
                                (d) => d.status === 'active',
                            );

                            return (
                                <Card key={mod.id} className="flex flex-col">
                                    <CardHeader className="pb-3">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="space-y-1">
                                                <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                                                    <Layers className="h-4 w-4 text-primary" />
                                                    <span>{mod.name}</span>
                                                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-normal">
                                                        {mod.slug}
                                                    </code>
                                                </CardTitle>
                                                <CardDescription>
                                                    {mod.description}
                                                </CardDescription>
                                            </div>
                                            <div className="flex flex-col items-end gap-1.5">
                                                {mod.status === 'active' ? (
                                                    <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                                                        Activo en Catálogo
                                                    </Badge>
                                                ) : (
                                                    <Badge variant="destructive">
                                                        Inactivo Globalmente
                                                    </Badge>
                                                )}
                                                {mod.is_core && (
                                                    <Badge variant="secondary">
                                                        <Lock className="mr-1 h-3 w-3" />
                                                        Módulo Core
                                                    </Badge>
                                                )}
                                            </div>
                                        </div>
                                    </CardHeader>

                                    <CardContent className="flex flex-1 flex-col justify-between gap-4 text-xs">
                                        <div className="space-y-3">
                                            {/* Dependencies & Dependents */}
                                            <div className="grid gap-2 rounded-md border bg-muted/30 p-3 sm:grid-cols-2">
                                                <div>
                                                    <span className="flex items-center gap-1 font-medium text-muted-foreground">
                                                        <GitBranch className="h-3.5 w-3.5" />
                                                        Depende de:
                                                    </span>
                                                    {mod.dependencies.length ===
                                                    0 ? (
                                                        <span className="text-muted-foreground">
                                                            Ninguno (Raíz)
                                                        </span>
                                                    ) : (
                                                        <div className="mt-1 flex flex-wrap gap-1">
                                                            {mod.dependencies.map(
                                                                (d) => (
                                                                    <Badge
                                                                        key={
                                                                            d.id
                                                                        }
                                                                        variant="outline"
                                                                        className="text-[11px]"
                                                                    >
                                                                        {d.name}
                                                                    </Badge>
                                                                ),
                                                            )}
                                                        </div>
                                                    )}
                                                </div>

                                                <div>
                                                    <span className="font-medium text-muted-foreground">
                                                        Requerido por:
                                                    </span>
                                                    {mod.dependents.length ===
                                                    0 ? (
                                                        <div className="text-muted-foreground">
                                                            Ningún módulo
                                                        </div>
                                                    ) : (
                                                        <div className="mt-1 flex flex-wrap gap-1">
                                                            {mod.dependents.map(
                                                                (d) => (
                                                                    <Badge
                                                                        key={
                                                                            d.id
                                                                        }
                                                                        variant="outline"
                                                                        className="text-[11px]"
                                                                    >
                                                                        {d.name}
                                                                    </Badge>
                                                                ),
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Permissions governed by this module */}
                                            <div className="space-y-1.5">
                                                <div className="font-medium text-muted-foreground">
                                                    Permisos Comerciales
                                                    Gobernados (
                                                    {mod.permissions.length})
                                                </div>
                                                <div className="flex flex-wrap gap-1">
                                                    {mod.permissions.map(
                                                        (p) => (
                                                            <Badge
                                                                key={p.id}
                                                                variant="secondary"
                                                                className="text-[11px] font-normal"
                                                            >
                                                                {p.name} (
                                                                <code>
                                                                    {p.slug}
                                                                </code>
                                                                )
                                                            </Badge>
                                                        ),
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between border-t pt-3">
                                            <span className="text-muted-foreground">
                                                Presente en{' '}
                                                <strong className="text-foreground">
                                                    {mod.licenses_count}
                                                </strong>{' '}
                                                licencia(s)
                                            </span>

                                            {can.manage_modules && (
                                                <Button
                                                    variant={
                                                        mod.status === 'active'
                                                            ? 'outline'
                                                            : 'default'
                                                    }
                                                    size="sm"
                                                    disabled={
                                                        mod.is_core ||
                                                        (mod.status ===
                                                            'active' &&
                                                            hasActiveDependents)
                                                    }
                                                    onClick={() =>
                                                        handleToggleModuleStatus(
                                                            mod,
                                                        )
                                                    }
                                                >
                                                    {mod.is_core
                                                        ? 'Core Obligatorio'
                                                        : mod.status ===
                                                            'active'
                                                          ? hasActiveDependents
                                                              ? 'Tiene Dependientes Activos'
                                                              : 'Desactivar en Catálogo'
                                                          : 'Activar en Catálogo'}
                                                </Button>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* ISSUE LICENSE DIALOG */}
            <Dialog open={issueOpen} onOpenChange={setIssueOpen}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>
                            Emitir Nueva Licencia Empresarial
                        </DialogTitle>
                        <DialogDescription>
                            Configura la vigencia temporal, cupos de usuarios y
                            módulos comerciales habilitados. El sistema valida
                            automáticamente que no existan solapamientos de
                            fechas.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={submitIssue} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2 sm:col-span-2">
                                <Label htmlFor="issue-company">
                                    Empresa Cliente *
                                </Label>
                                <select
                                    id="issue-company"
                                    value={issueForm.data.company_id}
                                    onChange={(e) =>
                                        issueForm.setData(
                                            'company_id',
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
                                    message={issueForm.errors.company_id}
                                />
                            </div>

                            <div className="space-y-2 sm:col-span-2">
                                <Label htmlFor="issue-plan-preset">
                                    Plantilla de Plan del Catálogo
                                    (Autocompletar)
                                </Label>
                                <select
                                    id="issue-plan-preset"
                                    value={issueForm.data.subscription_plan_id}
                                    onChange={(e) =>
                                        applyIssuePlanPreset(e.target.value)
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                                >
                                    <option value="">
                                        — Contrato Personalizado (Sin plantilla)
                                        —
                                    </option>
                                    {subscriptionPlans.map((plan) => (
                                        <option key={plan.id} value={plan.id}>
                                            {plan.name} (
                                            {formatMoney(
                                                plan.price,
                                                plan.currency_code,
                                            )}{' '}
                                            /{' '}
                                            {billingCycleLabel(
                                                plan.billing_cycle,
                                            )}{' '}
                                            · {plan.default_max_users} usuarios)
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="issue-plan">
                                    Nombre del Plan Comercial *
                                </Label>
                                <Input
                                    id="issue-plan"
                                    value={issueForm.data.plan_name}
                                    onChange={(e) =>
                                        issueForm.setData(
                                            'plan_name',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={issueForm.errors.plan_name}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="issue-key">
                                    Clave de Licencia (Opcional)
                                </Label>
                                <Input
                                    id="issue-key"
                                    value={issueForm.data.license_key}
                                    onChange={(e) =>
                                        issueForm.setData(
                                            'license_key',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Auto-generada si se deja vacío"
                                />
                                <InputError
                                    message={issueForm.errors.license_key}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="issue-cycle">
                                    Ciclo de Facturación *
                                </Label>
                                <select
                                    id="issue-cycle"
                                    value={issueForm.data.billing_cycle}
                                    onChange={(e) =>
                                        issueForm.setData(
                                            'billing_cycle',
                                            e.target.value,
                                        )
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                                >
                                    <option value="monthly">Mensual</option>
                                    <option value="annual">Anual</option>
                                    <option value="one_time">Pago Único</option>
                                    <option value="custom">
                                        Personalizado
                                    </option>
                                </select>
                            </div>

                            <div className="grid grid-cols-3 gap-2">
                                <div className="space-y-2">
                                    <Label htmlFor="issue-currency">
                                        Moneda
                                    </Label>
                                    <select
                                        id="issue-currency"
                                        value={issueForm.data.currency_code}
                                        onChange={(e) =>
                                            issueForm.setData(
                                                'currency_code',
                                                e.target.value,
                                            )
                                        }
                                        className="flex h-9 w-full rounded-md border border-input bg-transparent px-2 py-1 text-sm shadow-xs"
                                    >
                                        <option value="PEN">PEN (S/)</option>
                                        <option value="USD">USD ($)</option>
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="issue-price">
                                        Precio Base
                                    </Label>
                                    <Input
                                        id="issue-price"
                                        type="number"
                                        step="0.01"
                                        min={0}
                                        value={issueForm.data.price}
                                        onChange={(e) =>
                                            issueForm.setData(
                                                'price',
                                                Number(e.target.value),
                                            )
                                        }
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="issue-discount">
                                        Descuento
                                    </Label>
                                    <Input
                                        id="issue-discount"
                                        type="number"
                                        step="0.01"
                                        min={0}
                                        value={issueForm.data.discount_amount}
                                        onChange={(e) =>
                                            issueForm.setData(
                                                'discount_amount',
                                                Number(e.target.value),
                                            )
                                        }
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="issue-starts">
                                    Fecha de Inicio *
                                </Label>
                                <Input
                                    id="issue-starts"
                                    type="date"
                                    value={issueForm.data.starts_at}
                                    onChange={(e) =>
                                        issueForm.setData(
                                            'starts_at',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={issueForm.errors.starts_at}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="issue-expires">
                                    Fecha de Vencimiento (Vacío = Perpetua)
                                </Label>
                                <Input
                                    id="issue-expires"
                                    type="date"
                                    value={issueForm.data.expires_at}
                                    onChange={(e) =>
                                        issueForm.setData(
                                            'expires_at',
                                            e.target.value,
                                        )
                                    }
                                />
                                <InputError
                                    message={issueForm.errors.expires_at}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="issue-grace">
                                    Días de Gracia (Solo Lectura)
                                </Label>
                                <Input
                                    id="issue-grace"
                                    type="number"
                                    min={0}
                                    max={365}
                                    value={issueForm.data.grace_period_days}
                                    onChange={(e) =>
                                        issueForm.setData(
                                            'grace_period_days',
                                            Number(e.target.value),
                                        )
                                    }
                                />
                                <InputError
                                    message={issueForm.errors.grace_period_days}
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-2">
                                    <Label htmlFor="issue-users">
                                        Máx. Usuarios *
                                    </Label>
                                    <Input
                                        id="issue-users"
                                        type="number"
                                        min={1}
                                        value={issueForm.data.max_users}
                                        onChange={(e) =>
                                            issueForm.setData(
                                                'max_users',
                                                Number(e.target.value),
                                            )
                                        }
                                        required
                                    />
                                    <InputError
                                        message={issueForm.errors.max_users}
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="issue-branches">
                                        Máx. Sedes *
                                    </Label>
                                    <Input
                                        id="issue-branches"
                                        type="number"
                                        min={1}
                                        value={issueForm.data.max_branches}
                                        onChange={(e) =>
                                            issueForm.setData(
                                                'max_branches',
                                                Number(e.target.value),
                                            )
                                        }
                                        required
                                    />
                                    <InputError
                                        message={issueForm.errors.max_branches}
                                    />
                                </div>
                            </div>

                            <div className="space-y-2 sm:col-span-2">
                                <Label>
                                    Módulos Comerciales Contratados (Resolución
                                    automática de dependencias)
                                </Label>
                                {renderModuleSelector(
                                    issueForm.data.module_ids,
                                    (nextIds) =>
                                        issueForm.setData(
                                            'module_ids',
                                            nextIds,
                                        ),
                                )}
                                <InputError
                                    message={issueForm.errors.module_ids}
                                />
                            </div>

                            <div className="space-y-2 sm:col-span-2">
                                <Label htmlFor="issue-notes">
                                    Notas del Contrato
                                </Label>
                                <Input
                                    id="issue-notes"
                                    value={issueForm.data.notes}
                                    onChange={(e) =>
                                        issueForm.setData(
                                            'notes',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Observaciones comerciales o número de orden..."
                                />
                                <InputError message={issueForm.errors.notes} />
                            </div>

                            <div className="flex flex-wrap items-center gap-6 rounded-lg border bg-muted/30 p-3 sm:col-span-2">
                                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                                    <Checkbox
                                        checked={
                                            issueForm.data.generate_invoice
                                        }
                                        onCheckedChange={(checked) =>
                                            issueForm.setData(
                                                'generate_invoice',
                                                checked === true,
                                            )
                                        }
                                    />
                                    <span>
                                        Generar orden de cobro / factura
                                        automáticamente
                                    </span>
                                </label>

                                {issueForm.data.generate_invoice && (
                                    <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                                        <Checkbox
                                            checked={
                                                issueForm.data.mark_invoice_paid
                                            }
                                            onCheckedChange={(checked) =>
                                                issueForm.setData(
                                                    'mark_invoice_paid',
                                                    checked === true,
                                                )
                                            }
                                        />
                                        <span>
                                            Registrar como pagada al contado hoy
                                        </span>
                                    </label>
                                )}
                            </div>
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIssueOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={issueForm.processing}
                            >
                                {issueForm.processing
                                    ? 'Emitiendo...'
                                    : 'Emitir Licencia'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* RENEW LICENSE DIALOG */}
            <Dialog open={renewOpen} onOpenChange={setRenewOpen}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Renovar Contrato de Licencia</DialogTitle>
                        <DialogDescription>
                            Si la empresa se encuentra actualmente en periodo de
                            gracia, la renovación truncará automáticamente el
                            periodo de gracia anterior en el instante exacto de
                            inicio del nuevo contrato.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={submitRenew} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2 sm:col-span-2">
                                <Label htmlFor="renew-company">
                                    Empresa a Renovar *
                                </Label>
                                <select
                                    id="renew-company"
                                    value={renewForm.data.company_id}
                                    onChange={(e) =>
                                        renewForm.setData(
                                            'company_id',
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
                                    message={renewForm.errors.company_id}
                                />
                            </div>

                            <div className="space-y-2 sm:col-span-2">
                                <Label htmlFor="renew-plan-preset">
                                    Plantilla de Plan del Catálogo (Opcional)
                                </Label>
                                <select
                                    id="renew-plan-preset"
                                    value={renewForm.data.subscription_plan_id}
                                    onChange={(e) =>
                                        applyRenewPlanPreset(e.target.value)
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                                >
                                    <option value="">
                                        — Mantener configuración personalizada —
                                    </option>
                                    {subscriptionPlans.map((plan) => (
                                        <option key={plan.id} value={plan.id}>
                                            {plan.name} (
                                            {formatMoney(
                                                plan.price,
                                                plan.currency_code,
                                            )}{' '}
                                            /{' '}
                                            {billingCycleLabel(
                                                plan.billing_cycle,
                                            )}
                                            )
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="renew-plan">
                                    Nombre del Plan Renovado *
                                </Label>
                                <Input
                                    id="renew-plan"
                                    value={renewForm.data.plan_name}
                                    onChange={(e) =>
                                        renewForm.setData(
                                            'plan_name',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={renewForm.errors.plan_name}
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-2">
                                    <Label htmlFor="renew-price">
                                        Precio Renovación
                                    </Label>
                                    <Input
                                        id="renew-price"
                                        type="number"
                                        step="0.01"
                                        min={0}
                                        value={renewForm.data.price}
                                        onChange={(e) =>
                                            renewForm.setData(
                                                'price',
                                                Number(e.target.value),
                                            )
                                        }
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="renew-grace">
                                        Días de Gracia
                                    </Label>
                                    <Input
                                        id="renew-grace"
                                        type="number"
                                        min={0}
                                        max={365}
                                        value={renewForm.data.grace_period_days}
                                        onChange={(e) =>
                                            renewForm.setData(
                                                'grace_period_days',
                                                Number(e.target.value),
                                            )
                                        }
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="renew-starts">
                                    Inicio de Nueva Vigencia *
                                </Label>
                                <Input
                                    id="renew-starts"
                                    type="date"
                                    value={renewForm.data.starts_at}
                                    onChange={(e) =>
                                        renewForm.setData(
                                            'starts_at',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={renewForm.errors.starts_at}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="renew-expires">
                                    Nuevo Vencimiento
                                </Label>
                                <Input
                                    id="renew-expires"
                                    type="date"
                                    value={renewForm.data.expires_at}
                                    onChange={(e) =>
                                        renewForm.setData(
                                            'expires_at',
                                            e.target.value,
                                        )
                                    }
                                />
                                <InputError
                                    message={renewForm.errors.expires_at}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="renew-users">
                                    Máx. Usuarios *
                                </Label>
                                <Input
                                    id="renew-users"
                                    type="number"
                                    min={1}
                                    value={renewForm.data.max_users}
                                    onChange={(e) =>
                                        renewForm.setData(
                                            'max_users',
                                            Number(e.target.value),
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={renewForm.errors.max_users}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="renew-branches">
                                    Máx. Sedes *
                                </Label>
                                <Input
                                    id="renew-branches"
                                    type="number"
                                    min={1}
                                    value={renewForm.data.max_branches}
                                    onChange={(e) =>
                                        renewForm.setData(
                                            'max_branches',
                                            Number(e.target.value),
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={renewForm.errors.max_branches}
                                />
                            </div>

                            <div className="space-y-2 sm:col-span-2">
                                <Label>Módulos del Contrato Renovado</Label>
                                {renderModuleSelector(
                                    renewForm.data.module_ids,
                                    (nextIds) =>
                                        renewForm.setData(
                                            'module_ids',
                                            nextIds,
                                        ),
                                )}
                                <InputError
                                    message={renewForm.errors.module_ids}
                                />
                            </div>

                            <div className="flex flex-wrap items-center gap-6 rounded-lg border bg-muted/30 p-3 sm:col-span-2">
                                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                                    <Checkbox
                                        checked={
                                            renewForm.data.generate_invoice
                                        }
                                        onCheckedChange={(checked) =>
                                            renewForm.setData(
                                                'generate_invoice',
                                                checked === true,
                                            )
                                        }
                                    />
                                    <span>
                                        Generar orden de cobro / factura de
                                        renovación
                                    </span>
                                </label>
                            </div>
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setRenewOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={renewForm.processing}
                            >
                                {renewForm.processing
                                    ? 'Renovando...'
                                    : 'Confirmar Renovación'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* EDIT LICENSE DIALOG */}
            <Dialog
                open={editingLicense !== null}
                onOpenChange={(open) => !open && setEditingLicense(null)}
            >
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>
                            Editar Licencia {editingLicense?.license_key}
                        </DialogTitle>
                        <DialogDescription>
                            Modifica parámetros contractuales, cupos de asientos
                            o módulos habilitados para{' '}
                            <strong>
                                {editingLicense?.company?.legal_name}
                            </strong>
                            .
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={submitEdit} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2 sm:col-span-2">
                                <Label htmlFor="edit-plan">
                                    Nombre del Plan *
                                </Label>
                                <Input
                                    id="edit-plan"
                                    value={editForm.data.plan_name}
                                    onChange={(e) =>
                                        editForm.setData(
                                            'plan_name',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={editForm.errors.plan_name}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="edit-cycle">
                                    Ciclo de Facturación
                                </Label>
                                <select
                                    id="edit-cycle"
                                    value={editForm.data.billing_cycle}
                                    onChange={(e) =>
                                        editForm.setData(
                                            'billing_cycle',
                                            e.target.value,
                                        )
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                                >
                                    <option value="monthly">Mensual</option>
                                    <option value="annual">Anual</option>
                                    <option value="one_time">Pago Único</option>
                                    <option value="custom">
                                        Personalizado
                                    </option>
                                </select>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-2">
                                    <Label htmlFor="edit-price">
                                        Precio Base
                                    </Label>
                                    <Input
                                        id="edit-price"
                                        type="number"
                                        step="0.01"
                                        min={0}
                                        value={editForm.data.price}
                                        onChange={(e) =>
                                            editForm.setData(
                                                'price',
                                                Number(e.target.value),
                                            )
                                        }
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="edit-discount">
                                        Descuento
                                    </Label>
                                    <Input
                                        id="edit-discount"
                                        type="number"
                                        step="0.01"
                                        min={0}
                                        value={editForm.data.discount_amount}
                                        onChange={(e) =>
                                            editForm.setData(
                                                'discount_amount',
                                                Number(e.target.value),
                                            )
                                        }
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="edit-starts">
                                    Fecha de Inicio *
                                </Label>
                                <Input
                                    id="edit-starts"
                                    type="date"
                                    value={editForm.data.starts_at}
                                    onChange={(e) =>
                                        editForm.setData(
                                            'starts_at',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={editForm.errors.starts_at}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="edit-expires">
                                    Fecha de Vencimiento (Vacío = Perpetua)
                                </Label>
                                <Input
                                    id="edit-expires"
                                    type="date"
                                    value={editForm.data.expires_at}
                                    onChange={(e) =>
                                        editForm.setData(
                                            'expires_at',
                                            e.target.value,
                                        )
                                    }
                                />
                                <InputError
                                    message={editForm.errors.expires_at}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="edit-grace">
                                    Días de Gracia *
                                </Label>
                                <Input
                                    id="edit-grace"
                                    type="number"
                                    min={0}
                                    max={365}
                                    value={editForm.data.grace_period_days}
                                    onChange={(e) =>
                                        editForm.setData(
                                            'grace_period_days',
                                            Number(e.target.value),
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={editForm.errors.grace_period_days}
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-2">
                                    <Label htmlFor="edit-users">
                                        Máx. Usuarios *
                                    </Label>
                                    <Input
                                        id="edit-users"
                                        type="number"
                                        min={1}
                                        value={editForm.data.max_users}
                                        onChange={(e) =>
                                            editForm.setData(
                                                'max_users',
                                                Number(e.target.value),
                                            )
                                        }
                                        required
                                    />
                                    <InputError
                                        message={editForm.errors.max_users}
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="edit-branches">
                                        Máx. Sedes *
                                    </Label>
                                    <Input
                                        id="edit-branches"
                                        type="number"
                                        min={1}
                                        value={editForm.data.max_branches}
                                        onChange={(e) =>
                                            editForm.setData(
                                                'max_branches',
                                                Number(e.target.value),
                                            )
                                        }
                                        required
                                    />
                                    <InputError
                                        message={editForm.errors.max_branches}
                                    />
                                </div>
                            </div>

                            <div className="space-y-2 sm:col-span-2">
                                <Label>Módulos Habilitados</Label>
                                {renderModuleSelector(
                                    editForm.data.module_ids,
                                    (nextIds) =>
                                        editForm.setData('module_ids', nextIds),
                                )}
                                <InputError
                                    message={editForm.errors.module_ids}
                                />
                            </div>

                            <div className="space-y-2 sm:col-span-2">
                                <Label htmlFor="edit-notes">Notas</Label>
                                <Input
                                    id="edit-notes"
                                    value={editForm.data.notes}
                                    onChange={(e) =>
                                        editForm.setData(
                                            'notes',
                                            e.target.value,
                                        )
                                    }
                                />
                                <InputError message={editForm.errors.notes} />
                            </div>
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setEditingLicense(null)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={editForm.processing}
                            >
                                {editForm.processing
                                    ? 'Guardando...'
                                    : 'Guardar Cambios'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
