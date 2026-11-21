import { Head, router, useForm } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    CheckCircle2,
    ClipboardList,
    Edit3,
    FileSpreadsheet,
    PackageCheck,
    Plus,
    Trash2,
    Truck,
    Users,
    XCircle,
} from 'lucide-react';
import { type FormEventHandler, useState } from 'react';
import InputError from '@/components/input-error';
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
import { Label } from '@/components/ui/label';

interface SupplierItem {
    id: number;
    document_type: string;
    document_type_label: string;
    document_number: string | null;
    name: string;
    trade_name: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    contact_name: string | null;
    payment_terms_days: number;
    is_active: boolean;
}

interface WarehouseOption {
    id: number;
    name: string;
    code: string;
    is_default: boolean;
    is_active: boolean;
}

interface ProductOption {
    id: number;
    sku: string;
    name: string;
    cost_price: number;
    unit_code: string;
}

interface PurchaseOrderLine {
    id: number;
    product_id: number;
    product_sku: string;
    product_name: string;
    unit_code: string;
    ordered_quantity: number;
    received_quantity: number;
    pending_quantity: number;
    unit_cost: number;
    total_amount: number;
}

interface PurchaseOrderItemSummary {
    id: number;
    order_number: string;
    supplier: { id: number; name: string };
    warehouse: { id: number; name: string; code: string };
    currency_code: string;
    expected_date: string | null;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    status: string;
    status_label: string;
    can_receive: boolean;
    total_ordered: number;
    total_received: number;
    notes: string | null;
    created_at: string;
    items: PurchaseOrderLine[];
}

interface PurchaseQuoteSummary {
    id: number;
    quote_number: string;
    supplier: { id: number; name: string };
    warehouse: { id: number; name: string; code: string };
    currency_code: string;
    valid_until: string | null;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    status: string;
    status_label: string;
    items_count: number;
    notes: string | null;
    created_at: string;
}

interface PurchaseReceiptSummary {
    id: number;
    receipt_number: string;
    order_number: string;
    supplier_name: string;
    warehouse: { id: number; name: string; code: string };
    supplier_document_number: string | null;
    received_at: string;
    total_units: number;
    items_count: number;
    notes: string | null;
}

interface PurchasesProps {
    company: {
        legal_name: string;
        trade_name: string | null;
        slug: string;
    };
    suppliers: SupplierItem[];
    warehouses: WarehouseOption[];
    products: ProductOption[];
    orders: PurchaseOrderItemSummary[];
    quotes: PurchaseQuoteSummary[];
    receipts: PurchaseReceiptSummary[];
    stats: {
        suppliers_count: number;
        pending_orders_count: number;
        quotes_count: number;
        receipts_count: number;
    };
    permissions: {
        can_manage_purchases: boolean;
    };
    is_read_only?: boolean;
}

interface DraftLine {
    product_id: string;
    quantity: string;
    unit_cost: string;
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

    const activeSuppliers = suppliers.filter((s) => s.is_active);
    const activeWarehouses = warehouses.filter((w) => w.is_active);

    // Supplier Modal
    const [supplierModalOpen, setSupplierModalOpen] = useState(false);
    const [editingSupplier, setEditingSupplier] = useState<SupplierItem | null>(
        null,
    );
    const supplierForm = useForm({
        document_type: 'ruc',
        document_number: '',
        name: '',
        trade_name: '',
        email: '',
        phone: '',
        address: '',
        contact_name: '',
        payment_terms_days: '0',
    });

    // Document Modal (Quote or Order)
    const [docModalMode, setDocModalMode] = useState<'quote' | 'order' | null>(
        null,
    );
    const [docSupplierId, setDocSupplierId] = useState('');
    const [docWarehouseId, setDocWarehouseId] = useState('');
    const [docCurrency, setDocCurrency] = useState('PEN');
    const [docDate, setDocDate] = useState('');
    const [docNotes, setDocNotes] = useState('');
    const [docLines, setDocLines] = useState<DraftLine[]>([]);
    const [docSubmitting, setDocSubmitting] = useState(false);

