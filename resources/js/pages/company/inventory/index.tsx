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
    Boxes,
    Warehouse as WarehouseIcon,
    AlertTriangle,
    Coins,
    Search,
    Building2,
    ArrowLeft,
    History,
    SlidersHorizontal,
    CheckCircle2,
    XCircle,
    RefreshCw,
    Edit3,
    Trash2,
} from 'lucide-react';
import { useState, useMemo, type FormEventHandler } from 'react';

interface WarehouseItem {
    id: number;
    name: string;
    code: string;
    address: string | null;
    is_default: boolean;
    is_active: boolean;
    stocks_count: number;
}

interface StockBreakdown {
    id: number;
    warehouse_id: number;
    warehouse_name: string;
    warehouse_code: string;
    current_quantity: number;
    min_quantity: number;
    max_quantity: number | null;
    is_low_stock: boolean;
    is_out_of_stock: boolean;
}

interface StockItem {
    id: number;
    sku: string;
    name: string;
    item_type: string;
    cost_price: number | null;
    category: { id: number; name: string } | null;
    unit_of_measure: { id: number; code: string; name: string };
    total_stock: number;
    has_low_stock: boolean;
    is_out_of_stock: boolean;
    stocks: StockBreakdown[];
}

interface KardexMovement {
    id: number;
    type: string;
    type_label: string;
    is_addition: boolean;
    warehouse: { id: number; name: string; code: string };
    quantity: number;
    previous_quantity: number;
    new_quantity: number;
    unit_cost: number | null;
    notes: string | null;
    user: { id: number; name: string; email: string } | null;
    created_at: string;
}

interface InventoryProps {
    company: {
        legal_name: string;
        trade_name: string | null;
        slug: string;
    };
    warehouses: WarehouseItem[];
    stock_items: StockItem[];
    filters: {
        search: string;
        warehouse_id: string | null;
        status: string;
    };
    stats: {
        total_quantity: number;
        total_warehouses: number;
        low_stock_count: number;
        out_of_stock_count: number;
        inventory_valuation: number;
    };
    permissions: {
        can_adjust_stock: boolean;
        can_manage_warehouses: boolean;
    };
    is_read_only?: boolean;
}

