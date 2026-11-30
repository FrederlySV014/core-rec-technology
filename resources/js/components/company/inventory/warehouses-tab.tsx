import { router } from '@inertiajs/react';
import { CheckCircle2, Edit3, Sparkles, Trash2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { type WarehouseItem } from '@/components/company/inventory/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    defaultMethod as setDefaultWarehouseRoute,
    destroy as destroyWarehouseRoute,
    status as warehouseStatusRoute,
} from '@/routes/company/inventory/warehouses';

interface WarehousesTabProps {
    companySlug: string;
    warehouses: WarehouseItem[];
    canManageWarehouses: boolean;
    isReadOnly: boolean;
    bootstrapping: boolean;
    onOpenEdit: (warehouse: WarehouseItem) => void;
    onOpenCreate: () => void;
    onBootstrapDefault: () => void;
}

export function WarehousesTab({
    companySlug,
    warehouses,
    canManageWarehouses,
    isReadOnly,
    bootstrapping,
    onOpenEdit,
    onOpenCreate,
    onBootstrapDefault,
}: WarehousesTabProps) {
    const [confirmDelete, setConfirmDelete] = useState<WarehouseItem | null>(
        null,
    );
    const [deleting, setDeleting] = useState(false);

    const toggleWarehouseStatus = (w: WarehouseItem) => {
        router.patch(
            warehouseStatusRoute.url([companySlug, w.id]),
            { is_active: !w.is_active },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        !w.is_active
                            ? `Almacén "${w.name}" activado.`
                            : `Almacén "${w.name}" desactivado.`,
                    );
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo actualizar el estado del almacén.',
                    );
                },
            },
        );
    };

    const markAsDefault = (w: WarehouseItem) => {
        router.post(
            setDefaultWarehouseRoute.url([companySlug, w.id]),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        `Almacén "${w.name}" establecido como principal.`,
                    );
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo establecer el almacén principal.',
                    );
                },
            },
        );
    };

    const handleDeleteWarehouse = () => {
        if (!confirmDelete) {
            return;
        }
        setDeleting(true);
        router.delete(destroyWarehouseRoute.url([companySlug, confirmDelete.id]), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success(
                    `Almacén "${confirmDelete.name}" eliminado exitosamente.`,
                );
                setConfirmDelete(null);
            },
            onError: (errors) => {
                toast.error(
                    Object.values(errors)[0] ??
                        'No se pudo eliminar el almacén.',
                );
                setConfirmDelete(null);
            },
            onFinish: () => setDeleting(false),
        });
    };

    return (
        <>
            <div className="rounded-md border bg-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                            <tr>
                                <th className="px-4 py-3">Código</th>
                                <th className="px-4 py-3">
                                    Nombre del Almacén / Sede
                                </th>
                                <th className="px-4 py-3">Dirección Física</th>
                                <th className="px-4 py-3 text-center">
                                    Predeterminado
                                </th>
                                <th className="px-4 py-3 text-center">
                                    Estado
                                </th>
                                <th className="px-4 py-3 text-center">
                                    Acciones
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {warehouses.length > 0 ? (
                                warehouses.map((w) => (
                                    <tr
                                        key={w.id}
                                        className="transition-colors hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3 font-mono font-semibold">
                                            {w.code}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-semibold text-foreground">
                                                {w.name}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {w.stocks_count} productos
                                                vinculados
                                                {w.movements_count !== undefined
                                                    ? ` • ${w.movements_count} movimientos`
                                                    : ''}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-muted-foreground">
                                            {w.address || '—'}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {w.is_default ? (
                                                <Badge className="border-emerald-200 bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/25 dark:text-emerald-300">
                                                    Principal
                                                </Badge>
                                            ) : (
                                                canManageWarehouses &&
                                                !isReadOnly && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() =>
                                                            markAsDefault(w)
                                                        }
                                                        className="h-7 text-xs text-muted-foreground hover:text-foreground"
                                                    >
                                                        Marcar Principal
                                                    </Button>
                                                )
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {w.is_active ? (
                                                <Badge
                                                    variant="outline"
                                                    className="border-emerald-300 bg-emerald-500/10 text-xs text-emerald-600"
                                                >
                                                    Activo
                                                </Badge>
                                            ) : (
                                                <Badge
                                                    variant="secondary"
                                                    className="text-xs"
                                                >
                                                    Inactivo
                                                </Badge>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <div className="flex items-center justify-center gap-1">
                                                {canManageWarehouses &&
                                                    !isReadOnly && (
                                                        <>
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                onClick={() =>
                                                                    onOpenEdit(
                                                                        w,
                                                                    )
                                                                }
                                                                className="h-8 w-8"
                                                                title="Editar almacén"
                                                            >
                                                                <Edit3 className="h-4 w-4" />
                                                            </Button>
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                disabled={
                                                                    w.is_default &&
                                                                    w.is_active
                                                                }
                                                                onClick={() =>
                                                                    toggleWarehouseStatus(
                                                                        w,
                                                                    )
                                                                }
                                                                className="h-8 w-8 text-muted-foreground hover:text-foreground disabled:opacity-40"
                                                                title={
                                                                    w.is_default
                                                                        ? 'El almacén principal no puede desactivarse'
                                                                        : w.is_active
                                                                          ? 'Desactivar sede'
                                                                          : 'Activar sede'
                                                                }
                                                            >
                                                                {w.is_active ? (
                                                                    <XCircle className="h-4 w-4 text-destructive" />
                                                                ) : (
                                                                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                                                )}
                                                            </Button>
                                                            {w.can_delete && (
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    onClick={() =>
                                                                        setConfirmDelete(
                                                                            w,
                                                                        )
                                                                    }
                                                                    className="h-8 w-8 text-destructive"
                                                                    title="Eliminar sede"
                                                                >
                                                                    <Trash2 className="h-4 w-4" />
                                                                </Button>
                                                            )}
                                                        </>
                                                    )}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td
                                        colSpan={6}
                                        className="py-10 text-center text-muted-foreground"
                                    >
                                        <p className="mb-3">
                                            No hay almacenes configurados en la
                                            empresa todavía.
                                        </p>
                                        {canManageWarehouses && !isReadOnly && (
                                            <div className="flex items-center justify-center gap-2">
                                                <Button
                                                    size="sm"
                                                    disabled={bootstrapping}
                                                    onClick={onBootstrapDefault}
                                                    className="gap-1.5"
                                                >
                                                    <Sparkles className="h-4 w-4" />
                                                    Inicializar Almacén
                                                    Principal
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={onOpenCreate}
                                                >
                                                    Crear Manualmente
                                                </Button>
                                            </div>
                                        )}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <Dialog
                open={confirmDelete !== null}
                onOpenChange={(open) => {
                    if (!open && !deleting) {
                        setConfirmDelete(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Eliminar Almacén</DialogTitle>
                        <DialogDescription>
                            ¿Está seguro de eliminar el almacén{' '}
                            <strong className="text-foreground">
                                {confirmDelete?.name} ({confirmDelete?.code})
                            </strong>
                            ? Esta acción no se puede deshacer.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={deleting}
                            onClick={() => setConfirmDelete(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={deleting}
                            onClick={handleDeleteWarehouse}
                        >
                            {deleting ? 'Eliminando...' : 'Eliminar Almacén'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
