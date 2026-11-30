import { Head, Link, setLayoutProps } from '@inertiajs/react';
import {
    ArrowLeft,
    DollarSign,
    FileSpreadsheet,
    FileText,
    Receipt,
    ShoppingCart,
    Store,
    Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PosTerminal } from '@/components/company/sales/pos-terminal';
import { ReceiptDialog } from '@/components/company/sales/receipt-dialog';
import { SalesHistoryTab } from '@/components/company/sales/sales-history-tab';
import { SalesNotesTab } from '@/components/company/sales/sales-notes-tab';
import { SalesQuotesTab } from '@/components/company/sales/sales-quotes-tab';
import {
    DEFAULT_SALES_CURRENCY,
    formatSalesMoney,
    type CustomerOption,
    type PosProduct,
    type PriceListOption,
    type ReceiptDetail,
    type SalesCompany,
    type SalesFilters,
    type SalesNoteSummary,
    type SalesOrderSummary,
    type SalesPermissions,
    type SalesQuoteSummary,
    type SalesStats,
    type WarehouseOption,
} from '@/components/company/sales/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { workspace } from '@/routes/company';
import { index as customersIndexRoute } from '@/routes/company/customers';
import {
    index as salesIndexRoute,
    show as showOrderRoute,
} from '@/routes/company/sales';
import { show as showNoteRoute } from '@/routes/company/sales/notes';

interface SalesProps {
    company: SalesCompany;
    orders: SalesOrderSummary[];
    sales_notes?: SalesNoteSummary[];
    quotes?: SalesQuoteSummary[];
    products: PosProduct[];
    warehouses: WarehouseOption[];
    customers: CustomerOption[];
    price_lists: PriceListOption[];
    stats: SalesStats;
    filters: SalesFilters;
    permissions: SalesPermissions;
    is_read_only?: boolean;
}

