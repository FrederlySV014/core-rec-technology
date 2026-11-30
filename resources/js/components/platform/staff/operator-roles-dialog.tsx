import { useForm } from '@inertiajs/react';
import { Lock, ShieldAlert } from 'lucide-react';
import { type FormEventHandler, useMemo, useState } from 'react';
import { updateRoles } from '@/actions/App/Http/Controllers/Platform/PlatformStaffController';
import InputError from '@/components/input-error';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { validateRoleSelection } from './staff-validation';
import { type PlatformRoleItem, type StaffOperatorItem } from './types';

interface OperatorRolesDialogProps {
    operator: StaffOperatorItem;
    platformRoles: PlatformRoleItem[];
    canManageRoles: boolean;
    actorPermissionSlugs: string[];
    onClose: () => void;
}

export function OperatorRolesDialog({
    operator,
    platformRoles,
    canManageRoles,
    actorPermissionSlugs,
    onClose,
}: OperatorRolesDialogProps) {
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );

    const form = useForm({
        role_ids: operator.roles.map((r) => r.id),
    });

    const getError = (field: string): string | undefined => {
        return (
            clientErrors[field] ??
            (form.errors as Record<string, string | undefined>)[field]
        );
    };

    const clearError = (field: string) => {
        form.clearErrors(field as never);
        setClientErrors((prev) => {
            if (!prev[field]) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });
    };

    const isRoleAssignable = (role: PlatformRoleItem): boolean => {
        if (canManageRoles) return true;
        if (role.slug === 'super_admin') return false;
        return role.permissions.every((p) =>
            actorPermissionSlugs.includes(p.slug),
        );
    };

    const selectedPermissionsPreview = useMemo(() => {
        const map = new Map<string, string>();
        for (const role of platformRoles) {
            if (!form.data.role_ids.includes(role.id)) continue;
            for (const perm of role.permissions) {
                map.set(perm.slug, perm.name);
            }
        }
        return Array.from(map.entries());
    }, [platformRoles, form.data.role_ids]);

    const handleSubmit: FormEventHandler = (e) => {
        e.preventDefault();
        const nextErrors = validateRoleSelection(form.data.role_ids);
        if (Object.keys(nextErrors).length > 0) {
            setClientErrors(nextErrors);
            return;
        }

        setClientErrors({});
        form.put(updateRoles.url(operator.id), {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <form noValidate onSubmit={handleSubmit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>
                            Editar Roles de {operator.name}
                        </DialogTitle>
                        <DialogDescription>
                            Modifique los roles asignados a{' '}
                            <strong>{operator.email}</strong>. Se aplican reglas
                            de segregación de funciones y preservación de
                            estado.
                        </DialogDescription>
                    </DialogHeader>

                    {operator.is_platform_suspended && (
                        <Alert className="border-amber-500/40 bg-amber-500/10">
                            <ShieldAlert className="h-4 w-4 text-amber-600" />
                            <AlertTitle>
                                Operador actualmente suspendido
                            </AlertTitle>
                            <AlertDescription>
                                El acceso de este operador permanecerá
                                suspendido tras guardar los nuevos roles. Para
                                habilitarlo nuevamente use la acción
                                «Reactivar».
                            </AlertDescription>
                        </Alert>
                    )}

                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <Label>
                                Roles del Core Administrativo{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <span className="text-xs text-muted-foreground">
                                {form.data.role_ids.length} seleccionado(s)
                            </span>
                        </div>
                        <div className="max-h-60 space-y-2 overflow-y-auto rounded-lg border p-3">
                            {platformRoles.map((role) => {
                                const allowed = isRoleAssignable(role);
                                const checked = form.data.role_ids.includes(
                                    role.id,
                                );

                                return (
                                    <label
                                        key={role.id}
                                        className={`flex items-start gap-2.5 rounded-md border p-2.5 transition-colors ${
                                            allowed
                                                ? 'cursor-pointer hover:bg-muted/40'
                                                : 'cursor-not-allowed bg-muted/30 opacity-60'
                                        }`}
                                    >
                                        <Checkbox
                                            id={`edit-role-${role.id}`}
                                            disabled={!allowed}
                                            checked={checked}
                                            onCheckedChange={(state) => {
                                                clearError('role_ids');
                                                clearError('user');
                                                if (state === true) {
                                                    form.setData('role_ids', [
                                                        ...form.data.role_ids,
                                                        role.id,
                                                    ]);
                                                } else {
                                                    form.setData(
                                                        'role_ids',
                                                        form.data.role_ids.filter(
                                                            (id) =>
                                                                id !== role.id,
                                                        ),
                                                    );
                                                }
                                            }}
                                        />
                                        <div className="flex-1 space-y-1 leading-none">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-xs font-semibold">
                                                    {role.name}
                                                </span>
                                                <Badge
                                                    variant="outline"
                                                    className="font-mono text-[10px]"
                                                >
                                                    {role.slug}
                                                </Badge>
                                                {!allowed && (
                                                    <Badge
                                                        variant="secondary"
                                                        className="gap-1 text-[10px]"
                                                    >
                                                        <Lock className="h-2.5 w-2.5" />
                                                        No delegable
                                                    </Badge>
                                                )}
                                            </div>
                                            {role.description && (
                                                <p className="text-[11px] text-muted-foreground">
                                                    {role.description}
                                                </p>
                                            )}
                                        </div>
                                    </label>
                                );
                            })}
                        </div>
                        <InputError message={getError('role_ids')} />
                    </div>

                    {selectedPermissionsPreview.length > 0 && (
                        <div className="space-y-1.5 rounded-lg border bg-muted/20 p-3">
                            <p className="text-xs font-medium text-muted-foreground">
                                Permisos resultantes (
                                {selectedPermissionsPreview.length}):
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                                {selectedPermissionsPreview.map(
                                    ([slug, permName]) => (
                                        <Badge
                                            key={slug}
                                            variant="secondary"
                                            className="text-[11px]"
                                            title={slug}
                                        >
                                            {permName}
                                        </Badge>
                                    ),
                                )}
                            </div>
                        </div>
                    )}

                    {getError('user') && (
                        <Alert variant="destructive">
                            <ShieldAlert className="h-4 w-4" />
                            <AlertTitle>Operación bloqueada</AlertTitle>
                            <AlertDescription>
                                {getError('user')}
                            </AlertDescription>
                        </Alert>
                    )}

                    <DialogFooter className="border-t pt-3">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            Cancelar
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing
                                ? 'Guardando...'
                                : 'Actualizar Roles'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
