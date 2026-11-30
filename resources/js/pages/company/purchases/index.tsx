import { Head, Link, setLayoutProps } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    ClipboardList,
    FileSpreadsheet,
    PackageCheck,
    Truck,
    Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DocumentFormDialog } from '@/components/company/purchases/document-form-dialog';
import { OrderDetailDialog } from '@/components/company/purchases/order-detail-dialog';
import { OrdersTab } from '@/components/company/purchases/orders-tab';
import { QuotesTab } from '@/components/company/purchases/quotes-tab';
import { ReceiptDialog } from '@/components/company/purchases/receipt-dialog';
import { ReceiptsTab } from '@/components/company/purchases/receipts-tab';
import { SupplierFormDialog } from '@/components/company/purchases/supplier-form-dialog';
import { SuppliersTab } from '@/components/company/purchases/suppliers-tab';
import {
    DEFAULT_PURCHASE_CURRENCY,
    type ProductOption,
    type PurchaseCompany,
    type PurchaseOrderSummary,
    type PurchaseQuoteSummary,
    type PurchaseReceiptSummary,
    type PurchasesPermissions,
    type PurchasesStats,
    type SupplierItem,
    type WarehouseOption,
} from '@/components/company/purchases/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { workspace } from '@/routes/company';
import { index as purchasesIndexRoute } from '@/routes/company/purchases';

interface PurchasesProps {
    company: PurchaseCompany;
    suppliers: SupplierItem[];
    warehouses: WarehouseOption[];
    products: ProductOption[];
    orders: PurchaseOrderSummary[];
    quotes: PurchaseQuoteSummary[];
    receipts: PurchaseReceiptSummary[];
    stats: PurchasesStats;
    permissions: PurchasesPermissions;
    is_read_only?: boolean;
}

