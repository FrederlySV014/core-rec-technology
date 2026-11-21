import { Head, router, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import InputError from '@/components/input-error';
import {
    UserCheck,
    Users,
    ShoppingBag,
    Search,
    Plus,
    Building2,
    ArrowLeft,
    CheckCircle2,
    XCircle,
    Edit3,
    Trash2,
    Phone,
    Mail,
    MapPin,
} from 'lucide-react';
import { useState, useMemo, type FormEventHandler } from 'react';

interface CustomerItem {
    id: number;
    document_type: string;
    document_type_label: string;
    document_number: string | null;
    name: string;
    trade_name: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    is_active: boolean;
    sales_orders_count: number;
    created_at?: string;
}

interface CustomersProps {
    company: {
        legal_name: string;
        trade_name: string | null;
        slug: string;
    };
    customers: CustomerItem[];
    filters: {
        search: string;
        document_type: string | null;
        status: string;
    };
    stats: {
        total_customers: number;
        active_customers: number;
        with_orders_count: number;
    };
    permissions: {
        can_manage_customers: boolean;
    };
    is_read_only?: boolean;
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

    // Dialog state
    const [customerModalOpen, setCustomerModalOpen] = useState(false);
    const [editingCustomer, setEditingCustomer] = useState<CustomerItem | null>(
        null,
    );

    const customerForm = useForm({
        document_type: 'dni',
        document_number: '',
        name: '',
        trade_name: '',
        email: '',
        phone: '',
        address: '',
        is_active: true,
    });

    const applyFilters = (
        newSearch?: string,
        newDoc?: string,
        newStatus?: string,
    ) => {
        const queryParams: Record<string, string> = {};
        const q = newSearch !== undefined ? newSearch : searchQuery;
        const d = newDoc !== undefined ? newDoc : docTypeFilter;
        const s = newStatus !== undefined ? newStatus : statusFilter;

        if (q.trim()) queryParams.search = q.trim();
        if (d !== 'all') queryParams.document_type = d;
        if (s !== 'all') queryParams.status = s;

        router.get(`/app/${company.slug}/customers`, queryParams, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const filteredCustomers = useMemo(() => {
        return customers.filter((c) => {
            const matchesSearch =
                searchQuery === '' ||
                c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                (c.document_number &&
                    c.document_number
                        .toLowerCase()
                        .includes(searchQuery.toLowerCase())) ||
                (c.trade_name &&
                    c.trade_name
                        .toLowerCase()
                        .includes(searchQuery.toLowerCase())) ||
                (c.phone && c.phone.includes(searchQuery)) ||
                (c.email &&
                    c.email.toLowerCase().includes(searchQuery.toLowerCase()));

            if (!matchesSearch) return false;

            if (docTypeFilter !== 'all' && c.document_type !== docTypeFilter) {
                return false;
            }

            if (statusFilter === 'active' && !c.is_active) return false;
            if (statusFilter === 'inactive' && c.is_active) return false;

            return true;
        });
    }, [customers, searchQuery, docTypeFilter, statusFilter]);

    const openCreateCustomer = () => {
        setEditingCustomer(null);
        customerForm.setData({
            document_type: 'dni',
            document_number: '',
            name: '',
            trade_name: '',
            email: '',
            phone: '',
            address: '',
            is_active: true,
        });
        customerForm.clearErrors();
        setCustomerModalOpen(true);
    };

    const openEditCustomer = (c: CustomerItem) => {
        setEditingCustomer(c);
        customerForm.setData({
            document_type: c.document_type,
            document_number: c.document_number || '',
            name: c.name,
            trade_name: c.trade_name || '',
            email: c.email || '',
            phone: c.phone || '',
            address: c.address || '',
            is_active: c.is_active,
        });
        customerForm.clearErrors();
        setCustomerModalOpen(true);
    };

    const submitCustomer: FormEventHandler = (e) => {
        e.preventDefault();
        if (editingCustomer) {
            customerForm.put(
                `/app/${company.slug}/customers/${editingCustomer.id}`,
                {
                    preserveScroll: true,
                    onSuccess: () => setCustomerModalOpen(false),
                },
            );
        } else {
            customerForm.post(`/app/${company.slug}/customers`, {
                preserveScroll: true,
                onSuccess: () => setCustomerModalOpen(false),
            });
        }
    };

    const toggleStatus = (c: CustomerItem) => {
        router.patch(
            `/app/${company.slug}/customers/${c.id}/status`,
            { is_active: !c.is_active },
            { preserveScroll: true },
        );
    };

    const deleteCustomer = (c: CustomerItem) => {
        if (confirm(`¿Está seguro de eliminar el cliente "${c.name}"?`)) {
            router.delete(`/app/${company.slug}/customers/${c.id}`, {
                preserveScroll: true,
            });
        }
    };

    const docTypeBadge = (type: string, label: string) => {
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
    };

    return (
        <>
            <Head title={`Clientes Comerciales - ${company.legal_name}`} />

            <div className="flex flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => router.visit(`/app/${company.slug}`)}
                            title="Volver al espacio comercial"
                        >
                            <ArrowLeft className="h-5 w-5" />
                        </Button>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-2xl font-bold tracking-tight">
                                    Clientes Comerciales
                                </h1>
                                <Badge
                                    variant="outline"
                                    className="font-mono text-xs"
                                >
                                    Gestión Comercial
                                </Badge>
                                {is_read_only && (
                                    <Badge
                                        variant="destructive"
                                        className="text-xs"
                                    >
                                        Solo Lectura
                                    </Badge>
                                )}
                            </div>
                            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                                <Building2 className="h-3.5 w-3.5" />
                                {company.legal_name} • {company.slug}
                            </p>
                        </div>
                    </div>

                    {permissions.can_manage_customers && !is_read_only && (
                        <Button
                            onClick={openCreateCustomer}
                            className="gap-1.5"
                        >
                            <Plus className="h-4 w-4" />
                            Nuevo Cliente
                        </Button>
                    )}
                </div>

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
                                Cartera comercial activa en la empresa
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
                                Han concretado al menos una orden en el sistema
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
                                if (e.key === 'Enter')
                                    applyFilters(searchQuery);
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
                                    <th className="px-4 py-3 text-center">
                                        Compras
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
                                            <td className="px-4 py-3 text-center">
                                                <Badge
                                                    variant="secondary"
                                                    className="font-mono text-xs"
                                                >
                                                    {c.sales_orders_count}{' '}
                                                    ventas
                                                </Badge>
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
                                                                {c.sales_orders_count ===
                                                                    0 && (
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        onClick={() =>
                                                                            deleteCustomer(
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

            {/* Modal: Crear / Editar Cliente */}
            <Dialog
                open={customerModalOpen}
                onOpenChange={setCustomerModalOpen}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {editingCustomer
                                ? 'Editar Cliente Comercial'
                                : 'Registrar Nuevo Cliente'}
                        </DialogTitle>
                        <DialogDescription>
                            Complete la información fiscal y de contacto del
                            cliente comercial.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={submitCustomer} className="space-y-4">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="doc_type">
                                    Tipo de Documento *
                                </Label>
                                <select
                                    id="doc_type"
                                    value={customerForm.data.document_type}
                                    onChange={(e) =>
                                        customerForm.setData(
                                            'document_type',
                                            e.target.value,
                                        )
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                                >
                                    <option value="dni">
                                        DNI (Persona Natural)
                                    </option>
                                    <option value="ruc">
                                        RUC (Persona Jurídica)
                                    </option>
                                    <option value="ce">
                                        Carné de Extranjería
                                    </option>
                                    <option value="passport">Pasaporte</option>
                                    <option value="other">
                                        Otro Documento
                                    </option>
                                </select>
                                <InputError
                                    message={customerForm.errors.document_type}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="doc_number">
                                    Número de Documento
                                </Label>
                                <Input
                                    id="doc_number"
                                    value={customerForm.data.document_number}
                                    onChange={(e) =>
                                        customerForm.setData(
                                            'document_number',
                                            e.target.value.trim(),
                                        )
                                    }
                                    placeholder="Ej. 20601234567"
                                />
                                <InputError
                                    message={
                                        customerForm.errors.document_number
                                    }
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="cust_name">
                                Razón Social o Nombre Completo *
                            </Label>
                            <Input
                                id="cust_name"
                                value={customerForm.data.name}
                                onChange={(e) =>
                                    customerForm.setData('name', e.target.value)
                                }
                                placeholder="Ej. Corporación Tecnológica SAC"
                            />
                            <InputError message={customerForm.errors.name} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="cust_trade_name">
                                Nombre Comercial (Opcional)
                            </Label>
                            <Input
                                id="cust_trade_name"
                                value={customerForm.data.trade_name}
                                onChange={(e) =>
                                    customerForm.setData(
                                        'trade_name',
                                        e.target.value,
                                    )
                                }
                                placeholder="Ej. Tienda Central"
                            />
                            <InputError
                                message={customerForm.errors.trade_name}
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="cust_phone">
                                    Teléfono / Celular
                                </Label>
                                <Input
                                    id="cust_phone"
                                    value={customerForm.data.phone}
                                    onChange={(e) =>
                                        customerForm.setData(
                                            'phone',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Ej. 987654321"
                                />
                                <InputError
                                    message={customerForm.errors.phone}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="cust_email">
                                    Correo Electrónico
                                </Label>
                                <Input
                                    id="cust_email"
                                    type="email"
                                    value={customerForm.data.email}
                                    onChange={(e) =>
                                        customerForm.setData(
                                            'email',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="cliente@empresa.pe"
                                />
                                <InputError
                                    message={customerForm.errors.email}
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="cust_address">
                                Dirección Fiscal / Entrega
                            </Label>
                            <Input
                                id="cust_address"
                                value={customerForm.data.address}
                                onChange={(e) =>
                                    customerForm.setData(
                                        'address',
                                        e.target.value,
                                    )
                                }
                                placeholder="Ej. Av. República de Panamá 3500, San Isidro"
                            />
                            <InputError message={customerForm.errors.address} />
                        </div>

                        <div className="flex items-center space-x-2 pt-1">
                            <Checkbox
                                id="cust_is_active"
                                checked={customerForm.data.is_active}
                                onCheckedChange={(checked) =>
                                    customerForm.setData(
                                        'is_active',
                                        Boolean(checked),
                                    )
                                }
                            />
                            <Label
                                htmlFor="cust_is_active"
                                className="cursor-pointer text-sm leading-none font-medium"
                            >
                                Cliente activo para operaciones comerciales
                            </Label>
                        </div>

                        <DialogFooter className="pt-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setCustomerModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={customerForm.processing}
                            >
                                {customerForm.processing
                                    ? 'Guardando...'
                                    : editingCustomer
                                      ? 'Actualizar Cliente'
                                      : 'Guardar Cliente'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
