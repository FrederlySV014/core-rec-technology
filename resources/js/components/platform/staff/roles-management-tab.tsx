import { router } from '@inertiajs/react';
import { Lock, PenLine, Shield, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { destroyRole } from '@/actions/App/Http/Controllers/Platform/PlatformStaffController';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import { type PlatformRoleItem } from './types';

interface RolesManagementTabProps {
    platformRoles: PlatformRoleItem[];
    canManageRoles: boolean;
    onEditRole: (role: PlatformRoleItem) => void;
}

export function RolesManagementTab({
    platformRoles,
    canManageRoles,
    onEditRole,
}: RolesManagementTabProps) {
    const [deletingRole, setDeletingRole] = useState<PlatformRoleItem | null>(
        null,
    );
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    const handleConfirmDelete = () => {
        if (!deletingRole) return;
        setDeleting(true);
        setDeleteError(null);

        router.delete(destroyRole.url(deletingRole.id), {
            preserveScroll: true,
            onSuccess: () => {
                setDeletingRole(null);
            },
            onError: (errors) => {
                setDeleteError(
                    errors.role ??
                        'No fue posible eliminar el rol seleccionado.',
                );
            },
            onFinish: () => {
                setDeleting(false);
            },
        });
    };

    return (
        <div className="space-y-4">
            {!canManageRoles && (
                <Alert>
                    <Lock className="h-4 w-4" />
                    <AlertTitle>Consulta de catálogo RBAC</AlertTitle>
                    <AlertDescription>
                        Solo un Superadministrador puede crear, editar o
                        eliminar roles del Core Administrativo.
                    </AlertDescription>
                </Alert>
            )}

            <div className="grid gap-4 md:grid-cols-2">
                {platformRoles.map((role) => (
                    <Card key={role.id}>
                        <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
                            <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <Shield className="h-4 w-4 text-primary" />
                                    <CardTitle className="text-base">
                                        {role.name}
                                    </CardTitle>
                                    {role.is_immutable ? (
                                        <Badge variant="secondary">
                                            Inmutable
                                        </Badge>
                                    ) : role.is_system ? (
                                        <Badge variant="outline">Sistema</Badge>
                                    ) : (
                                        <Badge variant="outline">
                                            Personalizado
                                        </Badge>
                                    )}
                                </div>
                                <CardDescription className="space-y-1">
                                    <span className="block font-mono text-xs">
                                        {role.slug}
                                    </span>
                                    {role.description && (
                                        <span className="block text-xs">
                                            {role.description}
                                        </span>
                                    )}
                                </CardDescription>
                            </div>

                            {canManageRoles && !role.is_immutable && (
                                <div className="flex items-center gap-1.5">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="gap-1"
                                        onClick={() => onEditRole(role)}
                                    >
                                        <PenLine className="h-3.5 w-3.5" />
                                        Editar
                                    </Button>

                                    {!role.is_system && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="text-destructive hover:text-destructive"
                                            disabled={role.users_count > 0}
                                            title={
                                                role.users_count > 0
                                                    ? 'Reasigne los operadores antes de eliminar'
                                                    : 'Eliminar rol personalizado'
                                            }
                                            onClick={() => {
                                                setDeleteError(null);
                                                setDeletingRole(role);
                                            }}
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    )}
                                </div>
                            )}
                        </CardHeader>

                        <CardContent className="space-y-3 pt-0">
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                <Users className="h-3.5 w-3.5" />
                                <span>
                                    {role.users_count} operador(es) asignado(s)
                                </span>
                                <span>•</span>
                                <span>
                                    {role.permissions.length} permiso(s)
                                </span>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                                {role.permissions.map((perm) => (
                                    <Badge
                                        key={perm.id}
                                        variant="secondary"
                                        className="text-[11px]"
                                        title={perm.slug}
                                    >
                                        {perm.name}
                                    </Badge>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {deletingRole && (
                <Dialog
                    open={true}
                    onOpenChange={(open) => !open && setDeletingRole(null)}
                >
                    <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>
                                Eliminar Rol «{deletingRole.name}»
                            </DialogTitle>
                            <DialogDescription>
                                Esta acción eliminará permanentemente el rol
                                personalizado{' '}
                                <span className="font-mono">
                                    {deletingRole.slug}
                                </span>{' '}
                                del catálogo RBAC del Core.
                            </DialogDescription>
                        </DialogHeader>

                        {deleteError && (
                            <Alert variant="destructive">
                                <AlertTitle>No se pudo eliminar</AlertTitle>
                                <AlertDescription>
                                    {deleteError}
                                </AlertDescription>
                            </Alert>
                        )}

                        <DialogFooter>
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
                                disabled={deleting}
                                onClick={handleConfirmDelete}
                            >
                                {deleting ? 'Eliminando...' : 'Eliminar Rol'}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
        </div>
    );
}
