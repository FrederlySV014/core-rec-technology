import { Head, router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    ArrowLeftRight,
    BellRing,
    Boxes,
    Building2,
    CheckCircle2,
    ClipboardCheck,
    Coins,
    Edit3,
    History,
    RefreshCw,
    Search,
    ShieldCheck,
    SlidersHorizontal,
    Trash2,
    Warehouse as WarehouseIcon,
    XCircle,
} from 'lucide-react';
import { type FormEventHandler, useMemo, useState } from 'react';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
    is_over_stock: boolean;
    alert_level: 'out_of_stock' | 'low_stock' | 'over_stock' | null;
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
    has_over_stock: boolean;
    is_out_of_stock: boolean;
    stocks: StockBreakdown[];
}

interface StockAlertItem {
    id: number;
    alert_level: 'out_of_stock' | 'low_stock' | 'over_stock';
    product_id: number;
    product_sku: string;
    product_name: string;
    unit_code: string;
    warehouse_id: number;
    warehouse_name: string;
    warehouse_code: string;
    current_quantity: number;
    min_quantity: number;
    max_quantity: number | null;
}

interface CountSummary {
    id: number;
    count_number: string;
    warehouse: { id: number; name: string; code: string };
    status: 'in_progress' | 'completed' | 'cancelled';
    status_label: string;
    items_count: number;
    notes: string | null;
    completed_at: string | null;
    created_at: string;
}

interface CountDetailItem {
    id: number;
    product_id: number;
    product_sku: string;
    product_name: string;
    unit_code: string;
    system_quantity: number;
    counted_quantity: number | null;
    difference: number | null;
    notes: string | null;
}

interface CountDetail {
    id: number;
    count_number: string;
    warehouse: { id: number; name: string; code: string };
    status: 'in_progress' | 'completed' | 'cancelled';
    status_label: string;
    notes: string | null;
    completed_at: string | null;
    created_at: string;
    items: CountDetailItem[];
}