export default function PurchasesIndex({
    company,
    suppliers,
    warehouses,
    products,
    orders,
    quotes,
    receipts,
    stats,
    permissions,
    is_read_only = false,
}: PurchasesProps) {
    const [activeTab, setActiveTab] = useState<
        'orders' | 'quotes' | 'receipts' | 'suppliers'
    >('orders');

    const [supplierModalOpen, setSupplierModalOpen] = useState(false);
    const [editingSupplier, setEditingSupplier] = useState<SupplierItem | null>(
        null,
    );
    const [docModalMode, setDocModalMode] = useState<'quote' | 'order' | null>(
        null,
    );
    const [detailOrder, setDetailOrder] =
        useState<PurchaseOrderSummary | null>(null);
    const [receiptOrder, setReceiptOrder] =
        useState<PurchaseOrderSummary | null>(null);

    const displayName = company.trade_name || company.legal_name;
    const currency = company.currency ?? DEFAULT_PURCHASE_CURRENCY;

    useEffect(() => {
        setLayoutProps({
            breadcrumbs: [
                {
                    title: displayName,
                    href: workspace.url(company.slug),
                },
                {
                    title: 'Compras y Proveedores',
                    href: purchasesIndexRoute.url(company.slug),
                },
            ],
        });
    }, [company.slug, displayName]);

    const activeSuppliers = useMemo(
        () => suppliers.filter((s) => s.is_active),
        [suppliers],
    );
    const activeWarehouses = useMemo(
        () => warehouses.filter((w) => w.is_active),
        [warehouses],
    );

    const openCreateSupplier = () => {
        setEditingSupplier(null);
        setSupplierModalOpen(true);
    };

    const openEditSupplier = (supplier: SupplierItem) => {
        setEditingSupplier(supplier);
        setSupplierModalOpen(true);
    };

    return (
        <>
            <Head title={`Compras y Proveedores - ${displayName}`} />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Truck className="h-5 w-5 text-primary" />
                            <h1 className="text-2xl font-bold tracking-tight">
                                Compras y Proveedores
                            </h1>
                            <Badge
                                variant="outline"
                                className="font-mono text-xs"
                            >
                                {currency.code}
                            </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {company.legal_name} • Directorio de proveedores,
                            cotizaciones, órdenes de compra y recepciones al
                            Kardex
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
                        {permissions.can_manage_purchases && !is_read_only && (
                            <>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={openCreateSupplier}
                                    className="gap-1.5"
                                >
                                    <Users className="h-4 w-4" />
                                    Nuevo Proveedor
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setDocModalMode('quote')}
                                    className="gap-1.5"
                                >
                                    <FileSpreadsheet className="h-4 w-4" />
                                    Nueva Cotización
                                </Button>
                                <Button
                                    size="sm"
                                    onClick={() => setDocModalMode('order')}
                                    className="gap-1.5"
                                >
                                    <ClipboardList className="h-4 w-4" />
                                    Nueva Orden de Compra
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
                            Puedes consultar proveedores, cotizaciones, órdenes
                            y recepciones, pero crear o modificar operaciones de
                            compra está pausado hasta regularizar la licencia.
                        </p>
                    </div>
                )}

                {/* KPIs */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Órdenes por Recibir
                            </CardTitle>
                            <Truck className="h-4 w-4 text-primary" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {stats.pending_orders_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Aprobadas o con recepción parcial
                            </p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Cotizaciones
                            </CardTitle>
                            <FileSpreadsheet className="h-4 w-4 text-blue-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {stats.quotes_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Solicitudes y ofertas registradas
                            </p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Recepciones en Almacén
                            </CardTitle>
                            <PackageCheck className="h-4 w-4 text-emerald-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {stats.receipts_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Ingresos efectivos al Kardex
                            </p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Proveedores Activos
                            </CardTitle>
                            <Users className="h-4 w-4 text-indigo-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {stats.suppliers_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Habilitados para abastecimiento
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Tabs */}
                <div className="flex flex-wrap border-b">
                    {(
                        [
                            [
                                'orders',
                                `Órdenes de Compra (${orders.length})`,
                                ClipboardList,
                            ],
                            [
                                'quotes',
                                `Cotizaciones (${quotes.length})`,
                                FileSpreadsheet,
                            ],
                            [
                                'receipts',
                                `Recepciones (${receipts.length})`,
                                PackageCheck,
                            ],
                            [
                                'suppliers',
                                `Proveedores (${suppliers.length})`,
                                Users,
                            ],
                        ] as const
                    ).map(([key, label, Icon]) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setActiveTab(key)}
                            className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                                activeTab === key
                                    ? 'border-primary text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <Icon className="h-4 w-4" />
                            {label}
                        </button>
                    ))}
                </div>

                {activeTab === 'orders' && (
                    <OrdersTab
                        companySlug={company.slug}
                        currency={currency}
                        orders={orders}
                        canManage={permissions.can_manage_purchases}
                        isReadOnly={is_read_only}
                        onOpenDetail={setDetailOrder}
                        onOpenReceipt={setReceiptOrder}
                    />
                )}

                {activeTab === 'quotes' && (
                    <QuotesTab
                        companySlug={company.slug}
                        currency={currency}
                        quotes={quotes}
                        canManage={permissions.can_manage_purchases}
                        isReadOnly={is_read_only}
                        onConverted={() => setActiveTab('orders')}
                    />
                )}

                {activeTab === 'receipts' && (
                    <ReceiptsTab currency={currency} receipts={receipts} />
                )}

                {activeTab === 'suppliers' && (
                    <SuppliersTab
                        companySlug={company.slug}
                        suppliers={suppliers}
                        canManage={permissions.can_manage_purchases}
                        isReadOnly={is_read_only}
                        onEdit={openEditSupplier}
                    />
                )}
            </div>

            <SupplierFormDialog
                open={supplierModalOpen}
                onOpenChange={setSupplierModalOpen}
                companySlug={company.slug}
                editingSupplier={editingSupplier}
            />

            <DocumentFormDialog
                mode={docModalMode}
                onClose={() => setDocModalMode(null)}
                companySlug={company.slug}
                companyCurrency={currency}
                activeSuppliers={activeSuppliers}
                activeWarehouses={activeWarehouses}
                products={products}
                onCreated={(tab) => setActiveTab(tab)}
            />

            <OrderDetailDialog
                order={detailOrder}
                onClose={() => setDetailOrder(null)}
                currency={currency}
            />

            <ReceiptDialog
                order={receiptOrder}
                onClose={() => setReceiptOrder(null)}
                companySlug={company.slug}
                currency={currency}
                activeWarehouses={activeWarehouses}
            />
        </>
    );
}
