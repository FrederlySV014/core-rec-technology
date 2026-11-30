import { router } from '@inertiajs/react';
import { BellRing, History, Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
    formatInventoryQty,
    type InventoryFilters,
    type StockItem,
    type WarehouseItem,
} from '@/components/company/inventory/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { index as inventoryIndexRoute } from '@/routes/company/inventory';

interface StocksTabProps {
    companySlug: string;
    locale: string;
    warehouses: WarehouseItem[];
    stockItems: StockItem[];
    filters: InventoryFilters;
    canAdjustStock: boolean;
    isReadOnly: boolean;
    onOpenKardex: (item: StockItem) => void;
    onOpenAdjust: (item: StockItem, warehouseId?: number) => void;
    onOpenThresholds: (item: StockItem, warehouseId?: number) => void;
}

export function StocksTab({
    companySlug,
    locale,
    warehouses,
    stockItems,
    filters,
    canAdjustStock,
    isReadOnly,
    onOpenKardex,
    onOpenAdjust,
    onOpenThresholds,
}: StocksTabProps) {
    const [searchQuery, setSearchQuery] = useState(filters.search || '');
    const [warehouseFilter, setWarehouseFilter] = useState<string>(
        filters.warehouse_id ? String(filters.warehouse_id) : 'all',
    );
    const [statusFilter, setStatusFilter] = useState<string>(
        filters.status || 'all',
    );

    useEffect(() => {
        setSearchQuery(filters.search || '');
        setWarehouseFilter(
            filters.warehouse_id ? String(filters.warehouse_id) : 'all',
        );
        setStatusFilter(filters.status || 'all');
    }, [filters.search, filters.warehouse_id, filters.status]);

    const applyFilters = (
        newSearch?: string,
        newWarehouse?: string,
        newStatus?: string,
    ) => {
        const queryParams: Record<string, string> = {};
        const q = newSearch !== undefined ? newSearch : searchQuery;
        const w = newWarehouse !== undefined ? newWarehouse : warehouseFilter;
        const s = newStatus !== undefined ? newStatus : statusFilter;

        if (q.trim()) {
            queryParams.search = q.trim();
        }
        if (w !== 'all') {
            queryParams.warehouse_id = w;
        }
        if (s !== 'all') {
            queryParams.status = s;
        }

        router.get(inventoryIndexRoute.url(companySlug), queryParams, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const filteredItems = useMemo(() => {
        return stockItems.filter((item) => {
            const needle = searchQuery.trim().toLowerCase();
            const matchesSearch =
                needle === '' ||
                item.name.toLowerCase().includes(needle) ||
                item.sku.toLowerCase().includes(needle) ||
                (item.category?.name &&
                    item.category.name.toLowerCase().includes(needle));

            if (!matchesSearch) {
                return false;
            }

            if (warehouseFilter !== 'all') {
                const wId = Number(warehouseFilter);
                if (!item.stocks.some((s) => s.warehouse_id === wId)) {
                    return false;
                }
            }

            if (statusFilter === 'low_stock') {
                return item.has_low_stock;
            }
            if (statusFilter === 'out_of_stock') {
                return item.is_out_of_stock;
            }
            if (statusFilter === 'over_stock') {
                return item.has_over_stock;
            }
            if (statusFilter === 'in_stock') {
                return !item.is_out_of_stock;
            }

            return true;
        });
    }, [stockItems, searchQuery, warehouseFilter, statusFilter]);

    const selectedWarehouseId =
        warehouseFilter !== 'all' ? Number(warehouseFilter) : null;

    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative max-w-sm flex-1">
                    <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Buscar por SKU, producto o categoría..."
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
                        value={warehouseFilter}
                        onChange={(e) => {
                            setWarehouseFilter(e.target.value);
                            applyFilters(undefined, e.target.value, undefined);
                        }}
                        className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                    >
                        <option value="all">Todos los Almacenes</option>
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
                            applyFilters(undefined, undefined, e.target.value);
                        }}
                        className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                    >
                        <option value="all">Cualquier Estado</option>
                        <option value="in_stock">Con Existencia</option>
                        <option value="low_stock">Stock Bajo Alerta</option>
                        <option value="over_stock">Sobrestock</option>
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
                                <th className="px-4 py-3">Producto / SKU</th>
                                <th className="px-4 py-3">Categoría</th>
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
                            {filteredItems.length > 0 ? (
                                filteredItems.map((item) => (
                                    <tr
                                        key={item.id}
                                        className="transition-colors hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3">
                                            <div className="font-semibold text-foreground">
                                                {item.name}
                                            </div>
                                            <div className="mt-0.5 font-mono text-xs text-muted-foreground">
                                                SKU: {item.sku}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-muted-foreground">
                                            {item.category?.name || '—'}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <div className="font-mono text-base font-semibold">
                                                {formatInventoryQty(
                                                    item.total_stock,
                                                    locale,
                                                )}{' '}
                                                <span className="font-sans text-xs text-muted-foreground">
                                                    {item.unit_of_measure.code}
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
                                            {item.stocks.length > 0 ? (
                                                <div className="flex flex-wrap gap-1.5">
                                                    {item.stocks.map((s) => {
                                                        const isHighlighted =
                                                            selectedWarehouseId ===
                                                            s.warehouse_id;

                                                        return (
                                                            <div
                                                                key={
                                                                    s.warehouse_id
                                                                }
                                                                className={`flex items-center gap-1.5 rounded border px-2 py-1 text-xs ${
                                                                    isHighlighted
                                                                        ? 'border-primary/60 bg-primary/5'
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
                                                                              : s.is_over_stock
                                                                                ? 'font-semibold text-blue-600 dark:text-blue-400'
                                                                                : 'text-foreground'
                                                                    }`}
                                                                >
                                                                    {formatInventoryQty(
                                                                        s.current_quantity,
                                                                        locale,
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
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <span className="text-xs text-muted-foreground">
                                                    Sin movimientos en almacenes
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <div className="flex items-center justify-center gap-1">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() =>
                                                        onOpenKardex(item)
                                                    }
                                                    className="h-8 gap-1 text-xs"
                                                >
                                                    <History className="h-3.5 w-3.5" />
                                                    Kardex
                                                </Button>
                                                {canAdjustStock &&
                                                    !isReadOnly && (
                                                        <>
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() =>
                                                                    onOpenAdjust(
                                                                        item,
                                                                        selectedWarehouseId ??
                                                                            undefined,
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
                                                                    onOpenThresholds(
                                                                        item,
                                                                        selectedWarehouseId ??
                                                                            undefined,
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
                                        No se encontraron productos físicos que
                                        coincidan con los filtros aplicados.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
