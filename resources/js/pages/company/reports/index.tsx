import { Head, Link, router, setLayoutProps } from '@inertiajs/react';
import {
    ArrowLeft,
    BarChart3,
    Boxes,
    Calendar,
    FileCheck2,
    Filter,
    Printer,
    TrendingUp,
    Truck,
    Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { InventoryReportTab } from '@/components/company/reports/inventory-report-tab';
import { ProfitabilityReportTab } from '@/components/company/reports/profitability-report-tab';
import { PurchasesReportTab } from '@/components/company/reports/purchases-report-tab';
import { SalesReportTab } from '@/components/company/reports/sales-report-tab';
import { SunatLedgerTab } from '@/components/company/reports/sunat-ledger-tab';
import {
    DEFAULT_REPORT_CURRENCY,
    type InventoryReportData,
    type ProfitabilityReportData,
    type PurchasesReportData,
    type ReportCompany,
    type ReportFilters,
    type ReportsPermissions,
    type ReportTabKey,
    type ReportWarehouseOption,
    type SalesReportData,
    type SunatLedgerReportData,
} from '@/components/company/reports/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { workspace } from '@/routes/company';
import {
    exportMethod as reportsExportRoute,
    index as reportsIndexRoute,
} from '@/routes/company/reports';

interface ReportsIndexProps {
    company: ReportCompany;
    filters: ReportFilters;
    warehouses: ReportWarehouseOption[];
    permissions: ReportsPermissions;
    sales_report: SalesReportData | null;
    profitability_report: ProfitabilityReportData | null;
    inventory_report: InventoryReportData | null;
    purchases_report: PurchasesReportData | null;
    sunat_report: SunatLedgerReportData | null;
    is_read_only?: boolean;
}

function formatIsoDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

export default function ReportsIndex({
    company,
    filters,
    warehouses,
    permissions,
    sales_report,
    profitability_report,
    inventory_report,
    purchases_report,
    sunat_report,
    is_read_only = false,
}: ReportsIndexProps) {
    const currency = company.currency ?? DEFAULT_REPORT_CURRENCY;
    const displayName = company.trade_name || company.legal_name;

    const [dateFrom, setDateFrom] = useState(filters.date_from);
    const [dateTo, setDateTo] = useState(filters.date_to);
    const [warehouseId, setWarehouseId] = useState<string>(
        filters.warehouse_id ? String(filters.warehouse_id) : '',
    );
    const [channel, setChannel] = useState<ReportFilters['channel']>(
        filters.channel,
    );
    const [activeTab, setActiveTab] = useState<ReportTabKey>(filters.tab);

    useEffect(() => {
        setDateFrom(filters.date_from);
        setDateTo(filters.date_to);
        setWarehouseId(
            filters.warehouse_id ? String(filters.warehouse_id) : '',
        );
        setChannel(filters.channel);
        setActiveTab(filters.tab);
    }, [filters]);

    useEffect(() => {
        setLayoutProps({
            breadcrumbs: [
                {
                    title: displayName,
                    href: workspace.url(company.slug),
                },
                {
                    title: 'Reportes y Analítica',
                    href: reportsIndexRoute.url(company.slug),
                },
            ],
        });
    }, [company.slug, displayName]);

    const buildQuery = (
        overrides?: Partial<{
            date_from: string;
            date_to: string;
            warehouse_id: string;
            channel: ReportFilters['channel'];
            tab: ReportTabKey;
        }>,
    ): Record<string, string> => {
        const nextDateFrom = overrides?.date_from ?? dateFrom;
        const nextDateTo = overrides?.date_to ?? dateTo;
        const nextWarehouseId = overrides?.warehouse_id ?? warehouseId;
        const nextChannel = overrides?.channel ?? channel;
        const nextTab = overrides?.tab ?? activeTab;

        const query: Record<string, string> = {
            date_from: nextDateFrom,
            date_to: nextDateTo,
            channel: nextChannel,
            tab: nextTab,
        };

        if (nextWarehouseId !== '') {
            query.warehouse_id = nextWarehouseId;
        }

        return query;
    };

    const applyFilters = (
        overrides?: Partial<{
            date_from: string;
            date_to: string;
            warehouse_id: string;
            channel: ReportFilters['channel'];
            tab: ReportTabKey;
        }>,
    ) => {
        router.get(reportsIndexRoute.url(company.slug), buildQuery(overrides), {
            preserveState: true,
            preserveScroll: true,
        });
    };

    const applyDatePreset = (
        preset: 'today' | 'last_7' | 'last_30' | 'this_month' | 'last_month',
    ) => {
        const now = new Date();
        let start = new Date(now);
        let end = new Date(now);

        if (preset === 'last_7') {
            start.setDate(now.getDate() - 6);
        } else if (preset === 'last_30') {
            start.setDate(now.getDate() - 29);
        } else if (preset === 'this_month') {
            start = new Date(now.getFullYear(), now.getMonth(), 1);
        } else if (preset === 'last_month') {
            start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            end = new Date(now.getFullYear(), now.getMonth(), 0);
        }

        const nextFrom = formatIsoDate(start);
        const nextTo = formatIsoDate(end);
        setDateFrom(nextFrom);
        setDateTo(nextTo);

        applyFilters({ date_from: nextFrom, date_to: nextTo });
    };

    const handleTabChange = (tab: ReportTabKey) => {
        setActiveTab(tab);
        applyFilters({ tab });
    };

    const exportQuery = buildQuery();
    const buildExportUrl = (
        dataset:
            | 'sales'
            | 'profitability'
            | 'inventory_valuation'
            | 'stock_movements'
            | 'purchases'
            | 'sunat_ledger',
    ) =>
        reportsExportRoute.url(
            { company: company.slug, dataset },
            { query: exportQuery },
        );

    const tabs: Array<{
        key: ReportTabKey;
        label: string;
        visible: boolean;
        icon: typeof TrendingUp;
    }> = [
        {
            key: 'sales',
            label: 'Ventas',
            visible:
                permissions.can_view_sales_reports && sales_report !== null,
            icon: TrendingUp,
        },
        {
            key: 'profitability',
            label: 'Rentabilidad',
            visible:
                permissions.can_view_sales_reports &&
                profitability_report !== null,
            icon: Wallet,
        },
        {
            key: 'inventory',
            label: 'Inventario y Kardex',
            visible:
                permissions.can_view_inventory_reports &&
                inventory_report !== null,
            icon: Boxes,
        },
        {
            key: 'purchases',
            label: 'Compras',
            visible:
                permissions.can_view_sales_reports &&
                purchases_report !== null,
            icon: Truck,
        },
        {
            key: 'sunat',
            label: 'Registro SUNAT',
            visible:
                permissions.can_view_sales_reports && sunat_report !== null,
            icon: FileCheck2,
        },
    ];

    return (
        <>
            <Head title={`Reportes y Analítica — ${displayName}`} />

            <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <BarChart3 className="h-6 w-6 text-primary" />
                            <h1 className="text-2xl font-bold tracking-tight">
                                Reportes y Analítica Empresarial
                            </h1>
                            <Badge variant="outline">{currency.code}</Badge>
                            {is_read_only && (
                                <Badge variant="secondary">Solo lectura</Badge>
                            )}
                        </div>
                        <p className="text-sm text-muted-foreground">
                            Analítica consolidada de ventas, márgenes, compras,
                            valorización Kardex y registro tributario SUNAT.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 print:hidden">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => window.print()}
                        >
                            <Printer className="mr-1.5 h-4 w-4" />
                            Imprimir / PDF
                        </Button>
                        <Button variant="ghost" size="sm" asChild>
                            <Link href={workspace(company.slug)}>
                                <ArrowLeft className="mr-1.5 h-4 w-4" />
                                Espacio Comercial
                            </Link>
                        </Button>
                    </div>
                </div>

                {/* Filters Bar */}
                <Card className="shadow-xs print:hidden">
                    <CardContent className="space-y-4 pt-5">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                                <Calendar className="h-3.5 w-3.5" />
                                Rangos rápidos:
                            </span>
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="h-7 px-2.5 text-xs"
                                onClick={() => applyDatePreset('today')}
                            >
                                Hoy
                            </Button>
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="h-7 px-2.5 text-xs"
                                onClick={() => applyDatePreset('last_7')}
                            >
                                Últimos 7 días
                            </Button>
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="h-7 px-2.5 text-xs"
                                onClick={() => applyDatePreset('last_30')}
                            >
                                Últimos 30 días
                            </Button>
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="h-7 px-2.5 text-xs"
                                onClick={() => applyDatePreset('this_month')}
                            >
                                Mes actual
                            </Button>
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="h-7 px-2.5 text-xs"
                                onClick={() => applyDatePreset('last_month')}
                            >
                                Mes anterior
                            </Button>
                        </div>

                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                applyFilters();
                            }}
                            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
                        >
                            <div className="space-y-1">
                                <Label htmlFor="report-date-from" className="text-xs">
                                    Desde
                                </Label>
                                <Input
                                    id="report-date-from"
                                    type="date"
                                    value={dateFrom}
                                    onChange={(e) =>
                                        setDateFrom(e.target.value)
                                    }
                                    className="h-9 text-xs"
                                />
                            </div>

                            <div className="space-y-1">
                                <Label htmlFor="report-date-to" className="text-xs">
                                    Hasta
                                </Label>
                                <Input
                                    id="report-date-to"
                                    type="date"
                                    value={dateTo}
                                    onChange={(e) => setDateTo(e.target.value)}
                                    className="h-9 text-xs"
                                />
                            </div>

                            <div className="space-y-1">
                                <Label
                                    htmlFor="report-warehouse"
                                    className="text-xs"
                                >
                                    Almacén
                                </Label>
                                <select
                                    id="report-warehouse"
                                    value={warehouseId}
                                    onChange={(e) =>
                                        setWarehouseId(e.target.value)
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-xs focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                                >
                                    <option value="">Todos los almacenes</option>
                                    {warehouses.map((warehouse) => (
                                        <option
                                            key={warehouse.id}
                                            value={String(warehouse.id)}
                                        >
                                            {warehouse.name}
                                            {!warehouse.is_active
                                                ? ' (Inactivo)'
                                                : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="space-y-1">
                                <Label htmlFor="report-channel" className="text-xs">
                                    Canal de Venta
                                </Label>
                                <select
                                    id="report-channel"
                                    value={channel}
                                    onChange={(e) =>
                                        setChannel(
                                            e.target
                                                .value as ReportFilters['channel'],
                                        )
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-xs focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                                >
                                    <option value="all">Todos los canales</option>
                                    <option value="pos">
                                        Terminal POS / Mostrador
                                    </option>
                                    <option value="storefront_api">
                                        Tienda Virtual (API)
                                    </option>
                                </select>
                            </div>

                            <div className="flex items-end">
                                <Button
                                    type="submit"
                                    size="sm"
                                    className="h-9 w-full"
                                >
                                    <Filter className="mr-1.5 h-3.5 w-3.5" />
                                    Aplicar filtros
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>

                {/* Navigation Tabs */}
                <div className="flex flex-wrap gap-2 border-b pb-3 print:hidden">
                    {tabs
                        .filter((tab) => tab.visible)
                        .map((tab) => {
                            const Icon = tab.icon;
                            const isActive = activeTab === tab.key;

                            return (
                                <Button
                                    key={tab.key}
                                    type="button"
                                    variant={isActive ? 'default' : 'outline'}
                                    size="sm"
                                    onClick={() => handleTabChange(tab.key)}
                                >
                                    <Icon className="mr-1.5 h-4 w-4" />
                                    {tab.label}
                                </Button>
                            );
                        })}
                </div>

                {/* Active Report Content */}
                {activeTab === 'sales' && sales_report && (
                    <SalesReportTab
                        report={sales_report}
                        currency={currency}
                        exportUrl={buildExportUrl('sales')}
                    />
                )}

                {activeTab === 'profitability' && profitability_report && (
                    <ProfitabilityReportTab
                        report={profitability_report}
                        currency={currency}
                        exportUrl={buildExportUrl('profitability')}
                    />
                )}

                {activeTab === 'inventory' && inventory_report && (
                    <InventoryReportTab
                        report={inventory_report}
                        currency={currency}
                        valuationExportUrl={buildExportUrl(
                            'inventory_valuation',
                        )}
                        movementsExportUrl={buildExportUrl('stock_movements')}
                    />
                )}

                {activeTab === 'purchases' && purchases_report && (
                    <PurchasesReportTab
                        report={purchases_report}
                        currency={currency}
                        exportUrl={buildExportUrl('purchases')}
                    />
                )}

                {activeTab === 'sunat' && sunat_report && (
                    <SunatLedgerTab
                        report={sunat_report}
                        currency={currency}
                        exportUrl={buildExportUrl('sunat_ledger')}
                    />
                )}
            </div>
        </>
    );
}
