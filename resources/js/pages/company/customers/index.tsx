import { Head, Link, router, setLayoutProps } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    Edit3,
    Eye,
    Mail,
    MapPin,
    Phone,
    Plus,
    Search,
    ShoppingBag,
    ShoppingCart,
    Trash2,
    UserCheck,
    Users,
    XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CustomerDetailDialog } from '@/components/company/customers/customer-detail-dialog';
import { CustomerFormDialog } from '@/components/company/customers/customer-form-dialog';
import {
    DEFAULT_CUSTOMER_CURRENCY,
    formatCustomerMoney,
    type CustomerCompany,
    type CustomerFilters,
    type CustomerItem,
    type CustomerPermissions,
    type CustomerStats,
} from '@/components/company/customers/types';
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
    destroy as destroyCustomerRoute,
    index as customersIndexRoute,
    status as customerStatusRoute,
} from '@/routes/company/customers';
import { index as salesIndexRoute } from '@/routes/company/sales';

interface CustomersProps {
    company: CustomerCompany;
    customers: CustomerItem[];
    filters: CustomerFilters;
    stats: CustomerStats;
    permissions: CustomerPermissions;
    is_read_only?: boolean;
}

function docTypeBadge(type: string, label: string) {
    switch (type) {
        case 'dni':
            return (
                <Badge
                    variant="outline"
                    className="border-blue-200 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                >
                    {label}
                </Badge>
            );
        case 'ruc':
            return (
                <Badge
                    variant="outline"
                    className="border-purple-200 bg-purple-500/10 text-purple-700 dark:text-purple-300"
                >
                    {label}
                </Badge>
            );
        case 'ce':
            return (
                <Badge
                    variant="outline"
                    className="border-amber-200 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                >
                    {label}
                </Badge>
            );
        default:
            return <Badge variant="outline">{label}</Badge>;
    }
}

