import { useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    Boxes,
    Edit2,
    GitBranch,
    Layers,
    Lock,
    Search,
} from 'lucide-react';
import { type FormEventHandler, useMemo, useState } from 'react';
import PlatformLicenseController from '@/actions/App/Http/Controllers/Platform/PlatformLicenseController';
import InputError from '@/components/input-error';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { sanitizeGeneralTextInput } from '@/lib/fiscal-validation';
import {
    sanitizeModuleNameInput,
    sanitizeNotesInput,
} from './license-validation';
import {
    type ModuleCatalogItem,
    type PlatformLicensesPermissions,
    SELECT_CLASS,
    TEXTAREA_CLASS,
} from './types';

interface ModulesCatalogTabProps {
    modulesCatalog: ModuleCatalogItem[];
    can: PlatformLicensesPermissions;
}

export function ModulesCatalogTab({
    modulesCatalog,
    can,
}: ModulesCatalogTabProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<
        'all' | 'active' | 'inactive' | 'core'
    >('all');

    const [togglingModule, setTogglingModule] =
        useState<ModuleCatalogItem | null>(null);
    const [editingModule, setEditingModule] =
        useState<ModuleCatalogItem | null>(null);
    const [editClientErrors, setEditClientErrors] = useState<
        Record<string, string>
    >({});

    const toggleForm = useForm<{
        status: 'active' | 'inactive';
        reason: string;
    }>({
        status: 'inactive',
        reason: '',
    });

    const editForm = useForm<{
        name: string;
        description: string;
    }>({
        name: '',
        description: '',
    });

    const filteredModules = useMemo(() => {
        return modulesCatalog.filter((mod) => {
            if (statusFilter === 'active' && mod.status !== 'active') {
                return false;
            }
            if (statusFilter === 'inactive' && mod.status !== 'inactive') {
                return false;
            }
            if (statusFilter === 'core' && !mod.is_core) {
                return false;
            }
            if (searchQuery.trim() !== '') {
                const q = searchQuery.toLowerCase();
                const matches =
                    mod.name.toLowerCase().includes(q) ||
                    mod.slug.toLowerCase().includes(q) ||
                    (mod.description &&
                        mod.description.toLowerCase().includes(q));
                if (!matches) return false;
            }
            return true;
        });
    }, [modulesCatalog, searchQuery, statusFilter]);

    const openToggleModal = (mod: ModuleCatalogItem) => {
        const nextStatus = mod.status === 'active' ? 'inactive' : 'active';
        toggleForm.clearErrors();
        toggleForm.setData({
            status: nextStatus,
            reason: '',
        });
        setTogglingModule(mod);
    };

    const openEditModal = (mod: ModuleCatalogItem) => {
        setEditClientErrors({});
        editForm.clearErrors();
        editForm.setData({
            name: mod.name,
            description: mod.description ?? '',
        });
        setEditingModule(mod);
    };

    const submitToggle: FormEventHandler = (e) => {
        e.preventDefault();
        if (!togglingModule) return;

        toggleForm.patch(
            PlatformLicenseController.updateModuleStatus.url(togglingModule.id),
            {
                preserveScroll: true,
                onSuccess: () => setTogglingModule(null),
            },
        );
    };

    const submitEdit: FormEventHandler = (e) => {
        e.preventDefault();
        if (!editingModule) return;

        const nextErrors: Record<string, string> = {};
        const trimmedName = editForm.data.name.trim();
        if (trimmedName.length < 2) {
            nextErrors.name =
                'El nombre visible del módulo debe tener al menos 2 caracteres.';
        } else if (!/[\p{L}\p{N}]/u.test(trimmedName)) {
            nextErrors.name =
                'El nombre debe contener caracteres alfanuméricos válidos.';
        }

        if (Object.keys(nextErrors).length > 0) {
            setEditClientErrors(nextErrors);
            return;
        }

        setEditClientErrors({});
        editForm.put(
            PlatformLicenseController.updateModule.url(editingModule.id),
            {
                preserveScroll: true,
                onSuccess: () => setEditingModule(null),
            },
        );
    };

    return (
        <div className="space-y-4">
            {/* Search & Filter */}
            <Card>
                <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1">
                        <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                        <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Buscar módulo por nombre, slug técnico o descripción..."
                            className="pl-9"
                        />
                    </div>
                    <div className="w-full sm:w-56">
                        <select
                            aria-label="Filtrar módulos por estado"
                            value={statusFilter}
                            onChange={(e) =>
                                setStatusFilter(
                                    e.target.value as
                                        | 'all'
                                        | 'active'
                                        | 'inactive'
                                        | 'core',
                                )
                            }
                            className={SELECT_CLASS}
                        >
                            <option value="all">Todos los módulos</option>
                            <option value="active">Activos en catálogo</option>
                            <option value="inactive">Inactivos</option>
                            <option value="core">Solo Core obligatorio</option>
                        </select>
                    </div>
                </CardContent>
            </Card>

            {filteredModules.length === 0 ? (
                <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                        <Boxes className="mb-3 h-10 w-10 text-muted-foreground" />
                        <p className="text-base font-medium">
                            No se encontraron módulos en el catálogo
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-4 md:grid-cols-2">
                    {filteredModules.map((mod) => {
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
                                                                    key={d.id}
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
                                                {mod.dependents.length === 0 ? (
                                                    <div className="text-muted-foreground">
                                                        Ningún módulo
                                                    </div>
                                                ) : (
                                                    <div className="mt-1 flex flex-wrap gap-1">
                                                        {mod.dependents.map(
                                                            (d) => (
                                                                <Badge
                                                                    key={d.id}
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
                                                Permisos Comerciales Gobernados
                                                ({mod.permissions.length})
                                            </div>
                                            <div className="flex flex-wrap gap-1">
                                                {mod.permissions.map((p) => (
                                                    <Badge
                                                        key={p.id}
                                                        variant="secondary"
                                                        className="text-[11px] font-normal"
                                                    >
                                                        {p.name} (
                                                        <code>{p.slug}</code>)
                                                    </Badge>
                                                ))}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                                        <span className="text-muted-foreground">
                                            <strong className="text-foreground">
                                                {mod.active_licenses_count}
                                            </strong>{' '}
                                            activas ·{' '}
                                            <strong className="text-foreground">
                                                {mod.licenses_count}
                                            </strong>{' '}
                                            históricas
                                        </span>

                                        {can.manage_modules && (
                                            <div className="flex items-center gap-2">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() =>
                                                        openEditModal(mod)
                                                    }
                                                >
                                                    <Edit2 className="mr-1.5 h-3.5 w-3.5" />
                                                    Editar
                                                </Button>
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
                                                        openToggleModal(mod)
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
                                            </div>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            )}

            {/* Toggle Module Status Confirmation Dialog */}
            <Dialog
                open={togglingModule !== null}
                onOpenChange={(open) => !open && setTogglingModule(null)}
            >
                <DialogContent className="sm:max-w-lg">
                    <form
                        noValidate
                        onSubmit={submitToggle}
                        className="space-y-4"
                    >
                        <DialogHeader>
                            <DialogTitle>
                                {togglingModule?.status === 'active'
                                    ? 'Desactivar Módulo del Catálogo SaaS'
                                    : 'Activar Módulo en el Catálogo SaaS'}
                            </DialogTitle>
                            <DialogDescription>
                                Módulo: <strong>{togglingModule?.name}</strong>{' '}
                                (<code>{togglingModule?.slug}</code>)
                            </DialogDescription>
                        </DialogHeader>

                        {togglingModule?.status === 'active' && (
                            <Alert className="border-amber-500/40 bg-amber-500/10">
                                <AlertTriangle className="h-4 w-4 text-amber-600" />
                                <AlertTitle>
                                    Impacto Global en Tenants
                                </AlertTitle>
                                <AlertDescription>
                                    Desactivar este módulo impedirá emitir
                                    nuevas licencias con él y suspenderá su
                                    resolución efectiva en las{' '}
                                    <strong>
                                        {togglingModule.active_licenses_count}
                                    </strong>{' '}
                                    licencias activas que lo incluyen.
                                </AlertDescription>
                            </Alert>
                        )}

                        <InputError message={toggleForm.errors.status} />

                        <div className="space-y-1.5">
                            <Label htmlFor="module-status-reason">
                                Motivo de auditoría (Opcional)
                            </Label>
                            <textarea
                                id="module-status-reason"
                                rows={2}
                                maxLength={500}
                                value={toggleForm.data.reason}
                                onChange={(e) =>
                                    toggleForm.setData(
                                        'reason',
                                        sanitizeGeneralTextInput(
                                            e.target.value,
                                        ),
                                    )
                                }
                                placeholder="Ej. Ventana de mantenimiento comercial o habilitación de nuevo módulo..."
                                className={TEXTAREA_CLASS}
                            />
                            <InputError message={toggleForm.errors.reason} />
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setTogglingModule(null)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                variant={
                                    togglingModule?.status === 'active'
                                        ? 'destructive'
                                        : 'default'
                                }
                                disabled={toggleForm.processing}
                            >
                                {togglingModule?.status === 'active'
                                    ? 'Confirmar Desactivación'
                                    : 'Activar Módulo'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Edit Module Commercial Metadata Dialog */}
            <Dialog
                open={editingModule !== null}
                onOpenChange={(open) => !open && setEditingModule(null)}
            >
                <DialogContent className="sm:max-w-lg">
                    <form
                        noValidate
                        onSubmit={submitEdit}
                        className="space-y-4"
                    >
                        <DialogHeader>
                            <DialogTitle>
                                Editar Ficha Comercial del Módulo
                            </DialogTitle>
                            <DialogDescription>
                                Slug técnico inmutable:{' '}
                                <code className="rounded bg-muted px-1.5 py-0.5 font-semibold">
                                    {editingModule?.slug}
                                </code>
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="edit-module-name">
                                    Nombre Comercial{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="edit-module-name"
                                    maxLength={100}
                                    aria-invalid={Boolean(
                                        editClientErrors.name ??
                                        editForm.errors.name,
                                    )}
                                    value={editForm.data.name}
                                    onChange={(e) => {
                                        setEditClientErrors({});
                                        editForm.clearErrors('name');
                                        editForm.setData(
                                            'name',
                                            sanitizeModuleNameInput(
                                                e.target.value,
                                            ),
                                        );
                                    }}
                                />
                                <InputError
                                    message={
                                        editClientErrors.name ??
                                        editForm.errors.name
                                    }
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="edit-module-description">
                                    Descripción Funcional
                                </Label>
                                <textarea
                                    id="edit-module-description"
                                    rows={3}
                                    maxLength={500}
                                    aria-invalid={Boolean(
                                        editForm.errors.description,
                                    )}
                                    value={editForm.data.description}
                                    onChange={(e) => {
                                        editForm.clearErrors('description');
                                        editForm.setData(
                                            'description',
                                            sanitizeNotesInput(
                                                e.target.value,
                                            ).slice(0, 500),
                                        );
                                    }}
                                    className={TEXTAREA_CLASS}
                                />
                                <InputError
                                    message={editForm.errors.description}
                                />
                            </div>
                        </div>

                        <DialogFooter className="flex flex-col-reverse gap-3 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs text-muted-foreground">
                                <span className="text-destructive">*</span>{' '}
                                Campos obligatorios
                            </p>
                            <div className="flex items-center justify-end gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setEditingModule(null)}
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
                            </div>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
