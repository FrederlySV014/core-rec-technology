import { Head, router, setLayoutProps } from '@inertiajs/react';
import {
    AlertTriangle,
    Lock,
    Pencil,
    Plus,
    Search,
    ShieldCheck,
    Trash2,
    Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
    RoleFormDialog,
    type CompanyRoleItem,
    type RolePermissionItem,
} from '@/components/company/roles/role-form-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { workspace } from '@/routes/company';
import {
    destroy as destroyRoleRoute,
    index as rolesIndexRoute,
} from '@/routes/company/roles';

interface RolePagePermissions {
    can_create: boolean;
    can_update: boolean;
    can_delete: boolean;
    is_expired: boolean;
}

interface Props {
    company: {
        name: string;
        slug: string;
    };
    roles: CompanyRoleItem[];
    availablePermissions: RolePermissionItem[];
    permissions?: RolePagePermissions;
}

export default function CompanyRolesIndex({
    company,
    roles,
    availablePermissions,
    permissions = {
        can_create: true,
        can_update: true,
        can_delete: true,
        is_expired: false,
    },
}: Props) {
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingRole, setEditingRole] = useState<CompanyRoleItem | null>(
        null,
    );
    const [deletingRole, setDeletingRole] = useState<CompanyRoleItem | null>(
        null,
    );
    const [busyDelete, setBusyDelete] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    useEffect(() => {
        setLayoutProps({
            breadcrumbs: [
                { title: company.name, href: workspace.url(company.slug) },
                {
                    title: 'Roles y Permisos',
                    href: rolesIndexRoute.url(company.slug),
                },
            ],
        });
    }, [company.name, company.slug]);

    const filteredRoles = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) {
            return roles;
        }
        return roles.filter(
            (r) =>
                r.name.toLowerCase().includes(q) ||
                r.slug.toLowerCase().includes(q) ||
                (r.description ?? '').toLowerCase().includes(q),
        );
    }, [roles, searchQuery]);

    const systemCount = useMemo(
        () => roles.filter((r) => r.is_system).length,
        [roles],
    );
    const customCount = roles.length - systemCount;

    const openCreate = () => {
        setEditingRole(null);
        setDialogOpen(true);
    };

    const openEdit = (role: CompanyRoleItem) => {
        setEditingRole(role);
        setDialogOpen(true);
    };

    const confirmDelete = () => {
        if (!deletingRole) {
            return;
        }

        const target = deletingRole;
        setBusyDelete(true);

        router.delete(
            destroyRoleRoute.url({
                company: company.slug,
                role: target.id,
            }),
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(`Rol "${target.name}" eliminado.`);
                    setDeletingRole(null);
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo eliminar el rol.',
                    );
                },
                onFinish: () => setBusyDelete(false),
            },
        );
    };

    return (
        <>
            <Head title={`Roles - ${company.name}`} />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                <div className="flex flex-col items-start justify-between gap-4 border-b pb-4 sm:flex-row sm:items-center">
                    <div>
                        <div className="flex items-center gap-2">
                            <ShieldCheck className="h-5 w-5 text-primary" />
                            <h1 className="text-2xl font-bold tracking-tight">
                                Roles y Permisos Comerciales
                            </h1>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            Configura perfiles de acceso y permisos granulares
                            dentro de {company.name}.
                        </p>
                    </div>

                    {permissions.can_create && !permissions.is_expired && (
                        <Button onClick={openCreate} className="gap-1.5">
                            <Plus className="h-4 w-4" />
                            Crear Rol Personalizado
                        </Button>
                    )}
                </div>

                {permissions.is_expired && (
                    <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-xs text-destructive">
                        <p className="flex items-center gap-2 text-sm font-semibold">
                            <AlertTriangle className="h-4 w-4" />
                            Licencia Vencida — Gestión de Roles Restringida
                        </p>
                        <p className="mt-0.5">
                            Mientras la licencia esté vencida solo puedes
                            consultar roles existentes; crear, modificar o
                            eliminar roles permanece pausado.
                        </p>
                    </div>
                )}

                {/* Summary Strip & Search */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <Badge variant="secondary" className="px-2.5 py-1">
                            Total: {roles.length}
                        </Badge>
                        <Badge variant="outline" className="px-2.5 py-1">
                            Sistema: {systemCount}
                        </Badge>
                        <Badge variant="outline" className="px-2.5 py-1">
                            Personalizados: {customCount}
                        </Badge>
                    </div>

                    <div className="relative w-full sm:w-72">
                        <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Buscar rol por nombre o slug..."
                            className="pl-9"
                        />
                    </div>
                </div>

                {/* Roles Grid */}
                {filteredRoles.length > 0 ? (
                    <div className="grid gap-4 md:grid-cols-2">
                        {filteredRoles.map((role) => (
                            <Card key={role.id}>
                                <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-3">
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <CardTitle className="text-base font-semibold">
                                                {role.name}
                                            </CardTitle>
                                            {role.is_system ? (
                                                <Badge
                                                    variant="secondary"
                                                    className="gap-1 text-xs"
                                                >
                                                    <Lock className="h-3 w-3" />
                                                    Sistema
                                                </Badge>
                                            ) : (
                                                <Badge
                                                    variant="outline"
                                                    className="text-xs"
                                                >
                                                    Personalizado
                                                </Badge>
                                            )}
                                        </div>
                                        <p className="font-mono text-xs text-muted-foreground">
                                            {role.slug}
                                        </p>
                                        {role.description && (
                                            <p className="pt-1 text-xs text-muted-foreground">
                                                {role.description}
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-1">
                                        <Badge
                                            variant="outline"
                                            className="gap-1 text-xs"
                                            title="Miembros activos o suspendidos con este rol"
                                        >
                                            <Users className="h-3 w-3" />
                                            {role.members_count}
                                        </Badge>

                                        {!role.is_system &&
                                            permissions.can_update &&
                                            !permissions.is_expired && (
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-8 w-8"
                                                    title="Editar rol"
                                                    onClick={() =>
                                                        openEdit(role)
                                                    }
                                                >
                                                    <Pencil className="h-3.5 w-3.5" />
                                                </Button>
                                            )}

                                        {!role.is_system &&
                                            permissions.can_delete &&
                                            !permissions.is_expired && (
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-8 w-8 text-destructive hover:text-destructive"
                                                    disabled={
                                                        role.members_count > 0
                                                    }
                                                    title={
                                                        role.members_count > 0
                                                            ? 'Reasigna los miembros antes de eliminar'
                                                            : 'Eliminar rol'
                                                    }
                                                    onClick={() =>
                                                        setDeletingRole(role)
                                                    }
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            )}
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    <div className="space-y-1.5">
                                        <p className="text-xs font-medium text-muted-foreground">
                                            Permisos ({role.permissions.length}
                                            ):
                                        </p>
                                        <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                                            {role.permissions.map((p) => (
                                                <Badge
                                                    key={p.id}
                                                    variant="secondary"
                                                    className="px-1.5 py-0 text-[11px]"
                                                >
                                                    {p.name}
                                                </Badge>
                                            ))}
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                ) : (
                    <Card>
                        <CardContent className="py-10 text-center text-sm text-muted-foreground">
                            No se encontraron roles para el criterio buscado.
                        </CardContent>
                    </Card>
                )}

                <RoleFormDialog
                    open={dialogOpen}
                    onOpenChange={setDialogOpen}
                    companySlug={company.slug}
                    editingRole={editingRole}
                    availablePermissions={availablePermissions}
                />

                {/* Delete Confirmation Dialog */}
                <Dialog
                    open={deletingRole !== null}
                    onOpenChange={(open) => {
                        if (!open) {
                            setDeletingRole(null);
                        }
                    }}
                >
                    <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>Eliminar Rol Personalizado</DialogTitle>
                            <DialogDescription>
                                ¿Estás seguro de eliminar el rol{' '}
                                <strong>{deletingRole?.name}</strong>? Esta
                                acción no se puede deshacer.
                            </DialogDescription>
                        </DialogHeader>
                        <DialogFooter className="gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setDeletingRole(null)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="button"
                                variant="destructive"
                                disabled={busyDelete}
                                onClick={confirmDelete}
                            >
                                Eliminar Rol
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>
        </>
    );
}
