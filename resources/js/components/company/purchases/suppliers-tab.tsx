import { router } from '@inertiajs/react';
import {
    CheckCircle2,
    Edit3,
    Search,
    Trash2,
    XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { type SupplierItem } from '@/components/company/purchases/types';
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
import { Input } from '@/components/ui/input';
import {
    destroy as destroySupplierRoute,
    status as supplierStatusRoute,
} from '@/routes/company/purchases/suppliers';

interface SuppliersTabProps {
    companySlug: string;
    suppliers: SupplierItem[];
    canManage: boolean;
    isReadOnly: boolean;
    onEdit: (supplier: SupplierItem) => void;
}

export function SuppliersTab({
    companySlug,
    suppliers,
    canManage,
    isReadOnly,
    onEdit,
}: SuppliersTabProps) {
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [confirmDelete, setConfirmDelete] = useState<SupplierItem | null>(
        null,
    );
    const [deleting, setDeleting] = useState(false);

    const filteredSuppliers = useMemo(() => {
        const needle = search.trim().toLowerCase();
        return suppliers.filter((s) => {
            if (statusFilter === 'active' && !s.is_active) {
                return false;
            }
            if (statusFilter === 'inactive' && s.is_active) {
                return false;
            }
            if (!needle) {
                return true;
            }
            return (
                s.name.toLowerCase().includes(needle) ||
                (s.trade_name && s.trade_name.toLowerCase().includes(needle)) ||
                (s.document_number &&
                    s.document_number.toLowerCase().includes(needle)) ||
                (s.contact_name &&
                    s.contact_name.toLowerCase().includes(needle))
            );
        });
    }, [suppliers, search, statusFilter]);

    const toggleStatus = (s: SupplierItem) => {
        router.patch(
            supplierStatusRoute.url([companySlug, s.id]),
            { is_active: !s.is_active },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        !s.is_active
                            ? `Proveedor "${s.name}" activado.`
                            : `Proveedor "${s.name}" desactivado.`,
                    );
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo actualizar el estado del proveedor.',
                    );
                },
            },
        );
    };

    const handleDelete = () => {
        if (!confirmDelete) {
            return;
        }
        setDeleting(true);
        router.delete(destroySupplierRoute.url([companySlug, confirmDelete.id]), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success(
                    `Proveedor "${confirmDelete.name}" eliminado exitosamente.`,
                );
                setConfirmDelete(null);
            },
            onError: (errors) => {
                toast.error(
                    Object.values(errors)[0] ??
                        'No se pudo eliminar el proveedor.',
                );
                setConfirmDelete(null);
            },
            onFinish: () => setDeleting(false),
        });
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative max-w-sm flex-1">
                    <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar proveedor por nombre, RUC o contacto..."
                        className="pl-8"
                    />
                </div>
                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="flex h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                    <option value="all">Todos</option>
                    <option value="active">Activos</option>
                    <option value="inactive">Inactivos</option>
                </select>
            </div>

            <div className="rounded-md border bg-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                            <tr>
                                <th className="px-4 py-3">Documento</th>
                                <th className="px-4 py-3">
                                    Razón Social / Proveedor
                                </th>
                                <th className="px-4 py-3">Contacto</th>
                                <th className="px-4 py-3 text-center">
                                    Crédito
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
                            {filteredSuppliers.length > 0 ? (
                                filteredSuppliers.map((s) => (
                                    <tr
                                        key={s.id}
                                        className="hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3 font-mono text-xs">
                                            {s.document_type_label}{' '}
                                            {s.document_number || '—'}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-semibold">
                                                {s.name}
                                            </div>
                                            {s.trade_name && (
                                                <div className="text-xs text-muted-foreground">
                                                    {s.trade_name}
                                                </div>
                                            )}
                                            <div className="text-[11px] text-muted-foreground">
                                                {s.orders_count ?? 0} OC •{' '}
                                                {s.quotes_count ?? 0}{' '}
                                                cotizaciones
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-xs text-muted-foreground">
                                            <div>{s.contact_name || '—'}</div>
                                            <div>
                                                {s.phone || s.email || ''}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-center text-xs">
                                            {s.payment_terms_days > 0
                                                ? `${s.payment_terms_days} días`
                                                : 'Contado'}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <Badge
                                                variant={
                                                    s.is_active
                                                        ? 'outline'
                                                        : 'secondary'
                                                }
                                            >
                                                {s.is_active
                                                    ? 'Activo'
                                                    : 'Inactivo'}
                                            </Badge>
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {canManage && !isReadOnly && (
                                                <div className="flex items-center justify-center gap-1">
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8"
                                                        onClick={() =>
                                                            onEdit(s)
                                                        }
                                                        title="Editar proveedor"
                                                    >
                                                        <Edit3 className="h-4 w-4" />
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8"
                                                        onClick={() =>
                                                            toggleStatus(s)
                                                        }
                                                        title={
                                                            s.is_active
                                                                ? 'Desactivar proveedor'
                                                                : 'Activar proveedor'
                                                        }
                                                    >
                                                        {s.is_active ? (
                                                            <XCircle className="h-4 w-4 text-destructive" />
                                                        ) : (
                                                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                                        )}
                                                    </Button>
                                                    {s.can_delete && (
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-destructive"
                                                            onClick={() =>
                                                                setConfirmDelete(
                                                                    s,
                                                                )
                                                            }
                                                            title="Eliminar proveedor"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td
                                        colSpan={6}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        No hay proveedores que coincidan con los
                                        filtros aplicados.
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
                        <DialogTitle>Eliminar Proveedor</DialogTitle>
                        <DialogDescription>
                            ¿Está seguro de eliminar al proveedor{' '}
                            <strong className="text-foreground">
                                {confirmDelete?.name}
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
                            onClick={handleDelete}
                        >
                            {deleting ? 'Eliminando...' : 'Eliminar Proveedor'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
