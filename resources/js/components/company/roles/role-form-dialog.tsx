import { useForm } from '@inertiajs/react';
import { Loader2, Lock, Save, Search, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import InputError from '@/components/input-error';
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
import {
    sanitizeGeneralTextInput,
    slugify,
} from '@/lib/fiscal-validation';
import {
    store as storeRoleRoute,
    update as updateRoleRoute,
} from '@/routes/company/roles';

export interface RolePermissionItem {
    id: number;
    name: string;
    slug: string;
    description?: string | null;
    module_slug?: string;
    module_name?: string;
    is_module_enabled?: boolean;
    can_delegate?: boolean;
}

export interface CompanyRoleItem {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    is_system: boolean;
    members_count: number;
    permissions: Array<{
        id: number;
        name: string;
        slug: string;
    }>;
}

interface RoleFormDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companySlug: string;
    editingRole: CompanyRoleItem | null;
    availablePermissions: RolePermissionItem[];
}

type RoleFormState = {
    name: string;
    slug: string;
    description: string;
    permission_ids: number[];
    permissions?: string;
    license?: string;
    role?: string;
};

export function RoleFormDialog({
    open,
    onOpenChange,
    companySlug,
    editingRole,
    availablePermissions,
}: RoleFormDialogProps) {
    const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
    const [permSearch, setPermSearch] = useState('');

    const form = useForm<RoleFormState>({
        name: '',
        slug: '',
        description: '',
        permission_ids: [],
    });

    useEffect(() => {
        if (!open) {
            return;
        }

        setPermSearch('');
        setSlugManuallyEdited(editingRole !== null);
        form.clearErrors();

        if (editingRole) {
            form.setData({
                name: editingRole.name,
                slug: editingRole.slug,
                description: editingRole.description ?? '',
                permission_ids: editingRole.permissions.map((p) => p.id),
            });
        } else {
            form.setData({
                name: '',
                slug: '',
                description: '',
                permission_ids: [],
            });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, editingRole?.id]);

    const filteredPermissions = useMemo(() => {
        const q = permSearch.trim().toLowerCase();
        if (!q) {
            return availablePermissions;
        }
        return availablePermissions.filter(
            (p) =>
                p.name.toLowerCase().includes(q) ||
                p.slug.toLowerCase().includes(q) ||
                (p.module_name ?? '').toLowerCase().includes(q),
        );
    }, [availablePermissions, permSearch]);

    const permissionsByModule = useMemo(() => {
        return filteredPermissions.reduce<Record<string, RolePermissionItem[]>>(
            (acc, perm) => {
                const mod = perm.module_name || 'Núcleo Comercial';
                if (!acc[mod]) {
                    acc[mod] = [];
                }
                acc[mod].push(perm);
                return acc;
            },
            {},
        );
    }, [filteredPermissions]);

    const handleNameChange = (value: string) => {
        const cleaned = sanitizeGeneralTextInput(value);
        if (!editingRole && !slugManuallyEdited) {
            form.setData((prev) => ({
                ...prev,
                name: cleaned,
                slug: slugify(cleaned).replaceAll('-', '_').slice(0, 50),
            }));
            return;
        }
        form.setData('name', cleaned);
    };

    const togglePermission = (permId: number, checked: boolean) => {
        if (checked) {
            if (!form.data.permission_ids.includes(permId)) {
                form.setData('permission_ids', [
                    ...form.data.permission_ids,
                    permId,
                ]);
            }
        } else {
            form.setData(
                'permission_ids',
                form.data.permission_ids.filter((id) => id !== permId),
            );
        }
    };

    const selectAllInModule = (perms: RolePermissionItem[]) => {
        const delegableIds = perms
            .filter(
                (p) =>
                    p.can_delegate !== false && p.is_module_enabled !== false,
            )
            .map((p) => p.id);
        const merged = Array.from(
            new Set([...form.data.permission_ids, ...delegableIds]),
        );
        form.setData('permission_ids', merged);
    };

    const clearAllInModule = (perms: RolePermissionItem[]) => {
        const idsToRemove = new Set(perms.map((p) => p.id));
        form.setData(
            'permission_ids',
            form.data.permission_ids.filter((id) => !idsToRemove.has(id)),
        );
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();

        const options = {
            preserveScroll: true,
            onSuccess: () => {
                toast.success(
                    editingRole
                        ? 'Rol actualizado exitosamente.'
                        : 'Rol personalizado creado exitosamente.',
                );
                onOpenChange(false);
            },
            onError: (errors: Record<string, string>) => {
                const msg =
                    errors.permissions ??
                    errors.license ??
                    errors.role ??
                    'Revisa los errores del formulario.';
                toast.error(msg);
            },
        };

        if (editingRole) {
            form.put(
                updateRoleRoute.url({
                    company: companySlug,
                    role: editingRole.id,
                }),
                options,
            );
            return;
        }

        form.post(storeRoleRoute.url(companySlug), options);
    };

    const serverBannerError =
        form.errors.permissions ?? form.errors.license ?? form.errors.role;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
                <form onSubmit={handleSubmit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <ShieldCheck className="h-5 w-5 text-primary" />
                            {editingRole
                                ? `Editar Rol: ${editingRole.name}`
                                : 'Nuevo Rol Personalizado'}
                        </DialogTitle>
                        <DialogDescription>
                            Define los permisos granulares dentro del alcance
                            de tu licencia comercial.
                        </DialogDescription>
                    </DialogHeader>

                    {serverBannerError && (
                        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                            {serverBannerError}
                        </div>
                    )}

                    <div
                        className={`grid gap-4 ${editingRole ? 'grid-cols-1' : 'sm:grid-cols-2'}`}
                    >
                        <div className="space-y-1.5">
                            <Label htmlFor="role-name">
                                Nombre del rol{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="role-name"
                                value={form.data.name}
                                onChange={(e) =>
                                    handleNameChange(e.target.value)
                                }
                                placeholder="Ej. Jefe de Almacén"
                                maxLength={100}
                                required
                            />
                            <InputError message={form.errors.name} />
                        </div>

                        {!editingRole && (
                            <div className="space-y-1.5">
                                <Label htmlFor="role-slug">
                                    Identificador (slug){' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="role-slug"
                                    value={form.data.slug}
                                    onChange={(e) => {
                                        setSlugManuallyEdited(true);
                                        form.setData(
                                            'slug',
                                            e.target.value
                                                .toLowerCase()
                                                .replace(/[^a-z0-9_-]/g, ''),
                                        );
                                    }}
                                    placeholder="ej. jefe_almacen"
                                    maxLength={50}
                                    required
                                />
                                <InputError message={form.errors.slug} />
                            </div>
                        )}
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="role-desc">
                            Descripción (opcional)
                        </Label>
                        <Input
                            id="role-desc"
                            value={form.data.description}
                            onChange={(e) =>
                                form.setData(
                                    'description',
                                    sanitizeGeneralTextInput(e.target.value),
                                )
                            }
                            placeholder="Responsabilidades operativas del perfil"
                            maxLength={255}
                        />
                        <InputError message={form.errors.description} />
                    </div>

                    <div className="space-y-2.5 pt-1">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <Label>
                                Matriz de Permisos (
                                {form.data.permission_ids.length} seleccionados)
                            </Label>
                            <div className="relative w-full sm:w-64">
                                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground" />
                                <Input
                                    value={permSearch}
                                    onChange={(e) =>
                                        setPermSearch(e.target.value)
                                    }
                                    placeholder="Filtrar permisos o módulos..."
                                    className="h-8 pl-8 text-xs"
                                />
                            </div>
                        </div>

                        <div className="max-h-72 space-y-4 overflow-y-auto rounded-md border p-3">
                            {Object.entries(permissionsByModule).length > 0 ? (
                                Object.entries(permissionsByModule).map(
                                    ([moduleName, perms]) => {
                                        const isModuleDisabled = perms.every(
                                            (p) =>
                                                p.is_module_enabled === false,
                                        );

                                        return (
                                            <div
                                                key={moduleName}
                                                className="space-y-2 border-b pb-3 last:border-b-0 last:pb-0"
                                            >
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2">
                                                        <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                                                            {moduleName}
                                                        </p>
                                                        {isModuleDisabled && (
                                                            <Badge
                                                                variant="outline"
                                                                className="text-[10px] text-muted-foreground"
                                                            >
                                                                Módulo no
                                                                licenciado
                                                            </Badge>
                                                        )}
                                                    </div>

                                                    <div className="flex items-center gap-1">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            className="h-6 px-2 text-[11px]"
                                                            disabled={
                                                                isModuleDisabled
                                                            }
                                                            onClick={() =>
                                                                selectAllInModule(
                                                                    perms,
                                                                )
                                                            }
                                                        >
                                                            Todos
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            className="h-6 px-2 text-[11px]"
                                                            onClick={() =>
                                                                clearAllInModule(
                                                                    perms,
                                                                )
                                                            }
                                                        >
                                                            Ninguno
                                                        </Button>
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-1 gap-2 pl-1 sm:grid-cols-2">
                                                    {perms.map((p) => {
                                                        const isChecked =
                                                            form.data.permission_ids.includes(
                                                                p.id,
                                                            );
                                                        const cannotDelegate =
                                                            p.can_delegate ===
                                                            false;
                                                        const disabled =
                                                            cannotDelegate &&
                                                            !isChecked;

                                                        return (
                                                            <div
                                                                key={p.id}
                                                                className={`flex items-start space-x-2 rounded p-1.5 ${
                                                                    disabled
                                                                        ? 'opacity-60'
                                                                        : 'hover:bg-muted/40'
                                                                }`}
                                                            >
                                                                <Checkbox
                                                                    id={`perm-${p.id}`}
                                                                    checked={
                                                                        isChecked
                                                                    }
                                                                    disabled={
                                                                        disabled
                                                                    }
                                                                    onCheckedChange={(
                                                                        checked,
                                                                    ) =>
                                                                        togglePermission(
                                                                            p.id,
                                                                            Boolean(
                                                                                checked,
                                                                            ),
                                                                        )
                                                                    }
                                                                />
                                                                <div className="grid gap-0.5 leading-none">
                                                                    <label
                                                                        htmlFor={`perm-${p.id}`}
                                                                        className="flex cursor-pointer items-center gap-1 text-xs font-medium"
                                                                    >
                                                                        <span>
                                                                            {
                                                                                p.name
                                                                            }
                                                                        </span>
                                                                        {cannotDelegate && (
                                                                            <Lock
                                                                                className="h-3 w-3 text-muted-foreground"
                                                                                aria-label="Fuera de tu alcance de delegación"
                                                                            />
                                                                        )}
                                                                    </label>
                                                                    <p className="font-mono text-[10px] text-muted-foreground">
                                                                        {p.slug}
                                                                    </p>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        );
                                    },
                                )
                            ) : (
                                <p className="py-4 text-center text-xs text-muted-foreground">
                                    No hay permisos que coincidan con &quot;
                                    {permSearch}&quot;.
                                </p>
                            )}
                        </div>
                        <InputError message={form.errors.permission_ids} />
                    </div>

                    <DialogFooter className="gap-2 pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            disabled={form.processing}
                            className="gap-1.5"
                        >
                            {form.processing ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Save className="h-4 w-4" />
                            )}
                            {editingRole ? 'Guardar Cambios' : 'Guardar Rol'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