interface ConsistencyReport {
    is_consistent: boolean;
    checked_pairs: number;
    checked_movements: number;
    discrepancies: Array<{
        product_id: number;
        warehouse_id: number;
        issue: string;
        expected_quantity: number;
        recorded_quantity: number;
        movement_id: number | null;
    }>;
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
    reference_type: string | null;
    reference_id: number | null;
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
    alerts: StockAlertItem[];
    counts: CountSummary[];
    filters: {
        search: string;
        warehouse_id: string | null;
        status: string;
    };
    stats: {
        total_quantity: number;
        total_warehouses: number;
        low_stock_count: number;
        over_stock_count: number;
        out_of_stock_count: number;
        active_counts_count: number;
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
    alerts,
    counts,
    filters,
    stats,
    permissions,
    is_read_only = false,
}: InventoryProps) {
    const [activeTab, setActiveTab] = useState<
        'stocks' | 'alerts' | 'counts' | 'warehouses'
    >('stocks');
    const [searchQuery, setSearchQuery] = useState(filters.search || '');
    const [warehouseFilter, setWarehouseFilter] = useState<string>(
        filters.warehouse_id ? String(filters.warehouse_id) : 'all',
    );
    const [statusFilter, setStatusFilter] = useState<string>(
        filters.status || 'all',
    );

    // Modals
    const [adjustModalOpen, setAdjustModalOpen] = useState(false);
    const [transferModalOpen, setTransferModalOpen] = useState(false);
    const [thresholdsModalOpen, setThresholdsModalOpen] = useState(false);
    const [warehouseModalOpen, setWarehouseModalOpen] = useState(false);
    const [editingWarehouse, setEditingWarehouse] =
        useState<WarehouseItem | null>(null);
    const [newCountModalOpen, setNewCountModalOpen] = useState(false);

    // Count detail modal
    const [countDetailOpen, setCountDetailOpen] = useState(false);
    const [activeCount, setActiveCount] = useState<CountDetail | null>(null);
    const [countInputs, setCountInputs] = useState<
        Record<number, { quantity: string; notes: string }>
    >({});
    const [countLoading, setCountLoading] = useState(false);
    const [countSaving, setCountSaving] = useState(false);

    // Consistency state
    const [consistencyModalOpen, setConsistencyModalOpen] = useState(false);
    const [consistencyLoading, setConsistencyLoading] = useState(false);
    const [consistencyReport, setConsistencyReport] =
        useState<ConsistencyReport | null>(null);

    // Kardex modal
    const [kardexModalOpen, setKardexModalOpen] = useState(false);
    const [selectedProductKardex, setSelectedProductKardex] =
        useState<StockItem | null>(null);
    const [kardexMovements, setKardexMovements] = useState<KardexMovement[]>(
        [],
    );
    const [kardexConsistency, setKardexConsistency] =
        useState<ConsistencyReport | null>(null);
    const [kardexWarehouseFilter, setKardexWarehouseFilter] = useState('all');
    const [kardexTypeFilter, setKardexTypeFilter] = useState('all');
    const [kardexLoading, setKardexLoading] = useState(false);

    // Forms
    const adjustForm = useForm({
        product_id: '',
        warehouse_id: '',
        type: 'adjustment_in',
        quantity: '1',
        unit_cost: '',
        notes: '',
    });

    const transferForm = useForm({
        product_id: '',
        source_warehouse_id: '',
        destination_warehouse_id: '',
        quantity: '1',
        notes: '',
    });

    const thresholdsForm = useForm({
        product_id: '',
        warehouse_id: '',
        min_quantity: '0',
        max_quantity: '',
    });

    const newCountForm = useForm({
        warehouse_id: '',
        notes: '',
    });

    const warehouseForm = useForm({
        name: '',
        code: '',
        address: '',
        is_default: false,
        is_active: true,
    });

    const activeWarehouses = useMemo(
        () => warehouses.filter((w) => w.is_active),
        [warehouses],
    );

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
                if (!item.stocks.some((s) => s.warehouse_id === wId)) {
                    return false;
                }
            }

            if (statusFilter === 'low_stock') return item.has_low_stock;
            if (statusFilter === 'out_of_stock') return item.is_out_of_stock;
            if (statusFilter === 'over_stock') return item.has_over_stock;
            if (statusFilter === 'in_stock') return !item.is_out_of_stock;

            return true;
        });
    }, [stock_items, searchQuery, warehouseFilter, statusFilter]);

    // Handlers: Adjust Stock & Returns
    const openAdjustStockModal = (
        product?: StockItem,
        defaultWhId?: number,
        defaultType = 'adjustment_in',
    ) => {
        const primaryWh =
            activeWarehouses.find((w) => w.is_default) || activeWarehouses[0];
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
            type: defaultType,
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
            onSuccess: () => setAdjustModalOpen(false),
        });
    };

    // Handlers: Transfer
    const openTransferModal = (product?: StockItem) => {
        const sourceWh =
            activeWarehouses.find((w) => w.is_default) || activeWarehouses[0];
        const destWh =
            activeWarehouses.find((w) => w.id !== sourceWh?.id) ||
            activeWarehouses[0];
        transferForm.setData({
            product_id: product
                ? String(product.id)
                : stock_items[0]
                  ? String(stock_items[0].id)
                  : '',
            source_warehouse_id: sourceWh ? String(sourceWh.id) : '',
            destination_warehouse_id: destWh ? String(destWh.id) : '',
            quantity: '1',
            notes: '',
        });
        transferForm.clearErrors();
        setTransferModalOpen(true);
    };

    const submitTransfer: FormEventHandler = (e) => {
        e.preventDefault();
        transferForm.post(`/app/${company.slug}/inventory/transfer`, {
            preserveScroll: true,
            onSuccess: () => setTransferModalOpen(false),
        });
    };

    // Handlers: Thresholds
    const openThresholdsModal = (product: StockItem, warehouseId?: number) => {
        const primaryWh =
            warehouses.find((w) => w.id === warehouseId) ||
            warehouses.find((w) => w.is_default) ||
            warehouses[0];
        const existingStock = product.stocks.find(
            (s) => s.warehouse_id === primaryWh?.id,
        );

        thresholdsForm.setData({
            product_id: String(product.id),
            warehouse_id: primaryWh ? String(primaryWh.id) : '',
            min_quantity: existingStock
                ? String(existingStock.min_quantity)
                : '0',
            max_quantity:
                existingStock && existingStock.max_quantity !== null
                    ? String(existingStock.max_quantity)
                    : '',
        });
        thresholdsForm.clearErrors();
        setThresholdsModalOpen(true);
    };

    const submitThresholds: FormEventHandler = (e) => {
        e.preventDefault();
        thresholdsForm.post(`/app/${company.slug}/inventory/thresholds`, {
            preserveScroll: true,
            onSuccess: () => setThresholdsModalOpen(false),
        });
    };

    // Handlers: Kardex
    const fetchKardex = async (
        productId: number,
        whFilter = 'all',
        typeFilter = 'all',
    ) => {
        setKardexLoading(true);
        try {
            const params = new URLSearchParams();
            if (whFilter !== 'all') params.set('warehouse_id', whFilter);
            if (typeFilter !== 'all') params.set('type', typeFilter);

            const query = params.toString() ? `?${params.toString()}` : '';
            const response = await fetch(
                `/app/${company.slug}/inventory/kardex/${productId}${query}`,
                {
                    headers: {
                        Accept: 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                },
            );
            const data = await response.json();
            setKardexMovements(data.movements || []);
            setKardexConsistency(data.consistency || null);
        } catch (err) {
            console.error('Error fetching Kardex:', err);
            setKardexMovements([]);
            setKardexConsistency(null);
        } finally {
            setKardexLoading(false);
        }
    };

    const openKardex = (item: StockItem) => {
        setSelectedProductKardex(item);
        setKardexWarehouseFilter('all');
        setKardexTypeFilter('all');
        setKardexModalOpen(true);
        void fetchKardex(item.id, 'all', 'all');
    };

    // Handlers: Consistency Check
    const runConsistencyCheck = async () => {
        setConsistencyModalOpen(true);
        setConsistencyLoading(true);
        try {
            const response = await fetch(
                `/app/${company.slug}/inventory/consistency`,
                {
                    headers: {
                        Accept: 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                },
            );
            const data = await response.json();
            setConsistencyReport(data.consistency || null);
        } catch (err) {
            console.error('Error verifying consistency:', err);
            setConsistencyReport(null);
        } finally {
            setConsistencyLoading(false);
        }
    };

    // Handlers: Physical Counts
    const openNewCountModal = () => {
        const primaryWh =
            activeWarehouses.find((w) => w.is_default) || activeWarehouses[0];
        newCountForm.setData({
            warehouse_id: primaryWh ? String(primaryWh.id) : '',
            notes: '',
        });
        newCountForm.clearErrors();
        setNewCountModalOpen(true);
    };

    const submitNewCount: FormEventHandler = (e) => {
        e.preventDefault();
        newCountForm.post(`/app/${company.slug}/inventory/counts`, {
            preserveScroll: true,
            onSuccess: () => {
                setNewCountModalOpen(false);
                setActiveTab('counts');
            },
        });
    };

    const openCountDetail = async (countId: number) => {
        setCountDetailOpen(true);
        setCountLoading(true);
        try {
            const response = await fetch(
                `/app/${company.slug}/inventory/counts/${countId}`,
                {
                    headers: {
                        Accept: 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                },
            );
            const data = await response.json();
            const detail: CountDetail = data.count;
            setActiveCount(detail);

            const initialInputs: Record<
                number,
                { quantity: string; notes: string }
            > = {};
            for (const item of detail.items) {
                initialInputs[item.product_id] = {
                    quantity:
                        item.counted_quantity !== null
                            ? String(item.counted_quantity)
                            : String(item.system_quantity),
                    notes: item.notes || '',
                };
            }
            setCountInputs(initialInputs);
        } catch (err) {
            console.error('Error loading count detail:', err);
            setActiveCount(null);
        } finally {
            setCountLoading(false);
        }
    };

    const saveCountItems = (thenComplete = false) => {
        if (!activeCount) return;
        setCountSaving(true);

        const itemsPayload = activeCount.items.map((item) => ({
            product_id: item.product_id,
            counted_quantity: Number(
                countInputs[item.product_id]?.quantity ?? item.system_quantity,
            ),
            notes: countInputs[item.product_id]?.notes || null,
        }));

        router.put(
            `/app/${company.slug}/inventory/counts/${activeCount.id}/items`,
            { items: itemsPayload },
            {
                preserveScroll: true,
                onSuccess: () => {
                    if (thenComplete) {
                        router.post(
                            `/app/${company.slug}/inventory/counts/${activeCount.id}/complete`,
                            {},
                            {
                                preserveScroll: true,
                                onSuccess: () => {
                                    setCountDetailOpen(false);
                                    setCountSaving(false);
                                },
                                onError: () => setCountSaving(false),
                            },
                        );
                    } else {
                        void openCountDetail(activeCount.id);
                        setCountSaving(false);
                    }
                },
                onError: () => setCountSaving(false),
            },
        );
    };

    const cancelCount = (count: CountSummary) => {
        if (
            confirm(
                `¿Anular el conteo físico ${count.count_number}? No se generarán movimientos de stock.`,
            )
        ) {
            router.post(
                `/app/${company.slug}/inventory/counts/${count.id}/cancel`,
                {},
                { preserveScroll: true },
            );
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
            case 'count_in':
                return (
                    <Badge className="border-green-200 bg-green-600/15 text-green-700 hover:bg-green-600/25 dark:text-green-300">
                        {label}
                    </Badge>
                );
            case 'adjustment_out':
            case 'count_out':
                return (
                    <Badge className="border-amber-200 bg-amber-600/15 text-amber-700 hover:bg-amber-600/25 dark:text-amber-300">
                        {label}
                    </Badge>
                );
            case 'return_in':
                return (
                    <Badge className="border-teal-200 bg-teal-600/15 text-teal-700 hover:bg-teal-600/25 dark:text-teal-300">
                        {label}
                    </Badge>
                );
            case 'return_out':
                return (
                    <Badge className="border-rose-200 bg-rose-600/15 text-rose-700 hover:bg-rose-600/25 dark:text-rose-300">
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

                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            variant="outline"
                            onClick={runConsistencyCheck}
                            className="gap-1.5"
                            title="Auditar consistencia matemática entre Kardex y saldos"
                        >
                            <ShieldCheck className="h-4 w-4 text-emerald-600" />
                            Consistencia
                        </Button>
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
                        {permissions.can_adjust_stock &&
                            !is_read_only &&
                            activeWarehouses.length >= 2 && (
                                <Button
                                    variant="outline"
                                    onClick={() => openTransferModal()}
                                    className="gap-1.5"
                                >
                                    <ArrowLeftRight className="h-4 w-4" />
                                    Transferir
                                </Button>
                            )}
                        {permissions.can_adjust_stock && !is_read_only && (
                            <Button
                                variant="outline"
                                onClick={openNewCountModal}
                                className="gap-1.5"
                            >
                                <ClipboardCheck className="h-4 w-4" />
                                Conteo Físico
                            </Button>
                        )}
                        {permissions.can_adjust_stock && !is_read_only && (
                            <Button
                                onClick={() => openAdjustStockModal()}
                                className="gap-1.5"
                            >
                                <SlidersHorizontal className="h-4 w-4" />
                                Ajustar / Devolver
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
                                En {stats.total_warehouses} sedes operativas
                                activas
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className={
                            alerts.length > 0
                                ? 'border-amber-400/50 bg-amber-50/10'
                                : ''
                        }
                    >
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Alertas de Stock
                            </CardTitle>
                            <AlertTriangle
                                className={`h-4 w-4 ${alerts.length > 0 ? 'text-amber-500' : 'text-muted-foreground'}`}
                            />
                        </CardHeader>
                        <CardContent>
                            <div
                                className={`text-2xl font-bold ${alerts.length > 0 ? 'text-amber-600 dark:text-amber-400' : ''}`}
                            >
                                {alerts.length}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {stats.out_of_stock_count} agotados •{' '}
                                {stats.low_stock_count} stock bajo •{' '}
                                {stats.over_stock_count} sobrestock
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Conteos Físicos
                            </CardTitle>
                            <ClipboardCheck className="h-4 w-4 text-blue-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {stats.active_counts_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                En progreso ({counts.length} registrados en
                                total)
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
                <div className="flex flex-wrap border-b">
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
                        onClick={() => setActiveTab('alerts')}
                        className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                            activeTab === 'alerts'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        <BellRing className="h-4 w-4" />
                        Alertas de Stock ({alerts.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('counts')}
                        className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                            activeTab === 'counts'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        <ClipboardCheck className="h-4 w-4" />
                        Conteos Físicos ({counts.length})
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
                        Almacenes y Sedes ({warehouses.length})
                    </button>
                </div>

                {/* Tab: Existencias por Sede */}
                {activeTab === 'stocks' && (
                    <div className="space-y-4">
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
                                    <option value="over_stock">
                                        Sobrestock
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
                                                            ) : item.has_over_stock ? (
                                                                <span className="inline-flex items-center text-[11px] font-medium text-blue-600 dark:text-blue-400">
                                                                    Sobrestock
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
                                                                (s) => (
                                                                    <div
                                                                        key={
                                                                            s.warehouse_id
                                                                        }
                                                                        className="flex items-center gap-1.5 rounded border bg-muted/40 px-2 py-1 text-xs"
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
                                                                                      : s.is_over_stock
                                                                                        ? 'font-semibold text-blue-600 dark:text-blue-400'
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
                                                                            <span className="text-[10px] text-muted-foreground">
                                                                                (mín{' '}
                                                                                {
                                                                                    s.min_quantity
                                                                                }
                                                                                )
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                ),
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 text-center">
                                                        <div className="flex items-center justify-center gap-1">
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() =>
                                                                    openKardex(
                                                                        item,
                                                                    )
                                                                }
                                                                className="h-8 gap-1 text-xs"
                                                            >
                                                                <History className="h-3.5 w-3.5" />
                                                                Kardex
                                                            </Button>
                                                            {permissions.can_adjust_stock &&
                                                                !is_read_only && (
                                                                    <>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            onClick={() =>
                                                                                openAdjustStockModal(
                                                                                    item,
                                                                                )
                                                                            }
                                                                            className="h-8 gap-1 text-xs text-primary"
                                                                        >
                                                                            <SlidersHorizontal className="h-3.5 w-3.5" />
                                                                            Ajustar
                                                                        </Button>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            onClick={() =>
                                                                                openThresholdsModal(
                                                                                    item,
                                                                                )
                                                                            }
                                                                            className="h-8 gap-1 text-xs text-muted-foreground"
                                                                            title="Configurar stock mínimo y máximo"
                                                                        >
                                                                            <BellRing className="h-3.5 w-3.5" />
                                                                            Umbrales
                                                                        </Button>
                                                                    </>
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

                {/* Tab: Alertas de Stock */}
                {activeTab === 'alerts' && (
                    <div className="rounded-md border bg-card">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-4 py-3">Alerta</th>
                                        <th className="px-4 py-3">Producto</th>
                                        <th className="px-4 py-3">Almacén</th>
                                        <th className="px-4 py-3 text-right">
                                            Stock Actual
                                        </th>
                                        <th className="px-4 py-3 text-right">
                                            Mín / Máx
                                        </th>
                                        <th className="px-4 py-3 text-center">
                                            Acción
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {alerts.length > 0 ? (
                                        alerts.map((alert) => {
                                            const item = stock_items.find(
                                                (p) =>
                                                    p.id === alert.product_id,
                                            );
                                            return (
                                                <tr
                                                    key={alert.id}
                                                    className="hover:bg-muted/30"
                                                >
                                                    <td className="px-4 py-3">
                                                        {alert.alert_level ===
                                                        'out_of_stock' ? (
                                                            <Badge variant="destructive">
                                                                Agotado
                                                            </Badge>
                                                        ) : alert.alert_level ===
                                                          'low_stock' ? (
                                                            <Badge className="border-amber-200 bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                                                Stock Bajo
                                                            </Badge>
                                                        ) : (
                                                            <Badge className="border-blue-200 bg-blue-500/15 text-blue-700 dark:text-blue-300">
                                                                Sobrestock
                                                            </Badge>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="font-semibold">
                                                            {alert.product_name}
                                                        </div>
                                                        <div className="font-mono text-xs text-muted-foreground">
                                                            SKU:{' '}
                                                            {alert.product_sku}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        {alert.warehouse_name} (
                                                        {alert.warehouse_code})
                                                    </td>
                                                    <td className="px-4 py-3 text-right font-mono font-bold">
                                                        {alert.current_quantity}{' '}
                                                        {alert.unit_code}
                                                    </td>
                                                    <td className="px-4 py-3 text-right font-mono text-xs text-muted-foreground">
                                                        Mín:{' '}
                                                        {alert.min_quantity} /
                                                        Máx:{' '}
                                                        {alert.max_quantity ??
                                                            '—'}
                                                    </td>
                                                    <td className="px-4 py-3 text-center">
                                                        {item &&
                                                            permissions.can_adjust_stock &&
                                                            !is_read_only && (
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() =>
                                                                        openAdjustStockModal(
                                                                            item,
                                                                            alert.warehouse_id,
                                                                        )
                                                                    }
                                                                    className="h-8 text-xs"
                                                                >
                                                                    Reabastecer
                                                                    / Ajustar
                                                                </Button>
                                                            )}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    ) : (
                                        <tr>
                                            <td
                                                colSpan={6}
                                                className="py-8 text-center text-muted-foreground"
                                            >
                                                No existen alertas de stock
                                                activas. Todas las existencias
                                                se encuentran dentro de sus
                                                umbrales configurados.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Tab: Conteos Físicos */}
                {activeTab === 'counts' && (
                    <div className="rounded-md border bg-card">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-4 py-3">Código</th>
                                        <th className="px-4 py-3">Almacén</th>
                                        <th className="px-4 py-3 text-center">
                                            Ítems
                                        </th>
                                        <th className="px-4 py-3 text-center">
                                            Estado
                                        </th>
                                        <th className="px-4 py-3">Fecha</th>
                                        <th className="px-4 py-3 text-center">
                                            Acciones
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {counts.length > 0 ? (
                                        counts.map((c) => (
                                            <tr
                                                key={c.id}
                                                className="hover:bg-muted/30"
                                            >
                                                <td className="px-4 py-3 font-mono font-semibold">
                                                    {c.count_number}
                                                </td>
                                                <td className="px-4 py-3">
                                                    {c.warehouse.name} (
                                                    {c.warehouse.code})
                                                </td>
                                                <td className="px-4 py-3 text-center font-mono">
                                                    {c.items_count}
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    {c.status ===
                                                    'in_progress' ? (
                                                        <Badge className="border-blue-200 bg-blue-600/15 text-blue-700 dark:text-blue-300">
                                                            {c.status_label}
                                                        </Badge>
                                                    ) : c.status ===
                                                      'completed' ? (
                                                        <Badge className="border-emerald-200 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
                                                            {c.status_label}
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="secondary">
                                                            {c.status_label}
                                                        </Badge>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                                    {new Date(
                                                        c.created_at,
                                                    ).toLocaleString('es-PE', {
                                                        dateStyle: 'short',
                                                        timeStyle: 'short',
                                                    })}
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    <div className="flex items-center justify-center gap-1.5">
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() =>
                                                                openCountDetail(
                                                                    c.id,
                                                                )
                                                            }
                                                            className="h-8 text-xs"
                                                        >
                                                            {c.status ===
                                                                'in_progress' &&
                                                            permissions.can_adjust_stock &&
                                                            !is_read_only
                                                                ? 'Contar / Conciliar'
                                                                : 'Ver Detalle'}
                                                        </Button>
                                                        {c.status ===
                                                            'in_progress' &&
                                                            permissions.can_adjust_stock &&
                                                            !is_read_only && (
                                                                <Button
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    onClick={() =>
                                                                        cancelCount(
                                                                            c,
                                                                        )
                                                                    }
                                                                    className="h-8 text-xs text-destructive"
                                                                >
                                                                    Anular
                                                                </Button>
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
                                                No se han registrado conteos
                                                físicos aún.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Tab: Almacenes y Sedes */}
                {activeTab === 'warehouses' && (
                    <div className="rounded-md border bg-card">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-4 py-3">Código</th>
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
                                                        productos registrados en
                                                        esta sede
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
                                                No hay almacenes configurados en
                                                la empresa.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* Modal: Ajustar Stock / Devoluciones */}
            <Dialog open={adjustModalOpen} onOpenChange={setAdjustModalOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            Ajuste o Devolución de Inventario
                        </DialogTitle>
                        <DialogDescription>
                            Registre ajustes manuales, saldos iniciales o
                            devoluciones con cálculo atómico de Kardex.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={submitAdjustStock} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="adjust_product">Producto *</Label>
                            <select
                                id="adjust_product"
                                value={adjustForm.data.product_id}
                                onChange={(e) => {
                                    const p = stock_items.find(
                                        (item) =>
                                            String(item.id) === e.target.value,
                                    );
                                    adjustForm.setData((prev) => ({
                                        ...prev,
                                        product_id: e.target.value,
                                        unit_cost: p?.cost_price
                                            ? String(p.cost_price)
                                            : prev.unit_cost,
                                    }));
                                }}
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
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
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
                            >
                                <option value="" disabled>
                                    Seleccione un almacén
                                </option>
                                {activeWarehouses.map((wh) => (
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
                                value={adjustForm.data.type}
                                onChange={(e) =>
                                    adjustForm.setData('type', e.target.value)
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
                            >
                                <option value="adjustment_in">
                                    Ajuste Positivo (+ Sobrante / Corrección)
                                </option>
                                <option value="adjustment_out">
                                    Ajuste Negativo (- Merma / Daño / Faltante)
                                </option>
                                <option value="return_in">
                                    Devolución de Cliente (+ Reingreso)
                                </option>
                                <option value="return_out">
                                    Devolución a Proveedor (- Salida)
                                </option>
                                <option value="initial">
                                    Saldo Inicial de Inventario (+)
                                </option>
                            </select>
                            <InputError message={adjustForm.errors.type} />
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
                                placeholder="Ej. Devolución por cambio de talla / Merma..."
                                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs"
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
                                    : 'Confirmar Movimiento'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Modal: Transferir entre Almacenes */}
            <Dialog
                open={transferModalOpen}
                onOpenChange={setTransferModalOpen}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Transferencia entre Almacenes</DialogTitle>
                        <DialogDescription>
                            Traslade existencias entre dos sedes activas en una
                            sola transacción atómica de Kardex.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitTransfer} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label>Producto *</Label>
                            <select
                                value={transferForm.data.product_id}
                                onChange={(e) =>
                                    transferForm.setData(
                                        'product_id',
                                        e.target.value,
                                    )
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                            >
                                <option value="" disabled>
                                    Seleccione producto
                                </option>
                                {stock_items.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.sku} — {p.name}
                                    </option>
                                ))}
                            </select>
                            <InputError
                                message={transferForm.errors.product_id}
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label>Almacén Origen *</Label>
                                <select
                                    value={
                                        transferForm.data.source_warehouse_id
                                    }
                                    onChange={(e) =>
                                        transferForm.setData(
                                            'source_warehouse_id',
                                            e.target.value,
                                        )
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                                >
                                    {activeWarehouses.map((w) => (
                                        <option key={w.id} value={w.id}>
                                            {w.name} ({w.code})
                                        </option>
                                    ))}
                                </select>
                                <InputError
                                    message={
                                        transferForm.errors.source_warehouse_id
                                    }
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label>Almacén Destino *</Label>
                                <select
                                    value={
                                        transferForm.data
                                            .destination_warehouse_id
                                    }
                                    onChange={(e) =>
                                        transferForm.setData(
                                            'destination_warehouse_id',
                                            e.target.value,
                                        )
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                                >
                                    {activeWarehouses.map((w) => (
                                        <option key={w.id} value={w.id}>
                                            {w.name} ({w.code})
                                        </option>
                                    ))}
                                </select>
                                <InputError
                                    message={
                                        transferForm.errors
                                            .destination_warehouse_id
                                    }
                                />
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <Label>Cantidad *</Label>
                            <Input
                                type="number"
                                step="any"
                                min="0.0001"
                                value={transferForm.data.quantity}
                                onChange={(e) =>
                                    transferForm.setData(
                                        'quantity',
                                        e.target.value,
                                    )
                                }
                            />
                            <InputError
                                message={transferForm.errors.quantity}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Notas</Label>
                            <Input
                                value={transferForm.data.notes}
                                onChange={(e) =>
                                    transferForm.setData(
                                        'notes',
                                        e.target.value,
                                    )
                                }
                                placeholder="Ej. Reabastecimiento semanal"
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setTransferModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={transferForm.processing}
                            >
                                {transferForm.processing
                                    ? 'Transfiriendo...'
                                    : 'Confirmar Transferencia'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Modal: Umbrales de Alerta */}
            <Dialog
                open={thresholdsModalOpen}
                onOpenChange={setThresholdsModalOpen}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            Umbrales de Alerta de Stock (Mín / Máx)
                        </DialogTitle>
                        <DialogDescription>
                            Configure los límites de reposición y sobrestock por
                            almacén.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitThresholds} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label>Almacén *</Label>
                            <select
                                value={thresholdsForm.data.warehouse_id}
                                onChange={(e) =>
                                    thresholdsForm.setData(
                                        'warehouse_id',
                                        e.target.value,
                                    )
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                            >
                                {warehouses.map((w) => (
                                    <option key={w.id} value={w.id}>
                                        {w.name} ({w.code})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label>Stock Mínimo *</Label>
                                <Input
                                    type="number"
                                    step="any"
                                    min="0"
                                    value={thresholdsForm.data.min_quantity}
                                    onChange={(e) =>
                                        thresholdsForm.setData(
                                            'min_quantity',
                                            e.target.value,
                                        )
                                    }
                                />
                                <InputError
                                    message={thresholdsForm.errors.min_quantity}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label>Stock Máximo (Opcional)</Label>
                                <Input
                                    type="number"
                                    step="any"
                                    min="0"
                                    value={thresholdsForm.data.max_quantity}
                                    onChange={(e) =>
                                        thresholdsForm.setData(
                                            'max_quantity',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Sin límite"
                                />
                                <InputError
                                    message={thresholdsForm.errors.max_quantity}
                                />
                            </div>
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setThresholdsModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={thresholdsForm.processing}
                            >
                                Guardar Umbrales
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Modal: Nuevo Conteo Físico */}
            <Dialog
                open={newCountModalOpen}
                onOpenChange={setNewCountModalOpen}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Iniciar Conteo Físico</DialogTitle>
                        <DialogDescription>
                            Se tomará una fotografía del stock teórico actual en
                            el almacén seleccionado para conciliarlo contra el
                            conteo real.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitNewCount} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label>Almacén *</Label>
                            <select
                                value={newCountForm.data.warehouse_id}
                                onChange={(e) =>
                                    newCountForm.setData(
                                        'warehouse_id',
                                        e.target.value,
                                    )
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                            >
                                {activeWarehouses.map((w) => (
                                    <option key={w.id} value={w.id}>
                                        {w.name} ({w.code})
                                    </option>
                                ))}
                            </select>
                            <InputError
                                message={newCountForm.errors.warehouse_id}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Observaciones</Label>
                            <Input
                                value={newCountForm.data.notes}
                                onChange={(e) =>
                                    newCountForm.setData(
                                        'notes',
                                        e.target.value,
                                    )
                                }
                                placeholder="Ej. Inventario general de cierre mensual"
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setNewCountModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={newCountForm.processing}
                            >
                                {newCountForm.processing
                                    ? 'Iniciando...'
                                    : 'Iniciar Conteo'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Modal: Detalle y Conciliación de Conteo Físico */}
            <Dialog open={countDetailOpen} onOpenChange={setCountDetailOpen}>
                <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-4xl">
                    <DialogHeader>
                        <DialogTitle>
                            Conteo Físico {activeCount?.count_number}
                        </DialogTitle>
                        <DialogDescription>
                            {activeCount
                                ? `${activeCount.warehouse.name} (${activeCount.warehouse.code}) — Estado: ${activeCount.status_label}`
                                : 'Cargando detalle...'}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="flex-1 overflow-y-auto">
                        {countLoading || !activeCount ? (
                            <div className="py-10 text-center text-sm text-muted-foreground">
                                Cargando ítems del conteo...
                            </div>
                        ) : (
                            <table className="w-full text-left text-xs">
                                <thead className="border-b bg-muted/40 font-semibold text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-3 py-2">Producto</th>
                                        <th className="px-3 py-2 text-right">
                                            Sistema
                                        </th>
                                        <th className="px-3 py-2 text-right">
                                            Contado Físico
                                        </th>
                                        <th className="px-3 py-2 text-right">
                                            Diferencia
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {activeCount.items.map((item) => {
                                        const inputVal =
                                            countInputs[item.product_id]
                                                ?.quantity ?? '';
                                        const numericCounted =
                                            activeCount.status === 'in_progress'
                                                ? Number(inputVal || 0)
                                                : (item.counted_quantity ?? 0);
                                        const diff =
                                            numericCounted -
                                            item.system_quantity;
                                        return (
                                            <tr key={item.id}>
                                                <td className="px-3 py-2">
                                                    <div className="font-semibold">
                                                        {item.product_name}
                                                    </div>
                                                    <div className="font-mono text-[10px] text-muted-foreground">
                                                        {item.product_sku} (
                                                        {item.unit_code})
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2 text-right font-mono">
                                                    {item.system_quantity}
                                                </td>
                                                <td className="px-3 py-2 text-right">
                                                    {activeCount.status ===
                                                        'in_progress' &&
                                                    permissions.can_adjust_stock &&
                                                    !is_read_only ? (
                                                        <Input
                                                            type="number"
                                                            step="any"
                                                            min="0"
                                                            value={inputVal}
                                                            onChange={(e) =>
                                                                setCountInputs(
                                                                    (prev) => ({
                                                                        ...prev,
                                                                        [item.product_id]:
                                                                            {
                                                                                quantity:
                                                                                    e
                                                                                        .target
                                                                                        .value,
                                                                                notes:
                                                                                    prev[
                                                                                        item
                                                                                            .product_id
                                                                                    ]
                                                                                        ?.notes ||
                                                                                    '',
                                                                            },
                                                                    }),
                                                                )
                                                            }
                                                            className="ml-auto h-8 w-28 text-right font-mono"
                                                        />
                                                    ) : (
                                                        <span className="font-mono font-semibold">
                                                            {item.counted_quantity ??
                                                                '—'}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2 text-right font-mono font-semibold">
                                                    <span
                                                        className={
                                                            diff > 0
                                                                ? 'text-emerald-600'
                                                                : diff < 0
                                                                  ? 'text-destructive'
                                                                  : 'text-muted-foreground'
                                                        }
                                                    >
                                                        {diff > 0 ? '+' : ''}
                                                        {diff.toFixed(2)}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        )}
                    </div>
                    <DialogFooter className="border-t pt-2">
                        <Button
                            variant="outline"
                            onClick={() => setCountDetailOpen(false)}
                        >
                            Cerrar
                        </Button>
                        {activeCount?.status === 'in_progress' &&
                            permissions.can_adjust_stock &&
                            !is_read_only && (
                                <>
                                    <Button
                                        variant="secondary"
                                        disabled={countSaving}
                                        onClick={() => saveCountItems(false)}
                                    >
                                        Guardar Avance
                                    </Button>
                                    <Button
                                        disabled={countSaving}
                                        onClick={() => saveCountItems(true)}
                                    >
                                        {countSaving
                                            ? 'Conciliando...'
                                            : 'Conciliar y Cerrar Conteo'}
                                    </Button>
                                </>
                            )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal: Auditoría de Consistencia */}
            <Dialog
                open={consistencyModalOpen}
                onOpenChange={setConsistencyModalOpen}
            >
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <ShieldCheck className="h-5 w-5 text-emerald-600" />
                            Consistencia de Movimientos y Kardex
                        </DialogTitle>
                        <DialogDescription>
                            Verificación matemática de la cadena histórica de
                            movimientos frente a los saldos actuales.
                        </DialogDescription>
                    </DialogHeader>
                    {consistencyLoading ? (
                        <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                            <RefreshCw className="h-4 w-4 animate-spin" />
                            Verificando integridad del Kardex...
                        </div>
                    ) : consistencyReport ? (
                        <div className="space-y-3 text-sm">
                            <div
                                className={`rounded-md border p-3 ${
                                    consistencyReport.is_consistent
                                        ? 'border-emerald-300 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                        : 'border-destructive/50 bg-destructive/10 text-destructive'
                                }`}
                            >
                                {consistencyReport.is_consistent
                                    ? 'Inventario 100% consistente: todos los saldos coinciden con la suma cronológica del Kardex.'
                                    : `Se detectaron ${consistencyReport.discrepancies.length} discrepancia(s) entre Kardex y saldos.`}
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                                <div className="rounded border p-2">
                                    Pares Producto/Almacén:{' '}
                                    <strong className="text-foreground">
                                        {consistencyReport.checked_pairs}
                                    </strong>
                                </div>
                                <div className="rounded border p-2">
                                    Movimientos auditados:{' '}
                                    <strong className="text-foreground">
                                        {consistencyReport.checked_movements}
                                    </strong>
                                </div>
                            </div>
                        </div>
                    ) : null}
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setConsistencyModalOpen(false)}
                        >
                            Cerrar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal: Kardex de Producto */}
            <Dialog open={kardexModalOpen} onOpenChange={setKardexModalOpen}>
                <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-4xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2">
                                <History className="h-5 w-5 text-primary" />
                                Kardex Físico Valorado
                            </span>
                            {kardexConsistency && (
                                <Badge
                                    className={
                                        kardexConsistency.is_consistent
                                            ? 'border-emerald-200 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
                                            : 'border-destructive bg-destructive/15 text-destructive'
                                    }
                                >
                                    {kardexConsistency.is_consistent
                                        ? 'Kardex Consistente'
                                        : 'Discrepancia Detectada'}
                                </Badge>
                            )}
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

                    {/* Kardex Filters */}
                    {selectedProductKardex && (
                        <div className="flex flex-wrap gap-2 pb-1">
                            <select
                                value={kardexWarehouseFilter}
                                onChange={(e) => {
                                    setKardexWarehouseFilter(e.target.value);
                                    void fetchKardex(
                                        selectedProductKardex.id,
                                        e.target.value,
                                        kardexTypeFilter,
                                    );
                                }}
                                className="flex h-8 rounded-md border border-input bg-background px-2 text-xs"
                            >
                                <option value="all">Todos los Almacenes</option>
                                {warehouses.map((w) => (
                                    <option key={w.id} value={w.id}>
                                        {w.name} ({w.code})
                                    </option>
                                ))}
                            </select>

                            <select
                                value={kardexTypeFilter}
                                onChange={(e) => {
                                    setKardexTypeFilter(e.target.value);
                                    void fetchKardex(
                                        selectedProductKardex.id,
                                        kardexWarehouseFilter,
                                        e.target.value,
                                    );
                                }}
                                className="flex h-8 rounded-md border border-input bg-background px-2 text-xs"
                            >
                                <option value="all">Todos los Tipos</option>
                                <option value="initial">Saldo Inicial</option>
                                <option value="purchase">Compras</option>
                                <option value="sale">Ventas</option>
                                <option value="adjustment_in">
                                    Ajuste (+)
                                </option>
                                <option value="adjustment_out">
                                    Ajuste (-)
                                </option>
                                <option value="return_in">
                                    Devolución Cliente (+)
                                </option>
                                <option value="return_out">
                                    Devolución Proveedor (-)
                                </option>
                                <option value="count_in">Conteo (+)</option>
                                <option value="count_out">Conteo (-)</option>
                                <option value="transfer_in">
                                    Transferencia (+)
                                </option>
                                <option value="transfer_out">
                                    Transferencia (-)
                                </option>
                            </select>
                        </div>
                    )}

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
                                No se encontraron movimientos en el Kardex para
                                los filtros seleccionados.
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
                                className="cursor-pointer text-sm leading-none font-medium"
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