export default function InventoryIndex({
    company,
    warehouses,
    stock_items,
    filters,
    stats,
    permissions,
    is_read_only = false,
}: InventoryProps) {
    const [activeTab, setActiveTab] = useState<'stocks' | 'warehouses'>(
        'stocks',
    );
    const [searchQuery, setSearchQuery] = useState(filters.search || '');
    const [warehouseFilter, setWarehouseFilter] = useState<string>(
        filters.warehouse_id ? String(filters.warehouse_id) : 'all',
    );
    const [statusFilter, setStatusFilter] = useState<string>(
        filters.status || 'all',
    );

    // Modals
    const [adjustModalOpen, setAdjustModalOpen] = useState(false);
    const [warehouseModalOpen, setWarehouseModalOpen] = useState(false);
    const [editingWarehouse, setEditingWarehouse] =
        useState<WarehouseItem | null>(null);

    // Kardex modal
    const [kardexModalOpen, setKardexModalOpen] = useState(false);
    const [selectedProductKardex, setSelectedProductKardex] =
        useState<StockItem | null>(null);
    const [kardexMovements, setKardexMovements] = useState<KardexMovement[]>(
        [],
    );
    const [kardexLoading, setKardexLoading] = useState(false);

    // Forms
    const adjustForm = useForm({
        product_id: '',
        warehouse_id: '',
        movement_type: 'adjustment_in',
        quantity: '1',
        unit_cost: '',
        notes: '',
    });

    const warehouseForm = useForm({
        name: '',
        code: '',
        address: '',
        is_default: false,
        is_active: true,
    });

    // Filtering client-side or server navigation
    const applyFilters = (
        newSearch?: string,
        newWh?: string,
        newStatus?: string,
    ) => {
        const queryParams: Record<string, string> = {};
        const q = newSearch !== undefined ? newSearch : searchQuery;
        const w = newWh !== undefined ? newWh : warehouseFilter;
        const s = newStatus !== undefined ? newStatus : statusFilter;

        if (q.trim()) queryParams.search = q.trim();
        if (w !== 'all') queryParams.warehouse_id = w;
        if (s !== 'all') queryParams.status = s;

        router.get(`/app/${company.slug}/inventory`, queryParams, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    // Filtered Stock Items
    const filteredStockItems = useMemo(() => {
        return stock_items.filter((item) => {
            const matchesSearch =
                searchQuery === '' ||
                item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                item.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
                (item.category?.name &&
                    item.category.name
                        .toLowerCase()
                        .includes(searchQuery.toLowerCase()));

            if (!matchesSearch) return false;

            if (warehouseFilter !== 'all') {
                const wId = Number(warehouseFilter);
                const hasStockInWh = item.stocks.some(
                    (s) => s.warehouse_id === wId,
                );
                if (!hasStockInWh) return false;
            }

            if (statusFilter === 'low_stock') {
                return item.has_low_stock;
            } else if (statusFilter === 'out_of_stock') {
                return item.is_out_of_stock;
            } else if (statusFilter === 'in_stock') {
                return !item.is_out_of_stock;
            }

            return true;
        });
    }, [stock_items, searchQuery, warehouseFilter, statusFilter]);

    // Handlers: Adjust Stock
    const openAdjustStockModal = (
        product?: StockItem,
        defaultWhId?: number,
    ) => {
        const primaryWh = warehouses.find((w) => w.is_default) || warehouses[0];
        adjustForm.setData({
            product_id: product
                ? String(product.id)
                : stock_items[0]
                  ? String(stock_items[0].id)
                  : '',
            warehouse_id: defaultWhId
                ? String(defaultWhId)
                : primaryWh
                  ? String(primaryWh.id)
                  : '',
            movement_type: 'adjustment_in',
            quantity: '1',
            unit_cost: product?.cost_price ? String(product.cost_price) : '',
            notes: '',
        });
        adjustForm.clearErrors();
        setAdjustModalOpen(true);
    };

    const submitAdjustStock: FormEventHandler = (e) => {
        e.preventDefault();
        adjustForm.post(`/app/${company.slug}/inventory/adjust`, {
            preserveScroll: true,
            onSuccess: () => {
                setAdjustModalOpen(false);
            },
        });
    };

    // Handlers: Kardex
    const openKardex = async (item: StockItem) => {
        setSelectedProductKardex(item);
        setKardexModalOpen(true);
        setKardexLoading(true);
        try {
            const response = await fetch(
                `/app/${company.slug}/inventory/kardex/${item.id}`,
                {
                    headers: {
                        Accept: 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                },
            );
            const data = await response.json();
            setKardexMovements(data.movements || []);
        } catch (err) {
            console.error('Error fetching Kardex:', err);
            setKardexMovements([]);
        } finally {
            setKardexLoading(false);
        }
    };

    // Handlers: Warehouse Modal
    const openCreateWarehouse = () => {
        setEditingWarehouse(null);
        warehouseForm.setData({
            name: '',
            code: '',
            address: '',
            is_default: warehouses.length === 0,
            is_active: true,
        });
        warehouseForm.clearErrors();
        setWarehouseModalOpen(true);
    };

    const openEditWarehouse = (w: WarehouseItem) => {
        setEditingWarehouse(w);
        warehouseForm.setData({
            name: w.name,
            code: w.code,
            address: w.address || '',
            is_default: w.is_default,
            is_active: w.is_active,
        });
        warehouseForm.clearErrors();
        setWarehouseModalOpen(true);
    };

    const submitWarehouse: FormEventHandler = (e) => {
        e.preventDefault();
        if (editingWarehouse) {
            warehouseForm.put(
                `/app/${company.slug}/inventory/warehouses/${editingWarehouse.id}`,
                {
                    preserveScroll: true,
                    onSuccess: () => setWarehouseModalOpen(false),
                },
            );
        } else {
            warehouseForm.post(`/app/${company.slug}/inventory/warehouses`, {
                preserveScroll: true,
                onSuccess: () => setWarehouseModalOpen(false),
            });
        }
    };

    const toggleWarehouseStatus = (w: WarehouseItem) => {
        router.patch(
            `/app/${company.slug}/inventory/warehouses/${w.id}/status`,
            { is_active: !w.is_active },
            { preserveScroll: true },
        );
    };

    const setDefaultWarehouse = (w: WarehouseItem) => {
        router.post(
            `/app/${company.slug}/inventory/warehouses/${w.id}/default`,
            {},
            { preserveScroll: true },
        );
    };

    const deleteWarehouse = (w: WarehouseItem) => {
        if (
            confirm(
                `¿Está seguro de eliminar el almacén "${w.name}" (${w.code})?`,
            )
        ) {
            router.delete(`/app/${company.slug}/inventory/warehouses/${w.id}`, {
                preserveScroll: true,
            });
        }
    };

    const movementTypeBadge = (type: string, label: string) => {
        switch (type) {
            case 'initial':
                return (
                    <Badge className="border-blue-200 bg-blue-600/15 text-blue-700 hover:bg-blue-600/25 dark:text-blue-300">
                        {label}
                    </Badge>
                );
            case 'purchase':
                return (
                    <Badge className="border-emerald-200 bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/25 dark:text-emerald-300">
                        {label}
                    </Badge>
                );
            case 'sale':
                return (
                    <Badge className="border-purple-200 bg-purple-600/15 text-purple-700 hover:bg-purple-600/25 dark:text-purple-300">
                        {label}
                    </Badge>
                );
            case 'adjustment_in':
                return (
                    <Badge className="border-green-200 bg-green-600/15 text-green-700 hover:bg-green-600/25 dark:text-green-300">
                        {label}
                    </Badge>
                );
            case 'adjustment_out':
                return (
                    <Badge className="border-amber-200 bg-amber-600/15 text-amber-700 hover:bg-amber-600/25 dark:text-amber-300">
                        {label}
                    </Badge>
                );
            case 'transfer_in':
            case 'transfer_out':
                return (
                    <Badge className="border-indigo-200 bg-indigo-600/15 text-indigo-700 hover:bg-indigo-600/25 dark:text-indigo-300">
                        {label}
                    </Badge>
                );
            default:
                return <Badge variant="outline">{label}</Badge>;
        }
    };

    return (
        <>
            <Head title={`Inventario & Kardex - ${company.legal_name}`} />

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
                                    Inventario & Kardex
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

                    <div className="flex items-center gap-2">
                        {permissions.can_manage_warehouses && !is_read_only && (
                            <Button
                                variant="outline"
                                onClick={openCreateWarehouse}
                                className="gap-1.5"
                            >
                                <WarehouseIcon className="h-4 w-4" />
                                Nuevo Almacén
                            </Button>
                        )}
                        {permissions.can_adjust_stock && !is_read_only && (
                            <Button
                                onClick={() => openAdjustStockModal()}
                                className="gap-1.5"
                            >
                                <SlidersHorizontal className="h-4 w-4" />
                                Ajustar Stock
                            </Button>
                        )}
                    </div>
                </div>

                {/* KPI Metrics */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Existencias Totales
                            </CardTitle>
                            <Boxes className="h-4 w-4 text-primary" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {stats.total_quantity.toLocaleString('es-PE', {
                                    minimumFractionDigits: 0,
                                    maximumFractionDigits: 2,
                                })}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Unidades físicas en todos los almacenes
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Sedes y Almacenes
                            </CardTitle>
                            <WarehouseIcon className="h-4 w-4 text-blue-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {stats.total_warehouses}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Ubicaciones operativas activas
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className={
                            stats.low_stock_count > 0
                                ? 'border-amber-400/50 bg-amber-50/10'
                                : ''
                        }
                    >
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Alertas de Stock Bajo
                            </CardTitle>
                            <AlertTriangle
                                className={`h-4 w-4 ${stats.low_stock_count > 0 ? 'text-amber-500' : 'text-muted-foreground'}`}
                            />
                        </CardHeader>
                        <CardContent>
                            <div
                                className={`text-2xl font-bold ${stats.low_stock_count > 0 ? 'text-amber-600 dark:text-amber-400' : ''}`}
                            >
                                {stats.low_stock_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {stats.out_of_stock_count > 0
                                    ? `${stats.out_of_stock_count} productos agotados`
                                    : 'Por debajo del stock mínimo configurado'}
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Valoración Estimada
                            </CardTitle>
                            <Coins className="h-4 w-4 text-emerald-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                S/{' '}
                                {stats.inventory_valuation.toLocaleString(
                                    'es-PE',
                                    {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2,
                                    },
                                )}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Basado en el precio de costo registrado
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Tabs Navigation */}
                <div className="flex border-b">
                    <button
                        type="button"
                        onClick={() => setActiveTab('stocks')}
                        className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                            activeTab === 'stocks'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        <Boxes className="h-4 w-4" />
                        Existencias por Sede ({stock_items.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('warehouses')}
                        className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                            activeTab === 'warehouses'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        <WarehouseIcon className="h-4 w-4" />
                        Almacenes y Sedes Físicas ({warehouses.length})
                    </button>
                </div>

                {/* Tab: Existencias por Sede */}
                {activeTab === 'stocks' && (
                    <div className="space-y-4">
                        {/* Filters Bar */}
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="relative max-w-sm flex-1">
                                <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Buscar por SKU, producto o categoría..."
                                    value={searchQuery}
                                    onChange={(e) =>
                                        setSearchQuery(e.target.value)
                                    }
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter')
                                            applyFilters(searchQuery);
                                    }}
                                    className="pl-8"
                                />
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <select
                                    value={warehouseFilter}
                                    onChange={(e) => {
                                        setWarehouseFilter(e.target.value);
                                        applyFilters(
                                            undefined,
                                            e.target.value,
                                            undefined,
                                        );
                                    }}
                                    className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                                >
                                    <option value="all">
                                        Todos los Almacenes
                                    </option>
                                    {warehouses.map((w) => (
                                        <option key={w.id} value={w.id}>
                                            {w.name} ({w.code})
                                        </option>
                                    ))}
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
                                    <option value="all">
                                        Cualquier Estado
                                    </option>
                                    <option value="in_stock">
                                        Con Existencia
                                    </option>
                                    <option value="low_stock">
                                        Stock Bajo Alerta
                                    </option>
                                    <option value="out_of_stock">
                                        Agotado (0 existencias)
                                    </option>
                                </select>

                                {(searchQuery ||
                                    warehouseFilter !== 'all' ||
                                    statusFilter !== 'all') && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setSearchQuery('');
                                            setWarehouseFilter('all');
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

                        {/* Stocks Table */}
                        <div className="rounded-md border bg-card">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                                        <tr>
                                            <th className="px-4 py-3">
                                                Producto / SKU
                                            </th>
                                            <th className="px-4 py-3">
                                                Categoría
                                            </th>
                                            <th className="px-4 py-3 text-right">
                                                Existencia Global
                                            </th>
                                            <th className="px-4 py-3">
                                                Desglose por Almacén
                                            </th>
                                            <th className="px-4 py-3 text-center">
                                                Acciones
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {filteredStockItems.length > 0 ? (
                                            filteredStockItems.map((item) => (
                                                <tr
                                                    key={item.id}
                                                    className="transition-colors hover:bg-muted/30"
                                                >
                                                    <td className="px-4 py-3">
                                                        <div className="font-semibold text-foreground">
                                                            {item.name}
                                                        </div>
                                                        <div className="mt-0.5 flex items-center gap-2 font-mono text-xs text-muted-foreground">
                                                            <span>
                                                                SKU: {item.sku}
                                                            </span>
                                                            {item.item_type ===
                                                                'service' && (
                                                                <Badge
                                                                    variant="outline"
                                                                    className="px-1.5 py-0 text-[10px]"
                                                                >
                                                                    Servicio
                                                                </Badge>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 text-muted-foreground">
                                                        {item.category?.name ||
                                                            '—'}
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <div className="font-mono text-base font-semibold">
                                                            {item.total_stock.toLocaleString(
                                                                'es-PE',
                                                                {
                                                                    minimumFractionDigits: 0,
                                                                    maximumFractionDigits: 2,
                                                                },
                                                            )}{' '}
                                                            <span className="font-sans text-xs text-muted-foreground">
                                                                {
                                                                    item
                                                                        .unit_of_measure
                                                                        .code
                                                                }
                                                            </span>
                                                        </div>
                                                        <div>
                                                            {item.is_out_of_stock ? (
                                                                <span className="inline-flex items-center text-[11px] font-medium text-destructive">
                                                                    Agotado
                                                                </span>
                                                            ) : item.has_low_stock ? (
                                                                <span className="inline-flex items-center text-[11px] font-medium text-amber-600 dark:text-amber-400">
                                                                    Stock Bajo
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                                                    Disponible
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {item.stocks.map(
                                                                (s) => {
                                                                    const isSelectedWh =
                                                                        warehouseFilter !==
                                                                            'all' &&
                                                                        s.warehouse_id ===
                                                                            Number(
                                                                                warehouseFilter,
                                                                            );
                                                                    return (
                                                                        <div
                                                                            key={
                                                                                s.warehouse_id
                                                                            }
                                                                            className={`flex items-center gap-1.5 rounded border px-2 py-1 text-xs ${
                                                                                isSelectedWh
                                                                                    ? 'border-primary bg-primary/5 font-medium'
                                                                                    : 'bg-muted/40'
                                                                            }`}
                                                                        >
                                                                            <span className="font-semibold text-muted-foreground">
                                                                                {
                                                                                    s.warehouse_code
                                                                                }
                                                                                :
                                                                            </span>
                                                                            <span
                                                                                className={`font-mono ${
                                                                                    s.is_out_of_stock
                                                                                        ? 'font-bold text-destructive'
                                                                                        : s.is_low_stock
                                                                                          ? 'font-semibold text-amber-600 dark:text-amber-400'
                                                                                          : 'text-foreground'
                                                                                }`}
                                                                            >
                                                                                {s.current_quantity.toLocaleString(
                                                                                    'es-PE',
                                                                                    {
                                                                                        minimumFractionDigits: 0,
                                                                                        maximumFractionDigits: 2,
                                                                                    },
                                                                                )}
                                                                            </span>
                                                                            {s.min_quantity >
                                                                                0 && (
                                                                                <span
                                                                                    className="text-[10px] text-muted-foreground"
                                                                                    title={`Stock mínimo configurado: ${s.min_quantity}`}
                                                                                >
                                                                                    (mín{' '}
                                                                                    {
                                                                                        s.min_quantity
                                                                                    }
                                                                                    )
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    );
                                                                },
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 text-center">
                                                        <div className="flex items-center justify-center gap-1.5">
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() =>
                                                                    openKardex(
                                                                        item,
                                                                    )
                                                                }
                                                                className="h-8 gap-1 text-xs"
                                                                title="Ver movimientos Kardex"
                                                            >
                                                                <History className="h-3.5 w-3.5" />
                                                                Kardex
                                                            </Button>
                                                            {permissions.can_adjust_stock &&
                                                                !is_read_only && (
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() =>
                                                                            openAdjustStockModal(
                                                                                item,
                                                                            )
                                                                        }
                                                                        className="h-8 gap-1 text-xs text-primary"
                                                                        title="Ajustar stock de este producto"
                                                                    >
                                                                        <SlidersHorizontal className="h-3.5 w-3.5" />
                                                                        Ajustar
                                                                    </Button>
                                                                )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        ) : (
                                            <tr>
                                                <td
                                                    colSpan={5}
                                                    className="py-8 text-center text-muted-foreground"
                                                >
                                                    No se encontraron productos
                                                    que coincidan con los
                                                    filtros aplicados.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* Tab: Almacenes y Sedes */}
                {activeTab === 'warehouses' && (
                    <div className="space-y-4">
                        <div className="rounded-md border bg-card">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                                        <tr>
                                            <th className="px-4 py-3">
                                                Código
                                            </th>
                                            <th className="px-4 py-3">
                                                Nombre del Almacén / Sede
                                            </th>
                                            <th className="px-4 py-3">
                                                Dirección Física
                                            </th>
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
                                                            {w.stocks_count}{' '}
                                                            productos
                                                            registrados en esta
                                                            sede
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
                                                            permissions.can_manage_warehouses &&
                                                            !is_read_only && (
                                                                <Button
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    onClick={() =>
                                                                        setDefaultWarehouse(
                                                                            w,
                                                                        )
                                                                    }
                                                                    className="h-7 text-xs text-muted-foreground hover:text-foreground"
                                                                >
                                                                    Marcar
                                                                    Principal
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
                                                            {permissions.can_manage_warehouses &&
                                                                !is_read_only && (
                                                                    <>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            onClick={() =>
                                                                                openEditWarehouse(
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
                                                                            onClick={() =>
                                                                                toggleWarehouseStatus(
                                                                                    w,
                                                                                )
                                                                            }
                                                                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                                                            title={
                                                                                w.is_active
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
                                                                        {w.stocks_count ===
                                                                            0 &&
                                                                            !w.is_default && (
                                                                                <Button
                                                                                    variant="ghost"
                                                                                    size="icon"
                                                                                    onClick={() =>
                                                                                        deleteWarehouse(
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
                                                    className="py-8 text-center text-muted-foreground"
                                                >
                                                    No hay almacenes
                                                    configurados en la empresa.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Modal: Ajustar Stock Manual */}
            <Dialog open={adjustModalOpen} onOpenChange={setAdjustModalOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Ajuste Manual de Inventario</DialogTitle>
                        <DialogDescription>
                            Registre movimientos de inventario directo con
                            cálculo atómico de Kardex y control de saldos.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={submitAdjustStock} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="adjust_product">Producto *</Label>
                            <select
                                id="adjust_product"
                                value={adjustForm.data.product_id}
                                onChange={(e) => {
                                    adjustForm.setData(
                                        'product_id',
                                        e.target.value,
                                    );
                                    const p = stock_items.find(
                                        (item) =>
                                            String(item.id) === e.target.value,
                                    );
                                    if (p?.cost_price) {
                                        adjustForm.setData((prev) => ({
                                            ...prev,
                                            product_id: e.target.value,
                                            unit_cost: String(p.cost_price),
                                        }));
                                    }
                                }}
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                            >
                                <option value="" disabled>
                                    Seleccione un producto
                                </option>
                                {stock_items.map((prod) => (
                                    <option key={prod.id} value={prod.id}>
                                        {prod.sku} — {prod.name} (
                                        {prod.unit_of_measure.code})
                                    </option>
                                ))}
                            </select>
                            <InputError
                                message={adjustForm.errors.product_id}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="adjust_warehouse">
                                Almacén / Sede Física *
                            </Label>
                            <select
                                id="adjust_warehouse"
                                value={adjustForm.data.warehouse_id}
                                onChange={(e) =>
                                    adjustForm.setData(
                                        'warehouse_id',
                                        e.target.value,
                                    )
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                            >
                                <option value="" disabled>
                                    Seleccione un almacén
                                </option>
                                {warehouses
                                    .filter((w) => w.is_active)
                                    .map((wh) => (
                                        <option key={wh.id} value={wh.id}>
                                            {wh.name} ({wh.code}){' '}
                                            {wh.is_default
                                                ? '— Predeterminado'
                                                : ''}
                                        </option>
                                    ))}
                            </select>
                            <InputError
                                message={adjustForm.errors.warehouse_id}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="adjust_type">
                                Tipo de Operación *
                            </Label>
                            <select
                                id="adjust_type"
                                value={adjustForm.data.movement_type}
                                onChange={(e) =>
                                    adjustForm.setData(
                                        'movement_type',
                                        e.target.value,
                                    )
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                            >
                                <option value="adjustment_in">
                                    Ajuste Positivo (+ Ingreso por sobrante /
                                    conteo)
                                </option>
                                <option value="adjustment_out">
                                    Ajuste Negativo (- Salida por merma / daño /
                                    conteo)
                                </option>
                                <option value="initial">
                                    Saldo Inicial de Inventario (+)
                                </option>
                            </select>
                            <InputError
                                message={adjustForm.errors.movement_type}
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="adjust_quantity">
                                    Cantidad *
                                </Label>
                                <Input
                                    id="adjust_quantity"
                                    type="number"
                                    step="any"
                                    min="0.0001"
                                    value={adjustForm.data.quantity}
                                    onChange={(e) =>
                                        adjustForm.setData(
                                            'quantity',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Ej. 10"
                                />
                                <InputError
                                    message={adjustForm.errors.quantity}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="adjust_unit_cost">
                                    Costo Unit. (S/)
                                </Label>
                                <Input
                                    id="adjust_unit_cost"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={adjustForm.data.unit_cost}
                                    onChange={(e) =>
                                        adjustForm.setData(
                                            'unit_cost',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Opcional"
                                />
                                <InputError
                                    message={adjustForm.errors.unit_cost}
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="adjust_notes">
                                Motivo / Justificación
                            </Label>
                            <textarea
                                id="adjust_notes"
                                rows={2}
                                value={adjustForm.data.notes}
                                onChange={(e) =>
                                    adjustForm.setData('notes', e.target.value)
                                }
                                placeholder="Ej. Conteo físico de existencias mensual..."
                                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs transition-colors placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                            />
                            <InputError message={adjustForm.errors.notes} />
                        </div>

                        <DialogFooter className="pt-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setAdjustModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={adjustForm.processing}
                            >
                                {adjustForm.processing
                                    ? 'Registrando...'
                                    : 'Confirmar Ajuste'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Modal: Kardex de Producto */}
            <Dialog open={kardexModalOpen} onOpenChange={setKardexModalOpen}>
                <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-4xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <History className="h-5 w-5 text-primary" />
                            Kardex Físico Valorado
                        </DialogTitle>
                        <DialogDescription>
                            {selectedProductKardex ? (
                                <span className="font-semibold text-foreground">
                                    {selectedProductKardex.name} (SKU:{' '}
                                    {selectedProductKardex.sku}) — Existencia
                                    actual: {selectedProductKardex.total_stock}{' '}
                                    {selectedProductKardex.unit_of_measure.code}
                                </span>
                            ) : (
                                'Historial cronológico de movimientos'
                            )}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="flex-1 overflow-y-auto pr-1">
                        {kardexLoading ? (
                            <div className="flex flex-col items-center justify-center gap-2 py-12 text-muted-foreground">
                                <RefreshCw className="h-6 w-6 animate-spin text-primary" />
                                <span className="text-sm">
                                    Cargando movimientos de Kardex...
                                </span>
                            </div>
                        ) : kardexMovements.length > 0 ? (
                            <div className="rounded-md border bg-card">
                                <table className="w-full text-left text-xs">
                                    <thead className="border-b bg-muted/40 font-semibold text-muted-foreground uppercase">
                                        <tr>
                                            <th className="px-3 py-2.5">
                                                Fecha y Hora
                                            </th>
                                            <th className="px-3 py-2.5">
                                                Operación
                                            </th>
                                            <th className="px-3 py-2.5">
                                                Almacén
                                            </th>
                                            <th className="px-3 py-2.5 text-right">
                                                Cant. Mov.
                                            </th>
                                            <th className="px-3 py-2.5 text-right">
                                                Stock Ant.
                                            </th>
                                            <th className="px-3 py-2.5 text-right">
                                                Nuevo Stock
                                            </th>
                                            <th className="px-3 py-2.5 text-right">
                                                Costo Unit.
                                            </th>
                                            <th className="px-3 py-2.5">
                                                Responsable / Notas
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {kardexMovements.map((m) => (
                                            <tr
                                                key={m.id}
                                                className="hover:bg-muted/20"
                                            >
                                                <td className="px-3 py-2 font-mono text-[11px] whitespace-nowrap text-muted-foreground">
                                                    {new Date(
                                                        m.created_at,
                                                    ).toLocaleString('es-PE', {
                                                        dateStyle: 'short',
                                                        timeStyle: 'medium',
                                                    })}
                                                </td>
                                                <td className="px-3 py-2">
                                                    {movementTypeBadge(
                                                        m.type,
                                                        m.type_label,
                                                    )}
                                                </td>
                                                <td className="px-3 py-2 font-medium">
                                                    {m.warehouse.name}
                                                </td>
                                                <td className="px-3 py-2 text-right font-mono font-semibold">
                                                    <span
                                                        className={
                                                            m.is_addition
                                                                ? 'text-emerald-600 dark:text-emerald-400'
                                                                : 'text-amber-600 dark:text-amber-400'
                                                        }
                                                    >
                                                        {m.is_addition
                                                            ? '+'
                                                            : '-'}
                                                        {m.quantity.toLocaleString(
                                                            'es-PE',
                                                            {
                                                                maximumFractionDigits: 4,
                                                            },
                                                        )}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-2 text-right font-mono text-muted-foreground">
                                                    {m.previous_quantity.toLocaleString(
                                                        'es-PE',
                                                        {
                                                            maximumFractionDigits: 4,
                                                        },
                                                    )}
                                                </td>
                                                <td className="px-3 py-2 text-right font-mono font-bold text-foreground">
                                                    {m.new_quantity.toLocaleString(
                                                        'es-PE',
                                                        {
                                                            maximumFractionDigits: 4,
                                                        },
                                                    )}
                                                </td>
                                                <td className="px-3 py-2 text-right font-mono text-muted-foreground">
                                                    {m.unit_cost !== null
                                                        ? `S/ ${m.unit_cost.toFixed(2)}`
                                                        : '—'}
                                                </td>
                                                <td className="px-3 py-2 text-muted-foreground">
                                                    <div className="text-[11px] font-medium text-foreground">
                                                        {m.user?.name ||
                                                            'Sistema'}
                                                    </div>
                                                    {m.notes && (
                                                        <div
                                                            className="max-w-xs truncate text-[10px] text-muted-foreground"
                                                            title={m.notes}
                                                        >
                                                            {m.notes}
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="py-12 text-center text-sm text-muted-foreground">
                                Este producto aún no registra movimientos en el
                                Kardex.
                            </div>
                        )}
                    </div>

                    <DialogFooter className="border-t pt-2">
                        <Button
                            variant="outline"
                            onClick={() => setKardexModalOpen(false)}
                        >
                            Cerrar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal: Almacén (Crear / Editar) */}
            <Dialog
                open={warehouseModalOpen}
                onOpenChange={setWarehouseModalOpen}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {editingWarehouse
                                ? 'Editar Almacén / Sede'
                                : 'Registrar Nuevo Almacén'}
                        </DialogTitle>
                        <DialogDescription>
                            Configure las sedes físicas y depósitos para el
                            control de inventario multisede.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={submitWarehouse} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="warehouse_name">
                                Nombre de la Sede / Almacén *
                            </Label>
                            <Input
                                id="warehouse_name"
                                value={warehouseForm.data.name}
                                onChange={(e) =>
                                    warehouseForm.setData(
                                        'name',
                                        e.target.value,
                                    )
                                }
                                placeholder="Ej. Almacén Central Lima"
                            />
                            <InputError message={warehouseForm.errors.name} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="warehouse_code">
                                Código Único *
                            </Label>
                            <Input
                                id="warehouse_code"
                                value={warehouseForm.data.code}
                                onChange={(e) =>
                                    warehouseForm.setData(
                                        'code',
                                        e.target.value.toUpperCase(),
                                    )
                                }
                                placeholder="Ej. ALM-01"
                            />
                            <InputError message={warehouseForm.errors.code} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="warehouse_address">
                                Dirección Física
                            </Label>
                            <Input
                                id="warehouse_address"
                                value={warehouseForm.data.address}
                                onChange={(e) =>
                                    warehouseForm.setData(
                                        'address',
                                        e.target.value,
                                    )
                                }
                                placeholder="Ej. Av. Nicolás de Piérola 1234, Lima"
                            />
                            <InputError
                                message={warehouseForm.errors.address}
                            />
                        </div>

                        <div className="flex items-center space-x-2 pt-1">
                            <Checkbox
                                id="warehouse_default"
                                checked={warehouseForm.data.is_default}
                                onCheckedChange={(checked) =>
                                    warehouseForm.setData(
                                        'is_default',
                                        Boolean(checked),
                                    )
                                }
                            />
                            <Label
                                htmlFor="warehouse_default"
                                className="cursor-pointer text-sm leading-none font-medium peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                            >
                                Marcar como almacén predeterminado para ventas y
                                compras
                            </Label>
                        </div>

                        <DialogFooter className="pt-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setWarehouseModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={warehouseForm.processing}
                            >
                                {warehouseForm.processing
                                    ? 'Guardando...'
                                    : editingWarehouse
                                      ? 'Actualizar Almacén'
                                      : 'Crear Almacén'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