    // Receipt Modal
    const [receiptOrder, setReceiptOrder] =
        useState<PurchaseOrderItemSummary | null>(null);
    const [receiptWarehouseId, setReceiptWarehouseId] = useState('');
    const [receiptDocNum, setReceiptDocNum] = useState('');
    const [receiptNotes, setReceiptNotes] = useState('');
    const [receiptQuantities, setReceiptQuantities] = useState<
        Record<number, string>
    >({});
    const [receiptSubmitting, setReceiptSubmitting] = useState(false);

    const openCreateSupplier = () => {
        setEditingSupplier(null);
        supplierForm.setData({
            document_type: 'ruc',
            document_number: '',
            name: '',
            trade_name: '',
            email: '',
            phone: '',
            address: '',
            contact_name: '',
            payment_terms_days: '0',
        });
        supplierForm.clearErrors();
        setSupplierModalOpen(true);
    };

    const openEditSupplier = (s: SupplierItem) => {
        setEditingSupplier(s);
        supplierForm.setData({
            document_type: s.document_type,
            document_number: s.document_number || '',
            name: s.name,
            trade_name: s.trade_name || '',
            email: s.email || '',
            phone: s.phone || '',
            address: s.address || '',
            contact_name: s.contact_name || '',
            payment_terms_days: String(s.payment_terms_days),
        });
        supplierForm.clearErrors();
        setSupplierModalOpen(true);
    };

    const submitSupplier: FormEventHandler = (e) => {
        e.preventDefault();
        if (editingSupplier) {
            supplierForm.put(
                `/app/${company.slug}/purchases/suppliers/${editingSupplier.id}`,
                {
                    preserveScroll: true,
                    onSuccess: () => setSupplierModalOpen(false),
                },
            );
        } else {
            supplierForm.post(`/app/${company.slug}/purchases/suppliers`, {
                preserveScroll: true,
                onSuccess: () => setSupplierModalOpen(false),
            });
        }
    };

    const openDocModal = (mode: 'quote' | 'order') => {
        const defaultWh =
            activeWarehouses.find((w) => w.is_default) || activeWarehouses[0];
        const firstSupplier = activeSuppliers[0];
        const firstProduct = products[0];

        setDocSupplierId(firstSupplier ? String(firstSupplier.id) : '');
        setDocWarehouseId(defaultWh ? String(defaultWh.id) : '');
        setDocCurrency('PEN');
        setDocDate('');
        setDocNotes('');
        setDocLines(
            firstProduct
                ? [
                      {
                          product_id: String(firstProduct.id),
                          quantity: '1',
                          unit_cost: String(firstProduct.cost_price || 0),
                      },
                  ]
                : [],
        );
        setDocModalMode(mode);
    };

    const addDocLine = () => {
        const firstProduct = products[0];
        if (!firstProduct) return;
        setDocLines((prev) => [
            ...prev,
            {
                product_id: String(firstProduct.id),
                quantity: '1',
                unit_cost: String(firstProduct.cost_price || 0),
            },
        ]);
    };

    const submitDocument: FormEventHandler = (e) => {
        e.preventDefault();
        if (!docModalMode || docLines.length === 0) return;

        setDocSubmitting(true);
        const endpoint =
            docModalMode === 'quote'
                ? `/app/${company.slug}/purchases/quotes`
                : `/app/${company.slug}/purchases/orders`;

        const payload = {
            supplier_id: Number(docSupplierId),
            warehouse_id: Number(docWarehouseId),
            currency_code: docCurrency,
            notes: docNotes || null,
            ...(docModalMode === 'quote'
                ? { valid_until: docDate || null }
                : { expected_date: docDate || null }),
            items: docLines.map((line) => ({
                product_id: Number(line.product_id),
                quantity: Number(line.quantity),
                unit_cost: Number(line.unit_cost),
            })),
        };

        router.post(endpoint, payload, {
            preserveScroll: true,
            onSuccess: () => {
                setDocModalMode(null);
                setDocSubmitting(false);
                setActiveTab(docModalMode === 'quote' ? 'quotes' : 'orders');
            },
            onError: () => setDocSubmitting(false),
        });
    };

    const openReceiptModal = (order: PurchaseOrderItemSummary) => {
        setReceiptOrder(order);
        setReceiptWarehouseId(String(order.warehouse.id));
        setReceiptDocNum('');
        setReceiptNotes('');
        const initial: Record<number, string> = {};
        for (const item of order.items) {
            initial[item.id] =
                item.pending_quantity > 0 ? String(item.pending_quantity) : '0';
        }
        setReceiptQuantities(initial);
    };

