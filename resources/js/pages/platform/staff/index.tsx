import { Head, router, setLayoutProps } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    KeyRound,
    Plus,
    Search,
    ShieldAlert,
    ShieldCheck,
    ShieldOff,
    UserCheck,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import { type FormEventHandler, useState } from 'react';
import {
    index,
    resendOnboarding,
} from '@/actions/App/Http/Controllers/Platform/PlatformStaffController';
import {
    OperatorActionDialog,
    type StaffActionKind,
} from '@/components/platform/staff/operator-action-dialog';
import { OperatorCard } from '@/components/platform/staff/operator-card';
import { OperatorCreateDialog } from '@/components/platform/staff/operator-create-dialog';
import { OperatorDetailDialog } from '@/components/platform/staff/operator-detail-dialog';
import { OperatorRolesDialog } from '@/components/platform/staff/operator-roles-dialog';
import { RoleFormDialog } from '@/components/platform/staff/role-form-dialog';
import { RolesManagementTab } from '@/components/platform/staff/roles-management-tab';
import {
    type PlatformRoleItem,
    type PlatformStaffPageProps,
    SELECT_CLASS,
    type StaffOperatorItem,
} from '@/components/platform/staff/types';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export default function PlatformStaffIndex({
    operators,
    platformRoles,
    platformPermissions,
    summary,
    pagination,
    filters,
    canManage,
    canManageRoles,
    actorPermissionSlugs,
}: PlatformStaffPageProps) {
    setLayoutProps({
        breadcrumbs: [
            { title: 'Core Administrativo', href: index.url() },
            { title: 'Personal del Core', href: index.url() },
        ],
    });

    const [activeTab, setActiveTab] = useState<'operators' | 'roles'>(
        'operators',
    );
    const [search, setSearch] = useState(filters.search || '');
    const [statusFilter, setStatusFilter] = useState(filters.status || 'all');
    const [roleFilter, setRoleFilter] = useState(filters.role || 'all');

    const [createDialogOpen, setCreateDialogOpen] = useState(false);
    const [inspectingOperator, setInspectingOperator] =
        useState<StaffOperatorItem | null>(null);
    const [editingRolesOperator, setEditingRolesOperator] =
        useState<StaffOperatorItem | null>(null);
    const [actionTarget, setActionTarget] = useState<{
        operator: StaffOperatorItem;
        action: StaffActionKind;
    } | null>(null);

    const [roleModalOpen, setRoleModalOpen] = useState(false);
    const [editingRole, setEditingRole] = useState<PlatformRoleItem | null>(
        null,
    );

    const applyFilters = (overrides?: {
        search?: string;
        status?: string;
        role?: string;
        page?: number;
    }) => {
        const nextSearch = overrides?.search ?? search;
        const nextStatus = overrides?.status ?? statusFilter;
        const nextRole = overrides?.role ?? roleFilter;
        const nextPage = overrides?.page;

        const query: Record<string, string | number> = {};
        if (nextSearch.trim()) query.search = nextSearch.trim();
        if (nextStatus !== 'all') query.status = nextStatus;
        if (nextRole !== 'all') query.role = nextRole;
        if (nextPage && nextPage > 1) query.page = nextPage;

        router.get(
            index.url({ query }),
            {},
            { preserveState: true, preserveScroll: true },
        );
    };

    const handleFilterSubmit: FormEventHandler = (e) => {
        e.preventDefault();
        applyFilters({ page: 1 });
    };

    const clearFilters = () => {
        setSearch('');
        setStatusFilter('all');
        setRoleFilter('all');
        router.get(
            index.url(),
            {},
            { preserveState: true, preserveScroll: true },
        );
    };

    const handleResendOnboarding = (operator: StaffOperatorItem) => {
        router.post(
            resendOnboarding.url(operator.id),
            {},
            { preserveScroll: true },
        );
    };

    const hasActiveFilters =
        search.trim() !== '' || statusFilter !== 'all' || roleFilter !== 'all';

    return (
        <>
            <Head title="Personal del Core Administrativo" />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">
                            Personal del Core Administrativo
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Gobernanza de operadores centrales, postura 2FA,
                            control de sesiones y catálogo de roles RBAC.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {activeTab === 'operators' && canManage && (
                            <Button
                                className="gap-2"
                                onClick={() => setCreateDialogOpen(true)}
                            >
                                <UserPlus className="h-4 w-4" />
                                Incorporar Operador
                            </Button>
                        )}

                        {activeTab === 'roles' && canManageRoles && (
                            <Button
                                className="gap-2"
                                onClick={() => {
                                    setEditingRole(null);
                                    setRoleModalOpen(true);
                                }}
                            >
                                <Plus className="h-4 w-4" />
                                Nuevo Rol del Core
                            </Button>
                        )}
                    </div>
                </div>

                {/* KPI Strip */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardDescription>
                                Operadores Activos
                            </CardDescription>
                            <UserCheck className="h-4 w-4 text-emerald-600" />
                        </CardHeader>
                        <CardContent>
                            <CardTitle className="text-2xl">
                                {summary.active_operators}
                            </CardTitle>
                            <p className="text-xs text-muted-foreground">
                                De {summary.total_operators} operador(es) en el
                                Core
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardDescription>Acceso Suspendido</CardDescription>
                            <ShieldAlert className="h-4 w-4 text-destructive" />
                        </CardHeader>
                        <CardContent>
                            <CardTitle className="text-2xl">
                                {summary.suspended_operators}
                            </CardTitle>
                            <p className="text-xs text-muted-foreground">
                                Bloqueados con membresías ERP preservadas
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardDescription>2FA Pendiente</CardDescription>
                            <ShieldOff className="h-4 w-4 text-amber-600" />
                        </CardHeader>
                        <CardContent>
                            <CardTitle className="text-2xl">
                                {summary.pending_two_factor}
                            </CardTitle>
                            <p className="text-xs text-muted-foreground">
                                {summary.unverified_email} con correo sin
                                verificar
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardDescription>
                                Administradores del Core
                            </CardDescription>
                            <ShieldCheck className="h-4 w-4 text-primary" />
                        </CardHeader>
                        <CardContent>
                            <CardTitle className="text-2xl">
                                {summary.active_admins}
                            </CardTitle>
                            <p className="text-xs text-muted-foreground">
                                {summary.total_roles} roles RBAC configurados
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Module Tabs */}
                <div className="flex flex-wrap items-center gap-2 border-b pb-3">
                    <Button
                        type="button"
                        variant={
                            activeTab === 'operators' ? 'default' : 'ghost'
                        }
                        size="sm"
                        className="gap-2"
                        onClick={() => setActiveTab('operators')}
                    >
                        <Users className="h-4 w-4" />
                        Operadores del Core ({summary.total_operators})
                    </Button>
                    <Button
                        type="button"
                        variant={activeTab === 'roles' ? 'default' : 'ghost'}
                        size="sm"
                        className="gap-2"
                        onClick={() => setActiveTab('roles')}
                    >
                        <KeyRound className="h-4 w-4" />
                        Roles y Permisos RBAC ({platformRoles.length})
                    </Button>
                </div>

                {activeTab === 'operators' ? (
                    <div className="space-y-4">
                        <form
                            onSubmit={handleFilterSubmit}
                            className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3"
                        >
                            <div className="relative min-w-[220px] flex-1">
                                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Buscar por nombre o correo..."
                                    className="pl-8"
                                />
                            </div>

                            <div className="w-full sm:w-44">
                                <select
                                    value={statusFilter}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setStatusFilter(val);
                                        applyFilters({ status: val, page: 1 });
                                    }}
                                    className={SELECT_CLASS}
                                >
                                    <option value="all">
                                        Todos los estados
                                    </option>
                                    <option value="active">
                                        Operadores activos
                                    </option>
                                    <option value="suspended">
                                        Acceso suspendido
                                    </option>
                                    <option value="pending_2fa">
                                        2FA pendiente
                                    </option>
                                </select>
                            </div>

                            <div className="w-full sm:w-52">
                                <select
                                    value={roleFilter}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setRoleFilter(val);
                                        applyFilters({ role: val, page: 1 });
                                    }}
                                    className={SELECT_CLASS}
                                >
                                    <option value="all">Todos los roles</option>
                                    {platformRoles.map((role) => (
                                        <option key={role.id} value={role.slug}>
                                            {role.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <Button type="submit" variant="secondary" size="sm">
                                Filtrar
                            </Button>

                            {hasActiveFilters && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="gap-1"
                                    onClick={clearFilters}
                                >
                                    <X className="h-3.5 w-3.5" />
                                    Limpiar
                                </Button>
                            )}
                        </form>

                        {operators.length === 0 ? (
                            <Card>
                                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                                    <Users className="mb-3 h-10 w-10 text-muted-foreground/50" />
                                    <p className="font-medium">
                                        No se encontraron operadores
                                    </p>
                                    <p className="text-sm text-muted-foreground">
                                        Ajusta los filtros de búsqueda o
                                        incorpora un nuevo operador al Core.
                                    </p>
                                </CardContent>
                            </Card>
                        ) : (
                            <div className="grid gap-4">
                                {operators.map((op) => (
                                    <OperatorCard
                                        key={op.id}
                                        operator={op}
                                        canManage={canManage}
                                        canManageRoles={canManageRoles}
                                        onInspect={setInspectingOperator}
                                        onEditRoles={setEditingRolesOperator}
                                        onAction={(operator, action) =>
                                            setActionTarget({
                                                operator,
                                                action,
                                            })
                                        }
                                        onResendOnboarding={
                                            handleResendOnboarding
                                        }
                                    />
                                ))}
                            </div>
                        )}

                        {pagination.last_page > 1 && (
                            <div className="flex items-center justify-between border-t pt-4 text-sm text-muted-foreground">
                                <span>
                                    Mostrando {pagination.from ?? 0}–
                                    {pagination.to ?? 0} de {pagination.total}{' '}
                                    operadores
                                </span>
                                <div className="flex items-center gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={pagination.current_page <= 1}
                                        onClick={() =>
                                            applyFilters({
                                                page:
                                                    pagination.current_page - 1,
                                            })
                                        }
                                    >
                                        <ChevronLeft className="h-4 w-4" />
                                        Anterior
                                    </Button>
                                    <span>
                                        Página {pagination.current_page} de{' '}
                                        {pagination.last_page}
                                    </span>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={
                                            pagination.current_page >=
                                            pagination.last_page
                                        }
                                        onClick={() =>
                                            applyFilters({
                                                page:
                                                    pagination.current_page + 1,
                                            })
                                        }
                                    >
                                        Siguiente
                                        <ChevronRight className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <RolesManagementTab
                        platformRoles={platformRoles}
                        canManageRoles={canManageRoles}
                        onEditRole={(role) => {
                            setEditingRole(role);
                            setRoleModalOpen(true);
                        }}
                    />
                )}
            </div>

            {createDialogOpen && (
                <OperatorCreateDialog
                    platformRoles={platformRoles}
                    canManageRoles={canManageRoles}
                    actorPermissionSlugs={actorPermissionSlugs}
                    onClose={() => setCreateDialogOpen(false)}
                />
            )}

            {editingRolesOperator && (
                <OperatorRolesDialog
                    operator={editingRolesOperator}
                    platformRoles={platformRoles}
                    canManageRoles={canManageRoles}
                    actorPermissionSlugs={actorPermissionSlugs}
                    onClose={() => setEditingRolesOperator(null)}
                />
            )}

            {actionTarget && (
                <OperatorActionDialog
                    operator={actionTarget.operator}
                    action={actionTarget.action}
                    onClose={() => setActionTarget(null)}
                />
            )}

            {inspectingOperator && (
                <OperatorDetailDialog
                    operator={inspectingOperator}
                    onClose={() => setInspectingOperator(null)}
                />
            )}

            {roleModalOpen && (
                <RoleFormDialog
                    editingRole={editingRole}
                    platformPermissions={platformPermissions}
                    onClose={() => {
                        setRoleModalOpen(false);
                        setEditingRole(null);
                    }}
                />
            )}
        </>
    );
}
