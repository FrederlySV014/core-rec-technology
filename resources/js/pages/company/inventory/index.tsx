import { Head, Link, router, setLayoutProps } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    ArrowLeftRight,
    BellRing,
    Boxes,
    ClipboardCheck,
    Coins,
    Loader2,
    ShieldCheck,
    SlidersHorizontal,
    Sparkles,
    Warehouse as WarehouseIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AlertsTab } from '@/components/company/inventory/alerts-tab';
import {
    CountDetailDialog,
    NewCountDialog,
} from '@/components/company/inventory/count-dialogs';
import { CountsTab } from '@/components/company/inventory/counts-tab';
import {
    ConsistencyDialog,
    KardexDialog,
} from '@/components/company/inventory/kardex-consistency-dialogs';
import {
    AdjustStockDialog,
    ThresholdsDialog,
    TransferStockDialog,
    WarehouseFormDialog,
} from '@/components/company/inventory/stock-operations-dialogs';
import { StocksTab } from '@/components/company/inventory/stocks-tab';
import {
    DEFAULT_INVENTORY_CURRENCY,
    formatInventoryMoney,
    formatInventoryQty,
    type CountSummary,
    type InventoryCompany,
    type InventoryFilters,
    type InventoryPermissions,
    type InventoryStats,
    type StockAlertItem,
    type StockItem,
    type WarehouseItem,
} from '@/components/company/inventory/types';
import { WarehousesTab } from '@/components/company/inventory/warehouses-tab';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { workspace } from '@/routes/company';
import {
    bootstrapDefaultWarehouse as bootstrapDefaultWarehouseRoute,
    index as inventoryIndexRoute,
} from '@/routes/company/inventory';

interface InventoryProps {
    company: InventoryCompany;
    warehouses: WarehouseItem[];
    stock_items: StockItem[];
    alerts: StockAlertItem[];
    counts: CountSummary[];
    filters: InventoryFilters;
    stats: InventoryStats;
    permissions: InventoryPermissions;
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
    const [bootstrapping, setBootstrapping] = useState(false);

    // Modals
    const [adjustModalOpen, setAdjustModalOpen] = useState(false);
    const [adjustInitialProduct, setAdjustInitialProduct] =
        useState<StockItem | null>(null);
    const [adjustInitialWarehouseId, setAdjustInitialWarehouseId] = useState<
        number | undefined
    >(undefined);

    const [transferModalOpen, setTransferModalOpen] = useState(false);

    const [thresholdsModalOpen, setThresholdsModalOpen] = useState(false);
    const [thresholdsProduct, setThresholdsProduct] =
        useState<StockItem | null>(null);
    const [thresholdsWarehouseId, setThresholdsWarehouseId] = useState<
        number | undefined
    >(undefined);

    const [warehouseModalOpen, setWarehouseModalOpen] = useState(false);
    const [editingWarehouse, setEditingWarehouse] =
        useState<WarehouseItem | null>(null);

    const [newCountModalOpen, setNewCountModalOpen] = useState(false);
    const [countDetailOpen, setCountDetailOpen] = useState(false);
    const [selectedCountId, setSelectedCountId] = useState<number | null>(null);

    const [consistencyModalOpen, setConsistencyModalOpen] = useState(false);
    const [kardexModalOpen, setKardexModalOpen] = useState(false);
    const [selectedKardexProduct, setSelectedKardexProduct] =
        useState<StockItem | null>(null);

    const displayName = company.trade_name || company.legal_name;
    const currency = company.currency ?? DEFAULT_INVENTORY_CURRENCY;

    useEffect(() => {
        setLayoutProps({
            breadcrumbs: [
                {
                    title: displayName,
                    href: workspace.url(company.slug),
                },
                {
                    title: 'Inventario & Kardex',
                    href: inventoryIndexRoute.url(company.slug),
                },
            ],
        });
    }, [company.slug, displayName]);

    const activeWarehouses = useMemo(
        () => warehouses.filter((w) => w.is_active),
        [warehouses],
    );

    const needsWarehouseBootstrap =
        warehouses.length === 0 &&
        permissions.can_manage_warehouses &&
        !is_read_only;

