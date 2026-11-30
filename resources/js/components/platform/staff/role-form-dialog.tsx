import { useForm } from '@inertiajs/react';
import { ShieldAlert } from 'lucide-react';
import { type FormEventHandler, useState } from 'react';
import {
    storeRole,
    updateRole,
} from '@/actions/App/Http/Controllers/Platform/PlatformStaffController';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { validatePlatformRole } from './staff-validation';
import {
    type PlatformPermissionItem,
    type PlatformRoleItem,
    TEXTAREA_CLASS,
} from './types';

interface RoleFormDialogProps {
    editingRole: PlatformRoleItem | null;
    platformPermissions: PlatformPermissionItem[];
    onClose: () => void;
}

export function RoleFormDialog({
    editingRole,
    platformPermissions,
    onClose,
}: RoleFormDialogProps) {
    const isEditing = editingRole !== null;
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );

    const form = useForm({
        name: editingRole?.name ?? '',
        slug: editingRole?.slug ?? '',
        description: editingRole?.description ?? '',
        permission_ids: editingRole
            ? editingRole.permissions.map((p) => p.id)
            : ([] as number[]),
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

    const handleSubmit: FormEventHandler = (e) => {
        e.preventDefault();
        const nextErrors = validatePlatformRole({
            name: form.data.name,
            slug: form.data.slug,
            requireSlug: !isEditing,
            permission_ids: form.data.permission_ids,
        });

        if (Object.keys(nextErrors).length > 0) {
            setClientErrors(nextErrors);
            return;
        }

        setClientErrors({});
        form.transform((data) => ({
            ...data,
            name: data.name.trim(),
            slug: data.slug.trim().toLowerCase(),
            description: data.description.trim() || null,
        }));

        if (isEditing && editingRole) {
            form.put(updateRole.url(editingRole.id), {
                preserveScroll: true,
                onSuccess: onClose,
            });
            return;
        }

        form.post(storeRole.url(), {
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
                            {isEditing
                                ? `Editar Rol: ${editingRole?.name}`
                                : 'Crear Rol del Core Administrativo'}
                        </DialogTitle>
                        <DialogDescription>
                            Define el conjunto de permisos centrales permitidos
                            para este perfil operativo.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="role-name">
                                Nombre visible{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="role-name"
                                aria-invalid={Boolean(getError('name'))}
                                value={form.data.name}
                                onChange={(e) => {
                                    clearError('name');
                                    form.setData('name', e.target.value);
                                }}
                                placeholder="Ej. Auditor de Cumplimiento"
                            />
                            <InputError message={getError('name')} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="role-slug">
                                Identificador técnico (slug){' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="role-slug"
                                disabled={isEditing}
                                aria-invalid={Boolean(getError('slug'))}
                                value={form.data.slug}
                                onChange={(e) => {
                                    clearError('slug');
                                    form.setData(
                                        'slug',
                                        e.target.value.toLowerCase(),
                                    );
                                }}
                                placeholder="ej. compliance_auditor"
                                className="font-mono"
                            />
                            <InputError message={getError('slug')} />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="role-description">Descripción</Label>
                        <textarea
                            id="role-description"
                            value={form.data.description}
                            onChange={(e) => {
                                clearError('description');
                                form.setData('description', e.target.value);
                            }}
                            placeholder="Responsabilidades operativas y alcance del rol..."
                            className={TEXTAREA_CLASS}
                        />
                        <InputError message={getError('description')} />
                    </div>

                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <Label>
                                Permisos de Plataforma{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <span className="text-xs text-muted-foreground">
                                {form.data.permission_ids.length}{' '}
                                seleccionado(s)
                            </span>
                        </div>
                        <div className="grid max-h-64 gap-2 overflow-y-auto rounded-lg border p-3 sm:grid-cols-2">
                            {platformPermissions.map((perm) => {
                                const checked =
                                    form.data.permission_ids.includes(perm.id);

                                return (
                                    <label
                                        key={perm.id}
                                        className="flex cursor-pointer items-start gap-2 rounded-md border p-2 hover:bg-muted/40"
                                    >
                                        <Checkbox
                                            id={`perm-${perm.id}`}
                                            checked={checked}
                                            onCheckedChange={(state) => {
                                                clearError('permission_ids');
                                                if (state === true) {
                                                    form.setData(
                                                        'permission_ids',
                                                        [
                                                            ...form.data
                                                                .permission_ids,
                                                            perm.id,
                                                        ],
                                                    );
                                                } else {
                                                    form.setData(
                                                        'permission_ids',
                                                        form.data.permission_ids.filter(
                                                            (id) =>
                                                                id !== perm.id,
                                                        ),
                                                    );
                                                }
                                            }}
                                        />
                                        <div className="space-y-0.5 leading-none">
                                            <div className="text-xs font-medium">
                                                {perm.name}
                                            </div>
                                            <Badge
                                                variant="outline"
                                                className="font-mono text-[10px]"
                                            >
                                                {perm.slug}
                                            </Badge>
                                        </div>
                                    </label>
                                );
                            })}
                        </div>
                        <InputError message={getError('permission_ids')} />
                    </div>

                    {getError('role') && (
                        <Alert variant="destructive">
                            <ShieldAlert className="h-4 w-4" />
                            <AlertTitle>Restricción de rol</AlertTitle>
                            <AlertDescription>
                                {getError('role')}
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
                                : isEditing
                                  ? 'Guardar Cambios'
                                  : 'Crear Rol'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