export default function CustomersIndex({
    company,
    customers,
    filters,
    stats,
    permissions,
    is_read_only = false,
}: CustomersProps) {
    const [searchQuery, setSearchQuery] = useState(filters.search || '');
    const [docTypeFilter, setDocTypeFilter] = useState(
        filters.document_type || 'all',
    );
    const [statusFilter, setStatusFilter] = useState(filters.status || 'all');

    const [customerModalOpen, setCustomerModalOpen] = useState(false);
    const [editingCustomer, setEditingCustomer] = useState<CustomerItem | null>(
        null,
    );
    const [detailCustomerId, setDetailCustomerId] = useState<number | null>(
        null,
    );
    const [confirmDelete, setConfirmDelete] = useState<CustomerItem | null>(
        null,
    );
    const [deleting, setDeleting] = useState(false);

    const displayName = company.trade_name || company.legal_name;
    const currency = company.currency ?? DEFAULT_CUSTOMER_CURRENCY;

    useEffect(() => {
        setLayoutProps({
            breadcrumbs: [
                {
                    title: displayName,
                    href: workspace.url(company.slug),
                },
                {
                    title: 'Clientes Comerciales',
                    href: customersIndexRoute.url(company.slug),
                },
            ],
        });
    }, [company.slug, displayName]);

    useEffect(() => {
        setSearchQuery(filters.search || '');
        setDocTypeFilter(filters.document_type || 'all');
        setStatusFilter(filters.status || 'all');
    }, [filters.search, filters.document_type, filters.status]);

    const applyFilters = (
        newSearch?: string,
        newDoc?: string,
        newStatus?: string,
    ) => {
        const queryParams: Record<string, string> = {};
        const q = newSearch !== undefined ? newSearch : searchQuery;
        const d = newDoc !== undefined ? newDoc : docTypeFilter;
        const s = newStatus !== undefined ? newStatus : statusFilter;

        if (q.trim()) {
            queryParams.search = q.trim();
        }
        if (d !== 'all') {
            queryParams.document_type = d;
        }
        if (s !== 'all') {
            queryParams.status = s;
        }

        router.get(customersIndexRoute.url(company.slug), queryParams, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const filteredCustomers = useMemo(() => {
        const needle = searchQuery.trim().toLowerCase();
        return customers.filter((c) => {
            const matchesSearch =
                needle === '' ||
                c.name.toLowerCase().includes(needle) ||
                (c.document_number &&
                    c.document_number.toLowerCase().includes(needle)) ||
                (c.trade_name &&
                    c.trade_name.toLowerCase().includes(needle)) ||
                (c.phone && c.phone.includes(needle)) ||
                (c.email && c.email.toLowerCase().includes(needle));

            if (!matchesSearch) {
                return false;
            }
            if (docTypeFilter !== 'all' && c.document_type !== docTypeFilter) {
                return false;
            }
            if (statusFilter === 'active' && !c.is_active) {
                return false;
            }
            if (statusFilter === 'inactive' && c.is_active) {
                return false;
            }

            return true;
        });
    }, [customers, searchQuery, docTypeFilter, statusFilter]);

    const openCreateCustomer = () => {
        setEditingCustomer(null);
        setCustomerModalOpen(true);
    };

    const openEditCustomer = (c: CustomerItem) => {
        setEditingCustomer(c);
        setCustomerModalOpen(true);
    };

    const toggleStatus = (c: CustomerItem) => {
        router.patch(
            customerStatusRoute.url([company.slug, c.id]),
            { is_active: !c.is_active },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        !c.is_active
                            ? `Cliente "${c.name}" activado.`
                            : `Cliente "${c.name}" desactivado.`,
                    );
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo actualizar el estado del cliente.',
                    );
                },
            },
        );
    };

    const handleDeleteCustomer = () => {
        if (!confirmDelete) {
            return;
        }
        setDeleting(true);
        router.delete(
            destroyCustomerRoute.url([company.slug, confirmDelete.id]),
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        `Cliente "${confirmDelete.name}" eliminado exitosamente.`,
                    );
                    setConfirmDelete(null);
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo eliminar el cliente.',
                    );
                    setConfirmDelete(null);
                },
                onFinish: () => setDeleting(false),
            },
        );
    };

    return (
        <>
            <Head title={`Clientes Comerciales - ${displayName}`} />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Users className="h-5 w-5 text-primary" />
                            <h1 className="text-2xl font-bold tracking-tight">
                                Clientes Comerciales
                            </h1>
                            <Badge
                                variant="outline"
                                className="font-mono text-xs"
                            >
                                {currency.code}
                            </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {company.legal_name} • Directorio de clientes, datos
                            fiscales e historial de compras
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" asChild>
                            <Link
                                href={workspace(company.slug)}
                                className="gap-1.5"
                            >
                                <ArrowLeft className="h-4 w-4" />
                                Espacio Comercial
                            </Link>
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                            <Link
                                href={salesIndexRoute(company.slug)}
                                className="gap-1.5"
                            >
                                <ShoppingCart className="h-4 w-4" />
                                Ventas / POS
                            </Link>
                        </Button>
                        {permissions.can_manage_customers && !is_read_only && (
                            <Button
                                size="sm"
                                onClick={openCreateCustomer}
                                className="gap-1.5"
                            >
                                <Plus className="h-4 w-4" />
                                Nuevo Cliente
                            </Button>
                        )}
                    </div>
                </div>

                {is_read_only && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
                        <p className="flex items-center gap-2 text-sm font-medium">
                            <AlertTriangle className="h-4 w-4" />
                            Modo Solo Lectura (Período de Gracia)
                        </p>
                        <p className="mt-0.5">
                            Puedes consultar clientes y su ficha comercial, pero
                            crear o modificar registros está pausado hasta
                            regularizar la licencia.
                        </p>
                    </div>
                )}

                {/* KPI Metrics */}
                <div className="grid gap-4 sm:grid-cols-3">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Total Clientes Registrados
                            </CardTitle>
                            <Users className="h-4 w-4 text-primary" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {stats.total_customers}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Cartera comercial registrada en la empresa
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Clientes Activos
                            </CardTitle>
                            <UserCheck className="h-4 w-4 text-emerald-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                {stats.active_customers}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Habilitados para emitir comprobantes y
                                cotizaciones
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Clientes con Compras
                            </CardTitle>
                            <ShoppingBag className="h-4 w-4 text-blue-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {stats.with_orders_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Han concretado ventas o notas en el sistema
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Filter Bar */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative max-w-sm flex-1">
                        <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Buscar por nombre, RUC/DNI, teléfono..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    applyFilters(searchQuery);
                                }
                            }}
                            className="pl-8"
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={docTypeFilter}
                            onChange={(e) => {
                                setDocTypeFilter(e.target.value);
                                applyFilters(
                                    undefined,
                                    e.target.value,
                                    undefined,
                                );
                            }}
                            className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                        >
                            <option value="all">Cualquier Documento</option>
                            <option value="dni">DNI</option>
                            <option value="ruc">RUC</option>
                            <option value="ce">Carné de Extranjería</option>
                            <option value="passport">Pasaporte</option>
                            <option value="other">Otro</option>
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(e) => {
                                setStatusFilter(e.target.value);
                                applyFilters(
                                    undefined,
                                    undefined,
                                    e.target.value,
                                );
                            }}
                            className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                        >
                            <option value="all">Todos los Estados</option>
                            <option value="active">Activos</option>
                            <option value="inactive">Inactivos</option>
                        </select>

                        {(searchQuery ||
                            docTypeFilter !== 'all' ||
                            statusFilter !== 'all') && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                    setSearchQuery('');
                                    setDocTypeFilter('all');
                                    setStatusFilter('all');
                                    applyFilters('', 'all', 'all');
                                }}
                                className="h-9"
                            >
                                Limpiar
                            </Button>
                        )}
                    </div>
                </div>

                {/* Customers Table */}
                <div className="rounded-md border bg-card">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                                <tr>
                                    <th className="px-4 py-3">
                                        Cliente / Razón Social
                                    </th>
                                    <th className="px-4 py-3">
                                        Tipo y Documento
                                    </th>
                                    <th className="px-4 py-3">Contacto</th>
                                    <th className="px-4 py-3">Dirección</th>
                                    <th className="px-4 py-3 text-right">
                                        Actividad Comercial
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
                                {filteredCustomers.length > 0 ? (
                                    filteredCustomers.map((c) => (
                                        <tr
                                            key={c.id}
                                            className="transition-colors hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3">
                                                <div className="font-semibold text-foreground">
                                                    {c.name}
                                                </div>
                                                {c.trade_name && (
                                                    <div className="text-xs text-muted-foreground">
                                                        {c.trade_name}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-2">
                                                    {docTypeBadge(
                                                        c.document_type,
                                                        c.document_type_label,
                                                    )}
                                                    <span className="font-mono text-xs font-medium">
                                                        {c.document_number ||
                                                            'Sin Documento'}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="space-y-0.5 px-4 py-3 text-xs text-muted-foreground">
                                                {c.phone && (
                                                    <div className="flex items-center gap-1.5">
                                                        <Phone className="h-3 w-3 text-primary" />
                                                        <span>{c.phone}</span>
                                                    </div>
                                                )}
                                                {c.email && (
                                                    <div className="flex items-center gap-1.5">
                                                        <Mail className="h-3 w-3 text-muted-foreground" />
                                                        <span className="max-w-[180px] truncate">
                                                            {c.email}
                                                        </span>
                                                    </div>
                                                )}
                                                {!c.phone && !c.email && (
                                                    <span>—</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-muted-foreground">
                                                {c.address ? (
                                                    <div
                                                        className="flex max-w-xs items-center gap-1.5 truncate"
                                                        title={c.address}
                                                    >
                                                        <MapPin className="h-3 w-3 shrink-0" />
                                                        <span className="truncate">
                                                            {c.address}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    '—'
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <div className="font-mono text-xs font-semibold">
                                                    {formatCustomerMoney(
                                                        c.total_spent ?? 0,
                                                        currency,
                                                    )}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {c.sales_orders_count}{' '}
                                                    ventas •{' '}
                                                    {c.sales_quotes_count ?? 0}{' '}
                                                    cot. •{' '}
                                                    {c.sales_notes_count ?? 0}{' '}
                                                    notas
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                {c.is_active ? (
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
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={() =>
                                                            setDetailCustomerId(
                                                                c.id,
                                                            )
                                                        }
                                                        className="h-8 w-8"
                                                        title="Ver ficha 360° e historial"
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                    </Button>
                                                    {permissions.can_manage_customers &&
                                                        !is_read_only && (
                                                            <>
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    onClick={() =>
                                                                        openEditCustomer(
                                                                            c,
                                                                        )
                                                                    }
                                                                    className="h-8 w-8"
                                                                    title="Editar cliente"
                                                                >
                                                                    <Edit3 className="h-4 w-4" />
                                                                </Button>
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    onClick={() =>
                                                                        toggleStatus(
                                                                            c,
                                                                        )
                                                                    }
                                                                    className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                                                    title={
                                                                        c.is_active
                                                                            ? 'Desactivar cliente'
                                                                            : 'Activar cliente'
                                                                    }
                                                                >
                                                                    {c.is_active ? (
                                                                        <XCircle className="h-4 w-4 text-destructive" />
                                                                    ) : (
                                                                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                                                    )}
                                                                </Button>
                                                                {c.can_delete && (
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        onClick={() =>
                                                                            setConfirmDelete(
                                                                                c,
                                                                            )
                                                                        }
                                                                        className="h-8 w-8 text-destructive"
                                                                        title="Eliminar cliente"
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
                                            colSpan={7}
                                            className="py-8 text-center text-muted-foreground"
                                        >
                                            No se encontraron clientes
                                            registrados con los filtros
                                            aplicados.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            <CustomerFormDialog
                open={customerModalOpen}
                onOpenChange={setCustomerModalOpen}
                companySlug={company.slug}
                editingCustomer={editingCustomer}
            />

            <CustomerDetailDialog
                customerId={detailCustomerId}
                onClose={() => setDetailCustomerId(null)}
                companySlug={company.slug}
                currency={currency}
            />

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
                        <DialogTitle>Eliminar Cliente</DialogTitle>
                        <DialogDescription>
                            ¿Está seguro de eliminar al cliente{' '}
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
                            onClick={handleDeleteCustomer}
                        >
                            {deleting ? 'Eliminando...' : 'Eliminar Cliente'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