    const handleBootstrapDefaultWarehouse = () => {
        setBootstrapping(true);
        router.post(
            bootstrapDefaultWarehouseRoute.url(company.slug),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Almacén principal inicializado.');
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo inicializar el almacén principal.',
                    );
                },
                onFinish: () => setBootstrapping(false),
            },
        );
    };

    const openAdjustModal = (product?: StockItem, warehouseId?: number) => {
        setAdjustInitialProduct(product ?? null);
        setAdjustInitialWarehouseId(warehouseId);
        setAdjustModalOpen(true);
    };

    const openThresholdsModal = (product: StockItem, warehouseId?: number) => {
        setThresholdsProduct(product);
        setThresholdsWarehouseId(warehouseId);
        setThresholdsModalOpen(true);
    };

    const openCreateWarehouse = () => {
        setEditingWarehouse(null);
        setWarehouseModalOpen(true);
    };

    const openEditWarehouse = (warehouse: WarehouseItem) => {
        setEditingWarehouse(warehouse);
        setWarehouseModalOpen(true);
    };

    const openKardex = (product: StockItem) => {
        setSelectedKardexProduct(product);
        setKardexModalOpen(true);
    };

    const openCountDetail = (countId: number) => {
        setSelectedCountId(countId);
        setCountDetailOpen(true);
    };

    return (
        <>
            <Head title={`Inventario & Kardex - ${displayName}`} />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Boxes className="h-5 w-5 text-primary" />
                            <h1 className="text-2xl font-bold tracking-tight">
                                Inventario & Kardex
                            </h1>
                            <Badge
                                variant="outline"
                                className="font-mono text-xs"
                            >
                                {currency.code}
                            </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {company.legal_name} • Existencias multisede,
                            transferencias, alertas, conteos físicos y Kardex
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
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setConsistencyModalOpen(true)}
                            className="gap-1.5"
                            title="Auditar consistencia matemática entre Kardex y saldos"
                        >
                            <ShieldCheck className="h-4 w-4 text-emerald-600" />
                            Consistencia
                        </Button>
                        {permissions.can_manage_warehouses && !is_read_only && (
                            <Button
                                variant="outline"
                                size="sm"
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
                                    size="sm"
                                    onClick={() => setTransferModalOpen(true)}
                                    className="gap-1.5"
                                >
                                    <ArrowLeftRight className="h-4 w-4" />
                                    Transferir
                                </Button>
                            )}
                        {permissions.can_adjust_stock &&
                            !is_read_only &&
                            activeWarehouses.length >= 1 && (
                                <>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                            setNewCountModalOpen(true)
                                        }
                                        className="gap-1.5"
                                    >
                                        <ClipboardCheck className="h-4 w-4" />
                                        Conteo Físico
                                    </Button>
                                    <Button
                                        size="sm"
                                        onClick={() => openAdjustModal()}
                                        className="gap-1.5"
                                    >
                                        <SlidersHorizontal className="h-4 w-4" />
                                        Ajustar / Devolver
                                    </Button>
                                </>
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
                            Puedes consultar existencias, alertas, conteos y
                            Kardex, pero registrar ajustes, transferencias o
                            almacenes está pausado hasta regularizar la
                            licencia.
                        </p>
                    </div>
                )}

                {needsWarehouseBootstrap && (
                    <Card className="border-emerald-500/40 bg-emerald-500/5">
                        <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between">
                            <div className="space-y-1">
                                <p className="flex items-center gap-2 text-sm font-semibold">
                                    <Sparkles className="h-4 w-4 text-emerald-600" />
                                    Inicializar Almacén Principal
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    Aún no existen almacenes en esta empresa.
                                    Crea con un clic el almacén principal a
                                    partir de tu sede configurada para habilitar
                                    ajustes, conteos y compras.
                                </p>
                            </div>
                            <Button
                                size="sm"
                                disabled={bootstrapping}
                                onClick={handleBootstrapDefaultWarehouse}
                                className="gap-1.5"
                            >
                                {bootstrapping ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <Sparkles className="h-4 w-4" />
                                )}
                                Inicializar Almacén Principal
                            </Button>
                        </CardContent>
                    </Card>
                )}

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
                                {formatInventoryQty(
                                    stats.total_quantity,
                                    currency.locale,
                                )}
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
                                {formatInventoryMoney(
                                    stats.inventory_valuation,
                                    currency,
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

                {activeTab === 'stocks' && (
                    <StocksTab
                        companySlug={company.slug}
                        locale={currency.locale}
                        warehouses={warehouses}
                        stockItems={stock_items}
                        filters={filters}
                        canAdjustStock={permissions.can_adjust_stock}
                        isReadOnly={is_read_only}
                        onOpenKardex={openKardex}
                        onOpenAdjust={openAdjustModal}
                        onOpenThresholds={openThresholdsModal}
                    />
                )}

                {activeTab === 'alerts' && (
                    <AlertsTab
                        locale={currency.locale}
                        alerts={alerts}
                        stockItems={stock_items}
                        canAdjustStock={permissions.can_adjust_stock}
                        isReadOnly={is_read_only}
                        onOpenAdjust={openAdjustModal}
                        onOpenThresholds={openThresholdsModal}
                    />
                )}

                {activeTab === 'counts' && (
                    <CountsTab
                        companySlug={company.slug}
                        locale={currency.locale}
                        counts={counts}
                        canAdjustStock={permissions.can_adjust_stock}
                        isReadOnly={is_read_only}
                        onOpenDetail={openCountDetail}
                    />
                )}

                {activeTab === 'warehouses' && (
                    <WarehousesTab
                        companySlug={company.slug}
                        warehouses={warehouses}
                        canManageWarehouses={permissions.can_manage_warehouses}
                        isReadOnly={is_read_only}
                        bootstrapping={bootstrapping}
                        onOpenEdit={openEditWarehouse}
                        onOpenCreate={openCreateWarehouse}
                        onBootstrapDefault={handleBootstrapDefaultWarehouse}
                    />
                )}
            </div>

            <AdjustStockDialog
                open={adjustModalOpen}
                onOpenChange={setAdjustModalOpen}
                companySlug={company.slug}
                currency={currency}
                stockItems={stock_items}
                activeWarehouses={activeWarehouses}
                initialProduct={adjustInitialProduct}
                initialWarehouseId={adjustInitialWarehouseId}
            />

            <TransferStockDialog
                open={transferModalOpen}
                onOpenChange={setTransferModalOpen}
                companySlug={company.slug}
                locale={currency.locale}
                stockItems={stock_items}
                activeWarehouses={activeWarehouses}
            />

            <ThresholdsDialog
                open={thresholdsModalOpen}
                onOpenChange={setThresholdsModalOpen}
                companySlug={company.slug}
                product={thresholdsProduct}
                warehouses={warehouses}
                initialWarehouseId={thresholdsWarehouseId}
            />

            <WarehouseFormDialog
                open={warehouseModalOpen}
                onOpenChange={setWarehouseModalOpen}
                companySlug={company.slug}
                editingWarehouse={editingWarehouse}
                existingCount={warehouses.length}
            />

            <NewCountDialog
                open={newCountModalOpen}
                onOpenChange={setNewCountModalOpen}
                companySlug={company.slug}
                activeWarehouses={activeWarehouses}
                stockItems={stock_items}
                onCreated={() => setActiveTab('counts')}
            />

            <CountDetailDialog
                open={countDetailOpen}
                onOpenChange={setCountDetailOpen}
                companySlug={company.slug}
                locale={currency.locale}
                countId={selectedCountId}
                canAdjustStock={permissions.can_adjust_stock}
                isReadOnly={is_read_only}
            />

            <ConsistencyDialog
                open={consistencyModalOpen}
                onOpenChange={setConsistencyModalOpen}
                companySlug={company.slug}
            />

            <KardexDialog
                open={kardexModalOpen}
                onOpenChange={setKardexModalOpen}
                companySlug={company.slug}
                currency={currency}
                product={selectedKardexProduct}
                warehouses={warehouses}
            />
        </>
    );
}