    const submitReceipt: FormEventHandler = (e) => {
        e.preventDefault();
        if (!receiptOrder) return;

        const items = receiptOrder.items
            .map((item) => ({
                purchase_order_item_id: item.id,
                received_quantity: Number(receiptQuantities[item.id] || 0),
                unit_cost: item.unit_cost,
            }))
            .filter((item) => item.received_quantity > 0);

        if (items.length === 0) return;

        setReceiptSubmitting(true);
        router.post(
            `/app/${company.slug}/purchases/orders/${receiptOrder.id}/receipts`,
            {
                warehouse_id: Number(receiptWarehouseId),
                supplier_document_number: receiptDocNum || null,
                notes: receiptNotes || null,
                items,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setReceiptOrder(null);
                    setReceiptSubmitting(false);
                },
                onError: () => setReceiptSubmitting(false),
            },
        );
    };

    const orderStatusBadge = (status: string, label: string) => {
        switch (status) {
            case 'draft':
                return <Badge variant="secondary">{label}</Badge>;
            case 'approved':
                return (
                    <Badge className="border-blue-200 bg-blue-600/15 text-blue-700 dark:text-blue-300">
                        {label}
                    </Badge>
                );
            case 'partially_received':
                return (
                    <Badge className="border-amber-200 bg-amber-500/15 text-amber-700 dark:text-amber-300">
                        {label}
                    </Badge>
                );
            case 'received':
                return (
                    <Badge className="border-emerald-200 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
                        {label}
                    </Badge>
                );
            default:
                return <Badge variant="destructive">{label}</Badge>;
        }
    };

    return (
        <>
            <Head title={`Compras y Proveedores - ${company.legal_name}`} />

            <div className="flex flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => router.visit(`/app/${company.slug}`)}
                        >
                            <ArrowLeft className="h-5 w-5" />
                        </Button>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-2xl font-bold tracking-tight">
                                    Compras y Proveedores
                                </h1>
                                <Badge
                                    variant="outline"
                                    className="font-mono text-xs"
                                >
                                    Abastecimiento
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

                    {permissions.can_manage_purchases && !is_read_only && (
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                variant="outline"
                                onClick={openCreateSupplier}
                                className="gap-1.5"
                            >
                                <Users className="h-4 w-4" />
                                Nuevo Proveedor
                            </Button>
                            <Button
                                variant="outline"
                                onClick={() => openDocModal('quote')}
                                className="gap-1.5"
                            >
                                <FileSpreadsheet className="h-4 w-4" />
                                Nueva Cotización
                            </Button>
                            <Button
                                onClick={() => openDocModal('order')}
                                className="gap-1.5"
                            >
                                <ClipboardList className="h-4 w-4" />
                                Nueva Orden de Compra
                            </Button>
                        </div>
                    )}
                </div>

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

                {/* Tab: Orders */}
                {activeTab === 'orders' && (
                    <div className="rounded-md border bg-card">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-4 py-3">N° Orden</th>
                                        <th className="px-4 py-3">Proveedor</th>
                                        <th className="px-4 py-3">Almacén</th>
                                        <th className="px-4 py-3 text-right">
                                            Avance Recepción
                                        </th>
                                        <th className="px-4 py-3 text-right">
                                            Total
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
                                    {orders.length > 0 ? (
                                        orders.map((order) => (
                                            <tr
                                                key={order.id}
                                                className="hover:bg-muted/30"
                                            >
                                                <td className="px-4 py-3 font-mono font-semibold">
                                                    {order.order_number}
                                                </td>
                                                <td className="px-4 py-3">
                                                    {order.supplier.name}
                                                </td>
                                                <td className="px-4 py-3 text-muted-foreground">
                                                    {order.warehouse.name} (
                                                    {order.warehouse.code})
                                                </td>
                                                <td className="px-4 py-3 text-right font-mono text-xs">
                                                    {order.total_received} /{' '}
                                                    {order.total_ordered} u.
                                                </td>
                                                <td className="px-4 py-3 text-right font-mono font-semibold">
                                                    {order.currency_code}{' '}
                                                    {order.total_amount.toFixed(
                                                        2,
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    {orderStatusBadge(
                                                        order.status,
                                                        order.status_label,
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    {permissions.can_manage_purchases &&
                                                        !is_read_only && (
                                                            <div className="flex items-center justify-center gap-1.5">
                                                                {order.status ===
                                                                    'draft' && (
                                                                    <Button
                                                                        variant="outline"
                                                                        size="sm"
                                                                        className="h-8 text-xs"
                                                                        onClick={() =>
                                                                            router.post(
                                                                                `/app/${company.slug}/purchases/orders/${order.id}/approve`,
                                                                                {},
                                                                                {
                                                                                    preserveScroll: true,
                                                                                },
                                                                            )
                                                                        }
                                                                    >
                                                                        Aprobar
                                                                    </Button>
                                                                )}
                                                                {order.can_receive && (
                                                                    <Button
                                                                        size="sm"
                                                                        className="h-8 text-xs"
                                                                        onClick={() =>
                                                                            openReceiptModal(
                                                                                order,
                                                                            )
                                                                        }
                                                                    >
                                                                        Recibir
                                                                    </Button>
                                                                )}
                                                                {(order.status ===
                                                                    'draft' ||
                                                                    order.status ===
                                                                        'approved') &&
                                                                    order.total_received ===
                                                                        0 && (
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            className="h-8 text-xs text-destructive"
                                                                            onClick={() =>
                                                                                router.post(
                                                                                    `/app/${company.slug}/purchases/orders/${order.id}/cancel`,
                                                                                    {},
                                                                                    {
                                                                                        preserveScroll: true,
                                                                                    },
                                                                                )
                                                                            }
                                                                        >
                                                                            Anular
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
                                                colSpan={7}
                                                className="py-8 text-center text-muted-foreground"
                                            >
                                                No hay órdenes de compra
                                                registradas.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Tab: Quotes */}
                {activeTab === 'quotes' && (
                    <div className="rounded-md border bg-card">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-4 py-3">
                                            N° Cotización
                                        </th>
                                        <th className="px-4 py-3">Proveedor</th>
                                        <th className="px-4 py-3">Almacén</th>
                                        <th className="px-4 py-3 text-right">
                                            Total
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
                                    {quotes.length > 0 ? (
                                        quotes.map((q) => (
                                            <tr
                                                key={q.id}
                                                className="hover:bg-muted/30"
                                            >
                                                <td className="px-4 py-3 font-mono font-semibold">
                                                    {q.quote_number}
                                                </td>
                                                <td className="px-4 py-3">
                                                    {q.supplier.name}
                                                </td>
                                                <td className="px-4 py-3 text-muted-foreground">
                                                    {q.warehouse.name}
                                                </td>
                                                <td className="px-4 py-3 text-right font-mono font-semibold">
                                                    {q.currency_code}{' '}
                                                    {q.total_amount.toFixed(2)}
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    <Badge variant="outline">
                                                        {q.status_label}
                                                    </Badge>
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    {q.status !== 'converted' &&
                                                        permissions.can_manage_purchases &&
                                                        !is_read_only && (
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                className="h-8 text-xs"
                                                                onClick={() =>
                                                                    router.post(
                                                                        `/app/${company.slug}/purchases/quotes/${q.id}/convert`,
                                                                        {},
                                                                        {
                                                                            preserveScroll: true,
                                                                        },
                                                                    )
                                                                }
                                                            >
                                                                Convertir a OC
                                                            </Button>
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
                                                No hay cotizaciones de compra
                                                registradas.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Tab: Receipts */}
                {activeTab === 'receipts' && (
                    <div className="rounded-md border bg-card">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-4 py-3">
                                            N° Recepción
                                        </th>
                                        <th className="px-4 py-3">
                                            Orden de Compra
                                        </th>
                                        <th className="px-4 py-3">Proveedor</th>
                                        <th className="px-4 py-3">
                                            Almacén Ingreso
                                        </th>
                                        <th className="px-4 py-3">
                                            Guía / Doc.
                                        </th>
                                        <th className="px-4 py-3 text-right">
                                            Unidades Recibidas
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {receipts.length > 0 ? (
                                        receipts.map((r) => (
                                            <tr
                                                key={r.id}
                                                className="hover:bg-muted/30"
                                            >
                                                <td className="px-4 py-3 font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                                    {r.receipt_number}
                                                </td>
                                                <td className="px-4 py-3 font-mono">
                                                    {r.order_number}
                                                </td>
                                                <td className="px-4 py-3">
                                                    {r.supplier_name}
                                                </td>
                                                <td className="px-4 py-3">
                                                    {r.warehouse.name} (
                                                    {r.warehouse.code})
                                                </td>
                                                <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                                    {r.supplier_document_number ||
                                                        '—'}
                                                </td>
                                                <td className="px-4 py-3 text-right font-mono font-semibold">
                                                    +{r.total_units}
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td
                                                colSpan={6}
                                                className="py-8 text-center text-muted-foreground"
                                            >
                                                No se han registrado recepciones
                                                de mercadería aún.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Tab: Suppliers */}
                {activeTab === 'suppliers' && (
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
                                    {suppliers.length > 0 ? (
                                        suppliers.map((s) => (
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
                                                </td>
                                                <td className="px-4 py-3 text-xs text-muted-foreground">
                                                    <div>
                                                        {s.contact_name || '—'}
                                                    </div>
                                                    <div>
                                                        {s.phone ||
                                                            s.email ||
                                                            ''}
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
                                                    {permissions.can_manage_purchases &&
                                                        !is_read_only && (
                                                            <div className="flex items-center justify-center gap-1">
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    className="h-8 w-8"
                                                                    onClick={() =>
                                                                        openEditSupplier(
                                                                            s,
                                                                        )
                                                                    }
                                                                >
                                                                    <Edit3 className="h-4 w-4" />
                                                                </Button>
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    className="h-8 w-8"
                                                                    onClick={() =>
                                                                        router.patch(
                                                                            `/app/${company.slug}/purchases/suppliers/${s.id}/status`,
                                                                            {
                                                                                is_active:
                                                                                    !s.is_active,
                                                                            },
                                                                            {
                                                                                preserveScroll: true,
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    {s.is_active ? (
                                                                        <XCircle className="h-4 w-4 text-destructive" />
                                                                    ) : (
                                                                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                                                    )}
                                                                </Button>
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
                                                No hay proveedores registrados.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* Modal: Supplier */}
            <Dialog
                open={supplierModalOpen}
                onOpenChange={setSupplierModalOpen}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {editingSupplier
                                ? 'Editar Proveedor'
                                : 'Registrar Proveedor'}
                        </DialogTitle>
                        <DialogDescription>
                            Directorio de proveedores para cotizaciones y
                            órdenes de compra.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitSupplier} className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <Label>Tipo Doc.</Label>
                                <select
                                    value={supplierForm.data.document_type}
                                    onChange={(e) =>
                                        supplierForm.setData(
                                            'document_type',
                                            e.target.value,
                                        )
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                                >
                                    <option value="ruc">RUC</option>
                                    <option value="dni">DNI</option>
                                    <option value="ce">CE</option>
                                    <option value="passport">Pasaporte</option>
                                    <option value="other">Otro</option>
                                </select>
                            </div>
                            <div className="space-y-1">
                                <Label>N° Documento</Label>
                                <Input
                                    value={supplierForm.data.document_number}
                                    onChange={(e) =>
                                        supplierForm.setData(
                                            'document_number',
                                            e.target.value,
                                        )
                                    }
                                />
                                <InputError
                                    message={
                                        supplierForm.errors.document_number
                                    }
                                />
                            </div>
                        </div>
                        <div className="space-y-1">
                            <Label>Razón Social / Nombre *</Label>
                            <Input
                                value={supplierForm.data.name}
                                onChange={(e) =>
                                    supplierForm.setData('name', e.target.value)
                                }
                            />
                            <InputError message={supplierForm.errors.name} />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <Label>Teléfono</Label>
                                <Input
                                    value={supplierForm.data.phone}
                                    onChange={(e) =>
                                        supplierForm.setData(
                                            'phone',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                            <div className="space-y-1">
                                <Label>Días Crédito</Label>
                                <Input
                                    type="number"
                                    min="0"
                                    value={supplierForm.data.payment_terms_days}
                                    onChange={(e) =>
                                        supplierForm.setData(
                                            'payment_terms_days',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                        </div>
                        <div className="space-y-1">
                            <Label>Correo Electrónico</Label>
                            <Input
                                type="email"
                                value={supplierForm.data.email}
                                onChange={(e) =>
                                    supplierForm.setData(
                                        'email',
                                        e.target.value,
                                    )
                                }
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setSupplierModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={supplierForm.processing}
                            >
                                Guardar Proveedor
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Modal: Create Quote or Order */}
            <Dialog
                open={docModalMode !== null}
                onOpenChange={(open) => !open && setDocModalMode(null)}
            >
                <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>
                            {docModalMode === 'quote'
                                ? 'Nueva Cotización de Compra'
                                : 'Nueva Orden de Compra'}
                        </DialogTitle>
                        <DialogDescription>
                            Este documento no modifica existencias; solo las
                            recepciones de mercadería generan ingresos al
                            inventario.
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        onSubmit={submitDocument}
                        className="flex flex-1 flex-col gap-4 overflow-y-auto"
                    >
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <Label>Proveedor *</Label>
                                <select
                                    value={docSupplierId}
                                    onChange={(e) =>
                                        setDocSupplierId(e.target.value)
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                                >
                                    {activeSuppliers.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            {s.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="space-y-1">
                                <Label>Almacén Destino *</Label>
                                <select
                                    value={docWarehouseId}
                                    onChange={(e) =>
                                        setDocWarehouseId(e.target.value)
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                                >
                                    {activeWarehouses.map((w) => (
                                        <option key={w.id} value={w.id}>
                                            {w.name} ({w.code})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <Label>Moneda</Label>
                                <select
                                    value={docCurrency}
                                    onChange={(e) =>
                                        setDocCurrency(e.target.value)
                                    }
                                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                                >
                                    <option value="PEN">PEN (Soles)</option>
                                    <option value="USD">USD (Dólares)</option>
                                </select>
                            </div>
                            <div className="space-y-1">
                                <Label>
                                    {docModalMode === 'quote'
                                        ? 'Válida hasta'
                                        : 'Fecha esperada'}
                                </Label>
                                <Input
                                    type="date"
                                    value={docDate}
                                    onChange={(e) => setDocDate(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <Label>Productos *</Label>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={addDocLine}
                                    className="h-7 gap-1 text-xs"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    Agregar Línea
                                </Button>
                            </div>
                            {docLines.map((line, idx) => (
                                <div
                                    key={idx}
                                    className="grid grid-cols-12 items-center gap-2"
                                >
                                    <select
                                        value={line.product_id}
                                        onChange={(e) => {
                                            const prod = products.find(
                                                (p) =>
                                                    String(p.id) ===
                                                    e.target.value,
                                            );
                                            setDocLines((prev) =>
                                                prev.map((l, i) =>
                                                    i === idx
                                                        ? {
                                                              ...l,
                                                              product_id:
                                                                  e.target
                                                                      .value,
                                                              unit_cost: prod
                                                                  ? String(
                                                                        prod.cost_price,
                                                                    )
                                                                  : l.unit_cost,
                                                          }
                                                        : l,
                                                ),
                                            );
                                        }}
                                        className="col-span-6 flex h-9 rounded-md border border-input bg-background px-2 text-xs"
                                    >
                                        {products.map((p) => (
                                            <option key={p.id} value={p.id}>
                                                {p.sku} — {p.name}
                                            </option>
                                        ))}
                                    </select>
                                    <Input
                                        type="number"
                                        step="any"
                                        min="0.0001"
                                        value={line.quantity}
                                        onChange={(e) =>
                                            setDocLines((prev) =>
                                                prev.map((l, i) =>
                                                    i === idx
                                                        ? {
                                                              ...l,
                                                              quantity:
                                                                  e.target
                                                                      .value,
                                                          }
                                                        : l,
                                                ),
                                            )
                                        }
                                        placeholder="Cant."
                                        className="col-span-2 h-9 text-xs"
                                    />
                                    <Input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={line.unit_cost}
                                        onChange={(e) =>
                                            setDocLines((prev) =>
                                                prev.map((l, i) =>
                                                    i === idx
                                                        ? {
                                                              ...l,
                                                              unit_cost:
                                                                  e.target
                                                                      .value,
                                                          }
                                                        : l,
                                                ),
                                            )
                                        }
                                        placeholder="Costo"
                                        className="col-span-3 h-9 text-xs"
                                    />
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="col-span-1 h-8 w-8 text-destructive"
                                        onClick={() =>
                                            setDocLines((prev) =>
                                                prev.filter(
                                                    (_, i) => i !== idx,
                                                ),
                                            )
                                        }
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            ))}
                        </div>

                        <div className="space-y-1">
                            <Label>Notas</Label>
                            <Input
                                value={docNotes}
                                onChange={(e) => setDocNotes(e.target.value)}
                                placeholder="Condiciones de entrega u observaciones..."
                            />
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setDocModalMode(null)}
                            >
                                Cancelar
                            </Button>
                            <Button type="submit" disabled={docSubmitting}>
                                {docSubmitting ? 'Guardando...' : 'Registrar'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Modal: Receive Goods */}
            <Dialog
                open={receiptOrder !== null}
                onOpenChange={(open) => !open && setReceiptOrder(null)}
            >
                <DialogContent className="sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>
                            Recibir Mercadería — {receiptOrder?.order_number}
                        </DialogTitle>
                        <DialogDescription>
                            Solo las cantidades ingresadas en esta recepción
                            generarán entradas físicas en el inventario y
                            Kardex.
                        </DialogDescription>
                    </DialogHeader>
                    {receiptOrder && (
                        <form onSubmit={submitReceipt} className="space-y-4">
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <Label>Almacén de Recepción</Label>
                                    <select
                                        value={receiptWarehouseId}
                                        onChange={(e) =>
                                            setReceiptWarehouseId(
                                                e.target.value,
                                            )
                                        }
                                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                                    >
                                        {activeWarehouses.map((w) => (
                                            <option key={w.id} value={w.id}>
                                                {w.name} ({w.code})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <Label>Guía / Factura Proveedor</Label>
                                    <Input
                                        value={receiptDocNum}
                                        onChange={(e) =>
                                            setReceiptDocNum(e.target.value)
                                        }
                                        placeholder="Ej. T001-000451"
                                    />
                                </div>
                            </div>

                            <table className="w-full text-left text-xs">
                                <thead className="border-b bg-muted/40 font-semibold text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-2 py-2">Producto</th>
                                        <th className="px-2 py-2 text-right">
                                            Pedido
                                        </th>
                                        <th className="px-2 py-2 text-right">
                                            Recibido
                                        </th>
                                        <th className="px-2 py-2 text-right">
                                            Pendiente
                                        </th>
                                        <th className="px-2 py-2 text-right">
                                            Recibir Ahora
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {receiptOrder.items.map((item) => (
                                        <tr key={item.id}>
                                            <td className="px-2 py-2">
                                                <div className="font-semibold">
                                                    {item.product_name}
                                                </div>
                                                <div className="font-mono text-[10px] text-muted-foreground">
                                                    {item.product_sku}
                                                </div>
                                            </td>
                                            <td className="px-2 py-2 text-right font-mono">
                                                {item.ordered_quantity}
                                            </td>
                                            <td className="px-2 py-2 text-right font-mono text-muted-foreground">
                                                {item.received_quantity}
                                            </td>
                                            <td className="px-2 py-2 text-right font-mono font-semibold">
                                                {item.pending_quantity}
                                            </td>
                                            <td className="px-2 py-2 text-right">
                                                <Input
                                                    type="number"
                                                    step="any"
                                                    min="0"
                                                    max={item.pending_quantity}
                                                    disabled={
                                                        item.pending_quantity <=
                                                        0
                                                    }
                                                    value={
                                                        receiptQuantities[
                                                            item.id
                                                        ] ?? '0'
                                                    }
                                                    onChange={(e) =>
                                                        setReceiptQuantities(
                                                            (prev) => ({
                                                                ...prev,
                                                                [item.id]:
                                                                    e.target
                                                                        .value,
                                                            }),
                                                        )
                                                    }
                                                    className="ml-auto h-8 w-24 text-right font-mono"
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            <div className="space-y-1">
                                <Label>Notas de Recepción</Label>
                                <Input
                                    value={receiptNotes}
                                    onChange={(e) =>
                                        setReceiptNotes(e.target.value)
                                    }
                                    placeholder="Ej. Entrega parcial lote 1 conforme"
                                />
                            </div>

                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setReceiptOrder(null)}
                                >
                                    Cancelar
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={receiptSubmitting}
                                >
                                    {receiptSubmitting
                                        ? 'Ingresando...'
                                        : 'Confirmar Recepción al Inventario'}
                                </Button>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