export default function SalesIndex({
    company,
    orders,
    sales_notes = [],
    quotes = [],
    products,
    warehouses,
    customers,
    price_lists,
    stats,
    filters,
    permissions,
    is_read_only = false,
}: SalesProps) {
    const [activeTab, setActiveTab] = useState<
        'pos' | 'history' | 'notes' | 'quotes'
    >('pos');

    const [receiptModalOpen, setReceiptModalOpen] = useState(false);
    const [receiptDetail, setReceiptDetail] = useState<ReceiptDetail | null>(
        null,
    );
    const [receiptLoading, setReceiptLoading] = useState(false);

    const displayName = company.trade_name || company.legal_name;
    const companyCurrency = company.currency ?? DEFAULT_SALES_CURRENCY;

    useEffect(() => {
        setLayoutProps({
            breadcrumbs: [
                {
                    title: displayName,
                    href: workspace.url(company.slug),
                },
                {
                    title: 'Ventas & Terminal POS',
                    href: salesIndexRoute.url(company.slug),
                },
            ],
        });
    }, [company.slug, displayName]);

    const openOrderReceipt = async (orderId: number) => {
        setReceiptModalOpen(true);
        setReceiptLoading(true);
        setReceiptDetail(null);

        try {
            const res = await fetch(
                showOrderRoute.url([company.slug, orderId]),
                { headers: { Accept: 'application/json' } },
            );
            if (!res.ok) {
                throw new Error('No se pudo cargar el comprobante.');
            }
            const json = await res.json();
            if (json.order) {
                setReceiptDetail({
                    kind: 'order',
                    ...json.order,
                    document_number:
                        json.order.document_number ?? json.order.order_number,
                });
            }
        } catch {
            toast.error('Error al cargar el detalle del comprobante.');
            setReceiptModalOpen(false);
        } finally {
            setReceiptLoading(false);
        }
    };

    const openNoteReceipt = async (noteId: number) => {
        setReceiptModalOpen(true);
        setReceiptLoading(true);
        setReceiptDetail(null);

        try {
            const res = await fetch(
                showNoteRoute.url([company.slug, noteId]),
                { headers: { Accept: 'application/json' } },
            );
            if (!res.ok) {
                throw new Error('No se pudo cargar la nota de venta.');
            }
            const json = await res.json();
            if (json.note) {
                setReceiptDetail({
                    kind: 'note',
                    ...json.note,
                    document_number:
                        json.note.document_number ?? json.note.note_number,
                });
            }
        } catch {
            toast.error('Error al cargar el detalle de la nota de venta.');
            setReceiptModalOpen(false);
        } finally {
            setReceiptLoading(false);
        }
    };

    return (
        <>
            <Head title={`Ventas & Terminal POS - ${displayName}`} />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <ShoppingCart className="h-5 w-5 text-primary" />
                            <h1 className="text-2xl font-bold tracking-tight">
                                Terminal POS & Ventas Comerciales
                            </h1>
                            <Badge
                                variant="outline"
                                className="font-mono text-xs"
                            >
                                {companyCurrency.code}
                            </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {company.legal_name} • Facturación rápida, Notas de
                            Venta, Cotizaciones y despacho de inventario
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" asChild>
                            <Link
                                href={workspace.url(company.slug)}
                                className="gap-1.5"
                            >
                                <ArrowLeft className="h-4 w-4" />
                                Espacio Comercial
                            </Link>
                        </Button>
                        {permissions.can_manage_customers && (
                            <Button variant="outline" size="sm" asChild>
                                <Link
                                    href={customersIndexRoute.url(company.slug)}
                                    className="gap-1.5"
                                >
                                    <Users className="h-4 w-4" />
                                    Clientes
                                </Link>
                            </Button>
                        )}
                    </div>
                </div>

                {/* Stats Summary */}
                <div className="grid gap-4 md:grid-cols-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Ventas de Hoy
                            </CardTitle>
                            <DollarSign className="h-4 w-4 text-emerald-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold text-foreground">
                                {formatSalesMoney(
                                    stats.today_total,
                                    companyCurrency,
                                )}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {stats.today_count} operaciones emitidas hoy
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Ingresos del Mes
                            </CardTitle>
                            <Receipt className="h-4 w-4 text-primary" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold text-foreground">
                                {formatSalesMoney(
                                    stats.month_total,
                                    companyCurrency,
                                )}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Ventas y notas emitidas en el mes
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Notas de Venta
                            </CardTitle>
                            <FileText className="h-4 w-4 text-sky-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold text-foreground">
                                {stats.notes_count ?? sales_notes.length}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Comprobantes internos emitidos
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Cotizaciones
                            </CardTitle>
                            <FileSpreadsheet className="h-4 w-4 text-amber-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold text-foreground">
                                {stats.quotes_count ?? quotes.length}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {stats.total_orders} órdenes registradas en
                                historial
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Tab Selector */}
                <div className="flex flex-wrap items-center gap-2 border-b pb-3">
                    <Button
                        variant={activeTab === 'pos' ? 'default' : 'outline'}
                        onClick={() => setActiveTab('pos')}
                        className="gap-2"
                    >
                        <Store className="h-4 w-4" />
                        Terminal Punto de Venta (POS)
                    </Button>
                    <Button
                        variant={activeTab === 'history' ? 'default' : 'outline'}
                        onClick={() => setActiveTab('history')}
                        className="gap-2"
                    >
                        <Receipt className="h-4 w-4" />
                        Historial de Ventas ({orders.length})
                    </Button>
                    <Button
                        variant={activeTab === 'notes' ? 'default' : 'outline'}
                        onClick={() => setActiveTab('notes')}
                        className="gap-2"
                    >
                        <FileText className="h-4 w-4" />
                        Notas de Venta ({sales_notes.length})
                    </Button>
                    <Button
                        variant={activeTab === 'quotes' ? 'default' : 'outline'}
                        onClick={() => setActiveTab('quotes')}
                        className="gap-2"
                    >
                        <FileSpreadsheet className="h-4 w-4" />
                        Cotizaciones ({quotes.length})
                    </Button>
                </div>

                {activeTab === 'pos' && (
                    <PosTerminal
                        company={company}
                        products={products}
                        warehouses={warehouses}
                        customers={customers}
                        priceLists={price_lists}
                        permissions={permissions}
                        isReadOnly={is_read_only}
                    />
                )}

                {activeTab === 'history' && (
                    <SalesHistoryTab
                        companySlug={company.slug}
                        companyCurrency={companyCurrency}
                        orders={orders}
                        warehouses={warehouses}
                        filters={filters}
                        permissions={permissions}
                        isReadOnly={is_read_only}
                        onOpenReceipt={openOrderReceipt}
                    />
                )}

                {activeTab === 'notes' && (
                    <SalesNotesTab
                        companySlug={company.slug}
                        companyCurrency={companyCurrency}
                        salesNotes={sales_notes}
                        permissions={permissions}
                        isReadOnly={is_read_only}
                        onOpenNoteReceipt={openNoteReceipt}
                    />
                )}

                {activeTab === 'quotes' && (
                    <SalesQuotesTab
                        companySlug={company.slug}
                        companyCurrency={companyCurrency}
                        quotes={quotes}
                        permissions={permissions}
                        isReadOnly={is_read_only}
                    />
                )}
            </div>

            <ReceiptDialog
                open={receiptModalOpen}
                onOpenChange={setReceiptModalOpen}
                loading={receiptLoading}
                detail={receiptDetail}
                companyLegalName={company.legal_name}
                companyCurrency={companyCurrency}
            />
        </>
    );
}
