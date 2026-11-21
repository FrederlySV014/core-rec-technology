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
import InputError from '@/components/input-error';
import {
    ShoppingCart,
    Store,
    Receipt,
    Search,
    Plus,
    Minus,
    Trash2,
    Building2,
    ArrowLeft,
    CheckCircle2,
    DollarSign,
    CreditCard,
    Coins,
    QrCode,
    Printer,
    Warehouse as WarehouseIcon,
} from 'lucide-react';
import { useState, useMemo, type FormEventHandler } from 'react';

interface PosProduct {
    id: number;
    sku: string;
    name: string;
    barcode: string | null;
    item_type: string;
    is_physical: boolean;
    tax_classification: string;
    price_includes_tax: boolean;
    unit_of_measure: {
        id: number;
        code: string;
        name: string;
    };
    cost_price: number | null;
    total_stock: number;
    prices: Array<{
        price_list_id: number;
        min_quantity: number;
        unit_price: number;
    }>;
    stocks: Record<number, number>; // warehouse_id -> current_quantity
}

interface WarehouseOption {
    id: number;
    name: string;
    code: string;
    is_default: boolean;
}

interface CustomerOption {
    id: number;
    name: string;
    trade_name: string | null;
    document_type: string;
    document_number: string | null;
    phone: string | null;
    address: string | null;
}

interface PriceListOption {
    id: number;
    name: string;
    code: string;
    currency_code: string;
    is_default: boolean;
}

interface SalesOrderSummary {
    id: number;
    order_number: string;
    customer: {
        id: number;
        name: string;
        document_type: string;
        document_number: string | null;
    } | null;
    warehouse: {
        id: number;
        name: string;
        code: string;
    };
    price_list: {
        id: number;
        name: string;
    } | null;
    currency_code: string;
    discount_amount?: number;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    payment_method: string;
    payment_method_label: string;
    status: string;
    status_label: string;
    stock_deducted?: boolean;
    items_count: number;
    notes: string | null;
    created_at: string;
}

interface SalesQuoteSummary {
    id: number;
    quote_number: string;
    customer: { id: number; name: string } | null;
    warehouse: { id: number; name: string; code: string };
    currency_code: string;
    valid_until: string | null;
    discount_amount: number;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    status: string;
    status_label: string;
    items_count: number;
    created_at: string;
}

interface CartItem {
    product: PosProduct;
    quantity: number;
    unit_price: number;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
}

interface SalesProps {
    company: {
        legal_name: string;
        trade_name: string | null;
        slug: string;
    };
    orders: SalesOrderSummary[];
    quotes?: SalesQuoteSummary[];
    products: PosProduct[];
    warehouses: WarehouseOption[];
    customers: CustomerOption[];
    price_lists: PriceListOption[];
    stats: {
        today_total: number;
        today_count: number;
        month_total: number;
        total_orders: number;
        quotes_count?: number;
    };
    filters: {
        search: string;
        warehouse_id: string | null;
        payment_method: string | null;
        date: string | null;
    };
    permissions: {
        can_create_order: boolean;
        can_cancel_order?: boolean;
        can_manage_customers: boolean;
    };
    is_read_only?: boolean;
}

interface OrderReceiptDetail {
    id: number;
    order_number: string;
    created_at: string;
    customer: {
        name: string;
        document_type: string;
        document_number: string | null;
        address: string | null;
    } | null;
    warehouse: {
        name: string;
        code: string;
        address: string | null;
    };
    price_list: string | null;
    currency_code: string;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    payment_method: string;
    status: string;
    notes: string | null;
    user_name: string;
    items: Array<{
        id: number;
        product_sku: string;
        product_name: string;
        unit_code: string;
        quantity: number;
        unit_price: number;
        subtotal: number;
        tax_amount: number;
        total_amount: number;
    }>;
}

export default function SalesIndex({
    company,
    orders,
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
    const [activeTab, setActiveTab] = useState<'pos' | 'history' | 'quotes'>(
        'pos',
    );
    const [discountType, setDiscountType] = useState<
        'none' | 'percentage' | 'fixed'
    >('none');
    const [discountValue, setDiscountValue] = useState<string>('0');
    const [operationMode, setOperationMode] = useState<
        'direct_sale' | 'draft' | 'quote' | 'sales_note'
    >('direct_sale');

    // POS State
    const defaultWh = warehouses.find((w) => w.is_default) || warehouses[0];
    const defaultPl = price_lists.find((pl) => pl.is_default) || price_lists[0];

    const [selectedWarehouseId, setSelectedWarehouseId] = useState<number>(
        defaultWh ? defaultWh.id : 0,
    );
    const [selectedPriceListId, setSelectedPriceListId] = useState<
        number | null
    >(defaultPl ? defaultPl.id : null);
    const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(
        null,
    );
    const [paymentMethod, setPaymentMethod] = useState<string>('cash');
    const [orderNotes, setOrderNotes] = useState<string>('');

    // Cart
    const [cart, setCart] = useState<CartItem[]>([]);
    const [posSearch, setPosSearch] = useState<string>('');

    // Receipt Modal
    const [receiptModalOpen, setReceiptModalOpen] = useState(false);
    const [receiptDetail, setReceiptDetail] =
        useState<OrderReceiptDetail | null>(null);
    const [receiptLoading, setReceiptLoading] = useState(false);

    // History Filters State
    const [historySearch, setHistorySearch] = useState(filters.search || '');
    const [historyWh, setHistoryWh] = useState(filters.warehouse_id || 'all');
    const [historyPayment, setHistoryPayment] = useState(
        filters.payment_method || 'all',
    );
    const [historyDate, setHistoryDate] = useState(filters.date || '');

    // Form
    const saleForm = useForm<{
        warehouse_id: string;
        customer_id: string;
        price_list_id: string;
        payment_method: string;
        notes: string;
        items: Array<{
            product_id: number;
            quantity: number;
            unit_price: number;
        }>;
    }>({
        warehouse_id: '',
        customer_id: '',
        price_list_id: '',
        payment_method: 'cash',
        notes: '',
        items: [],
    });

    // Helper: calculate unit price based on price list & quantity
    const resolveUnitPrice = (
        product: PosProduct,
        qty: number,
        priceListId: number | null,
    ): number => {
        if (!priceListId) {
            return product.cost_price ? product.cost_price * 1.3 : 10.0;
        }
        const matches = product.prices.filter(
            (p) => p.price_list_id === priceListId && p.min_quantity <= qty,
        );
        if (matches.length > 0) {
            // Sort by min_quantity desc to get best tier
            matches.sort((a, b) => b.min_quantity - a.min_quantity);
            return matches[0].unit_price;
        }
        const anyTier = product.prices.find(
            (p) => p.price_list_id === priceListId,
        );
        if (anyTier) return anyTier.unit_price;

        return product.cost_price ? product.cost_price * 1.3 : 10.0;
    };

    // Calculate line totals
    const computeLineTotals = (
        product: PosProduct,
        qty: number,
        unitPrice: number,
    ) => {
        let subtotal = 0;
        let tax = 0;
        let total = 0;

        if (product.tax_classification === 'taxable_18') {
            if (product.price_includes_tax) {
                total = Number((unitPrice * qty).toFixed(4));
                subtotal = Number((total / 1.18).toFixed(4));
                tax = Number((total - subtotal).toFixed(4));
            } else {
                subtotal = Number((unitPrice * qty).toFixed(4));
                tax = Number((subtotal * 0.18).toFixed(4));
                total = Number((subtotal + tax).toFixed(4));
            }
        } else {
            subtotal = Number((unitPrice * qty).toFixed(4));
            tax = 0;
            total = subtotal;
        }

        return { subtotal, tax, total };
    };

    // Add to cart
    const addToCart = (product: PosProduct) => {
        setCart((prev) => {
            const existingIndex = prev.findIndex(
                (item) => item.product.id === product.id,
            );
            const currentWhStock = product.stocks[selectedWarehouseId] ?? 0;

            if (existingIndex > -1) {
                const existing = prev[existingIndex];
                const newQty = existing.quantity + 1;

                if (product.is_physical && newQty > currentWhStock) {
                    alert(
                        `Existencias insuficientes en este almacén. Stock disponible: ${currentWhStock} ${product.unit_of_measure.code}`,
                    );
                    return prev;
                }

                const unitPrice = resolveUnitPrice(
                    product,
                    newQty,
                    selectedPriceListId,
                );
                const { subtotal, tax, total } = computeLineTotals(
                    product,
                    newQty,
                    unitPrice,
                );

                const updated = [...prev];
                updated[existingIndex] = {
                    ...existing,
                    quantity: newQty,
                    unit_price: unitPrice,
                    subtotal,
                    tax_amount: tax,
                    total_amount: total,
                };
                return updated;
            } else {
                if (product.is_physical && 1 > currentWhStock) {
                    alert(
                        `Existencias insuficientes en este almacén. Stock disponible: ${currentWhStock} ${product.unit_of_measure.code}`,
                    );
                    return prev;
                }

                const unitPrice = resolveUnitPrice(
                    product,
                    1,
                    selectedPriceListId,
                );
                const { subtotal, tax, total } = computeLineTotals(
                    product,
                    1,
                    unitPrice,
                );

                return [
                    ...prev,
                    {
                        product,
                        quantity: 1,
                        unit_price: unitPrice,
                        subtotal,
                        tax_amount: tax,
                        total_amount: total,
                    },
                ];
            }
        });
    };

    const updateCartQty = (productId: number, newQty: number) => {
        if (newQty <= 0) {
            removeFromCart(productId);
            return;
        }

        setCart((prev) => {
            return prev.map((item) => {
                if (item.product.id !== productId) return item;

                const currentWhStock =
                    item.product.stocks[selectedWarehouseId] ?? 0;
                if (item.product.is_physical && newQty > currentWhStock) {
                    alert(
                        `Existencias insuficientes. Stock máximo en este almacén: ${currentWhStock} ${item.product.unit_of_measure.code}`,
                    );
                    return item;
                }

                const unitPrice = resolveUnitPrice(
                    item.product,
                    newQty,
                    selectedPriceListId,
                );
                const { subtotal, tax, total } = computeLineTotals(
                    item.product,
                    newQty,
                    unitPrice,
                );

                return {
                    ...item,
                    quantity: newQty,
                    unit_price: unitPrice,
                    subtotal,
                    tax_amount: tax,
                    total_amount: total,
                };
            });
        });
    };

    const removeFromCart = (productId: number) => {
        setCart((prev) => prev.filter((item) => item.product.id !== productId));
    };

    const clearCart = () => {
        setCart([]);
        setOrderNotes('');
        setDiscountType('none');
        setDiscountValue('0');
    };

    // Cart Totals (including global discount preview)
    const cartTotals = useMemo(() => {
        const grossSubtotal = cart.reduce(
            (acc, item) => acc + item.subtotal,
            0,
        );
        const grossTax = cart.reduce((acc, item) => acc + item.tax_amount, 0);
        const grossTotal = cart.reduce(
            (acc, item) => acc + item.total_amount,
            0,
        );
        const discNum = Math.max(0, Number(discountValue) || 0);
        const discount =
            discountType === 'percentage'
                ? Math.min(
                      grossTotal,
                      grossTotal * (Math.min(100, discNum) / 100),
                  )
                : discountType === 'fixed'
                  ? Math.min(grossTotal, discNum)
                  : 0;
        const factor =
            grossTotal > 0
                ? Math.max(0, (grossTotal - discount) / grossTotal)
                : 1;

        return {
            discount,
            subtotal: grossSubtotal * factor,
            tax: grossTax * factor,
            total: Math.max(0, grossTotal - discount),
        };
    }, [cart, discountType, discountValue]);

    // Filtered POS products
    const filteredPosProducts = useMemo(() => {
        if (!posSearch.trim()) return products;
        const q = posSearch.toLowerCase();
        return products.filter(
            (p) =>
                p.name.toLowerCase().includes(q) ||
                p.sku.toLowerCase().includes(q) ||
                (p.barcode && p.barcode.toLowerCase().includes(q)),
        );
    }, [products, posSearch]);

    // Submit Sale
    const handleProcessSale: FormEventHandler = (e) => {
        e.preventDefault();
        if (cart.length === 0) {
            alert('Agregue al menos un producto a la canasta de venta.');
            return;
        }
        if (!selectedWarehouseId) {
            alert('Seleccione el almacén de despacho.');
            return;
        }

        const payload = {
            warehouse_id: String(selectedWarehouseId),
            customer_id: selectedCustomerId ? String(selectedCustomerId) : '',
            price_list_id: selectedPriceListId
                ? String(selectedPriceListId)
                : '',
            payment_method: paymentMethod,
            order_mode: operationMode === 'quote' ? 'draft' : operationMode,
            discount_type: discountType,
            discount_value: Number(discountValue) || 0,
            notes: orderNotes,
            items: cart.map((item) => ({
                product_id: item.product.id,
                quantity: item.quantity,
                unit_price: item.unit_price,
            })),
        };

        const targetUrl =
            operationMode === 'quote'
                ? `/app/${company.slug}/sales/quotes`
                : operationMode === 'sales_note'
                  ? `/app/${company.slug}/sales/notes`
                  : `/app/${company.slug}/sales`;

        saleForm.transform(() => payload);

        saleForm.post(targetUrl, {
            preserveScroll: true,
            onSuccess: (page) => {
                clearCart();
                if (operationMode === 'quote') {
                    setActiveTab('quotes');
                    return;
                }
                const latestOrder = (
                    page.props.orders as SalesOrderSummary[] | undefined
                )?.[0];
                if (latestOrder && operationMode === 'direct_sale') {
                    void openReceipt(latestOrder.id);
                }
            },
        });
    };

    // Open Receipt
    const openReceipt = async (orderId: number) => {
        setReceiptModalOpen(true);
        setReceiptLoading(true);
        try {
            const res = await fetch(`/app/${company.slug}/sales/${orderId}`, {
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
            });
            const data = await res.json();
            setReceiptDetail(data.order);
        } catch (err) {
            console.error('Error fetching receipt:', err);
        } finally {
            setReceiptLoading(false);
        }
    };

    // History filter application
    const applyHistoryFilters = (
        newSearch?: string,
        newWh?: string,
        newPay?: string,
        newDate?: string,
    ) => {
        const queryParams: Record<string, string> = {};
        const q = newSearch !== undefined ? newSearch : historySearch;
        const w = newWh !== undefined ? newWh : historyWh;
        const p = newPay !== undefined ? newPay : historyPayment;
        const d = newDate !== undefined ? newDate : historyDate;

        if (q.trim()) queryParams.search = q.trim();
        if (w !== 'all') queryParams.warehouse_id = w;
        if (p !== 'all') queryParams.payment_method = p;
        if (d.trim()) queryParams.date = d.trim();

        router.get(`/app/${company.slug}/sales`, queryParams, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const paymentIcon = (method: string) => {
        switch (method) {
            case 'cash':
                return <Coins className="h-3.5 w-3.5 text-emerald-600" />;
            case 'card':
                return <CreditCard className="h-3.5 w-3.5 text-blue-600" />;
            case 'transfer':
                return <DollarSign className="h-3.5 w-3.5 text-purple-600" />;
            case 'yape_plin':
                return <QrCode className="h-3.5 w-3.5 text-pink-600" />;
            default:
                return <DollarSign className="h-3.5 w-3.5" />;
        }
    };

    return (
        <>
            <Head title={`Ventas & Terminal POS - ${company.legal_name}`} />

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
                                    Ventas & Terminal POS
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

                    {/* Navigation tabs */}
                    <div className="flex items-center gap-2 rounded-lg border bg-muted/30 p-1">
                        <Button
                            variant={activeTab === 'pos' ? 'default' : 'ghost'}
                            size="sm"
                            onClick={() => setActiveTab('pos')}
                            className="h-8 gap-1.5 text-xs"
                        >
                            <Store className="h-3.5 w-3.5" />
                            Terminal de Venta (POS)
                        </Button>
                        <Button
                            variant={
                                activeTab === 'history' ? 'default' : 'ghost'
                            }
                            size="sm"
                            onClick={() => setActiveTab('history')}
                            className="h-8 gap-1.5 text-xs"
                        >
                            <Receipt className="h-3.5 w-3.5" />
                            Ventas y Pedidos ({orders.length})
                        </Button>
                        <Button
                            variant={
                                activeTab === 'quotes' ? 'default' : 'ghost'
                            }
                            size="sm"
                            onClick={() => setActiveTab('quotes')}
                            className="h-8 gap-1.5 text-xs"
                        >
                            Cotizaciones ({quotes.length})
                        </Button>
                    </div>
                </div>

                {/* KPI Metrics */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Ventas de Hoy
                            </CardTitle>
                            <Coins className="h-4 w-4 text-emerald-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                S/{' '}
                                {stats.today_total.toLocaleString('es-PE', {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                })}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {stats.today_count} operaciones concretadas hoy
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Acumulado del Mes
                            </CardTitle>
                            <DollarSign className="h-4 w-4 text-primary" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                S/{' '}
                                {stats.month_total.toLocaleString('es-PE', {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                })}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Facturación acumulada en el mes calendario
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Total Órdenes Emitidas
                            </CardTitle>
                            <Receipt className="h-4 w-4 text-blue-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {stats.total_orders}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Registro histórico de ventas registradas
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Sede de Despacho
                            </CardTitle>
                            <WarehouseIcon className="h-4 w-4 text-amber-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="truncate text-lg font-bold">
                                {warehouses.find(
                                    (w) => w.id === selectedWarehouseId,
                                )?.name || 'Sin sede'}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Almacén seleccionado para descuento de
                                existencias
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* TAB 1: TERMINAL POS */}
                {activeTab === 'pos' && (
                    <div className="grid gap-6 lg:grid-cols-12">
                        {/* Left Column: Product Selection Catalog */}
                        <div className="space-y-4 lg:col-span-7">
                            {/* POS Configuration Bar */}
                            <div className="grid grid-cols-1 gap-3 rounded-lg border bg-card p-3 sm:grid-cols-3">
                                <div>
                                    <Label className="text-xs font-semibold">
                                        Almacén de Despacho *
                                    </Label>
                                    <select
                                        value={selectedWarehouseId}
                                        onChange={(e) =>
                                            setSelectedWarehouseId(
                                                Number(e.target.value),
                                            )
                                        }
                                        className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs shadow-xs"
                                    >
                                        {warehouses.map((w) => (
                                            <option key={w.id} value={w.id}>
                                                {w.name} ({w.code}){' '}
                                                {w.is_default ? '★' : ''}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <Label className="text-xs font-semibold">
                                        Lista de Precios
                                    </Label>
                                    <select
                                        value={selectedPriceListId || ''}
                                        onChange={(e) =>
                                            setSelectedPriceListId(
                                                e.target.value
                                                    ? Number(e.target.value)
                                                    : null,
                                            )
                                        }
                                        className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs shadow-xs"
                                    >
                                        <option value="">
                                            Precio Base / Sin Lista
                                        </option>
                                        {price_lists.map((pl) => (
                                            <option key={pl.id} value={pl.id}>
                                                {pl.name} ({pl.currency_code})
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <Label className="text-xs font-semibold">
                                        Cliente Comercial
                                    </Label>
                                    <select
                                        value={selectedCustomerId || ''}
                                        onChange={(e) =>
                                            setSelectedCustomerId(
                                                e.target.value
                                                    ? Number(e.target.value)
                                                    : null,
                                            )
                                        }
                                        className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs shadow-xs"
                                    >
                                        <option value="">
                                            Clientes Varios (Sin Documento)
                                        </option>
                                        {customers.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.name}{' '}
                                                {c.document_number
                                                    ? `(${c.document_number})`
                                                    : ''}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Product Search */}
                            <div className="relative">
                                <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Buscar producto por SKU, nombre o escanear código de barras..."
                                    value={posSearch}
                                    onChange={(e) =>
                                        setPosSearch(e.target.value)
                                    }
                                    className="h-10 pl-9"
                                />
                            </div>

                            {/* Products Grid */}
                            <div className="grid max-h-[520px] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
                                {filteredPosProducts.map((p) => {
                                    const whStock =
                                        p.stocks[selectedWarehouseId] ?? 0;
                                    const unitPrice = resolveUnitPrice(
                                        p,
                                        1,
                                        selectedPriceListId,
                                    );
                                    const isOutOfStock =
                                        p.is_physical && whStock <= 0;

                                    return (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => addToCart(p)}
                                            disabled={
                                                isOutOfStock ||
                                                is_read_only ||
                                                !permissions.can_create_order
                                            }
                                            className={`group flex flex-col rounded-lg border p-3 text-left transition-all hover:border-primary hover:shadow-xs ${
                                                isOutOfStock
                                                    ? 'cursor-not-allowed bg-muted/30 opacity-50'
                                                    : 'bg-card hover:bg-card/80'
                                            }`}
                                        >
                                            <div className="mb-1 flex w-full items-center justify-between">
                                                <Badge
                                                    variant="outline"
                                                    className="px-1.5 py-0 font-mono text-[10px]"
                                                >
                                                    {p.sku}
                                                </Badge>
                                                {p.is_physical ? (
                                                    <span
                                                        className={`font-mono text-[11px] font-medium ${
                                                            whStock <= 0
                                                                ? 'font-bold text-destructive'
                                                                : whStock <= 3
                                                                  ? 'text-amber-600'
                                                                  : 'text-muted-foreground'
                                                        }`}
                                                    >
                                                        Stock: {whStock}
                                                    </span>
                                                ) : (
                                                    <span className="text-[10px] font-medium text-blue-600">
                                                        Servicio
                                                    </span>
                                                )}
                                            </div>

                                            <div className="line-clamp-2 flex-1 text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                                                {p.name}
                                            </div>

                                            <div className="mt-2 flex w-full items-baseline justify-between border-t pt-2">
                                                <span className="text-xs text-muted-foreground">
                                                    {p.unit_of_measure.code}
                                                </span>
                                                <span className="font-mono text-sm font-bold text-foreground">
                                                    S/ {unitPrice.toFixed(2)}
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })}

                                {filteredPosProducts.length === 0 && (
                                    <div className="col-span-full py-12 text-center text-muted-foreground">
                                        No se encontraron productos coincidentes
                                        en el catálogo.
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Right Column: POS Cart & Checkout */}
                        <div className="lg:col-span-5">
                            <Card className="flex h-full flex-col shadow-xs">
                                <CardHeader className="flex flex-row items-center justify-between border-b pb-3">
                                    <CardTitle className="flex items-center gap-2 text-base">
                                        <ShoppingCart className="h-4 w-4 text-primary" />
                                        Canasta de Venta
                                        <Badge
                                            variant="secondary"
                                            className="font-mono text-xs"
                                        >
                                            {cart.length}
                                        </Badge>
                                    </CardTitle>
                                    {cart.length > 0 && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={clearCart}
                                            className="h-7 text-xs text-muted-foreground hover:text-destructive"
                                        >
                                            Vaciar
                                        </Button>
                                    )}
                                </CardHeader>

                                <CardContent className="flex flex-1 flex-col justify-between pt-4">
                                    {/* Cart lines */}
                                    <div className="max-h-[300px] flex-1 space-y-2 overflow-y-auto pr-1">
                                        {cart.length > 0 ? (
                                            cart.map((item) => (
                                                <div
                                                    key={item.product.id}
                                                    className="flex items-center justify-between rounded-md border bg-muted/20 p-2 text-xs"
                                                >
                                                    <div className="flex-1 pr-2">
                                                        <div className="line-clamp-1 font-semibold text-foreground">
                                                            {item.product.name}
                                                        </div>
                                                        <div className="font-mono text-[11px] text-muted-foreground">
                                                            S/{' '}
                                                            {item.unit_price.toFixed(
                                                                2,
                                                            )}{' '}
                                                            x{' '}
                                                            {
                                                                item.product
                                                                    .unit_of_measure
                                                                    .code
                                                            }
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-1.5">
                                                        <Button
                                                            variant="outline"
                                                            size="icon"
                                                            onClick={() =>
                                                                updateCartQty(
                                                                    item.product
                                                                        .id,
                                                                    item.quantity -
                                                                        1,
                                                                )
                                                            }
                                                            className="h-6 w-6"
                                                        >
                                                            <Minus className="h-3 w-3" />
                                                        </Button>

                                                        <input
                                                            type="number"
                                                            step="any"
                                                            min="1"
                                                            value={
                                                                item.quantity
                                                            }
                                                            onChange={(e) =>
                                                                updateCartQty(
                                                                    item.product
                                                                        .id,
                                                                    parseFloat(
                                                                        e.target
                                                                            .value,
                                                                    ) || 1,
                                                                )
                                                            }
                                                            className="h-6 w-12 rounded border bg-background text-center font-mono text-xs"
                                                        />

                                                        <Button
                                                            variant="outline"
                                                            size="icon"
                                                            onClick={() =>
                                                                updateCartQty(
                                                                    item.product
                                                                        .id,
                                                                    item.quantity +
                                                                        1,
                                                                )
                                                            }
                                                            className="h-6 w-6"
                                                        >
                                                            <Plus className="h-3 w-3" />
                                                        </Button>

                                                        <div className="w-16 text-right font-mono font-bold">
                                                            S/{' '}
                                                            {item.total_amount.toFixed(
                                                                2,
                                                            )}
                                                        </div>

                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() =>
                                                                removeFromCart(
                                                                    item.product
                                                                        .id,
                                                                )
                                                            }
                                                            className="h-6 w-6 text-muted-foreground hover:text-destructive"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            ))
                                        ) : (
                                            <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                                                <Store className="mb-2 h-10 w-10 stroke-1 opacity-50" />
                                                <p className="text-sm font-medium">
                                                    La canasta de venta está
                                                    vacía
                                                </p>
                                                <p className="text-xs">
                                                    Seleccione productos del
                                                    catálogo izquierdo para
                                                    agregar.
                                                </p>
                                            </div>
                                        )}
                                    </div>

                                    {/* Checkout & Totals */}
                                    <div className="mt-4 space-y-3 border-t pt-4">
                                        {/* Payment method selector */}
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold">
                                                Forma de Pago
                                            </Label>
                                            <div className="grid grid-cols-4 gap-1.5">
                                                {[
                                                    {
                                                        id: 'cash',
                                                        label: 'Efectivo',
                                                        icon: Coins,
                                                    },
                                                    {
                                                        id: 'card',
                                                        label: 'Tarjeta',
                                                        icon: CreditCard,
                                                    },
                                                    {
                                                        id: 'transfer',
                                                        label: 'Transf.',
                                                        icon: DollarSign,
                                                    },
                                                    {
                                                        id: 'yape_plin',
                                                        label: 'Yape / Plin',
                                                        icon: QrCode,
                                                    },
                                                ].map((method) => {
                                                    const Icon = method.icon;
                                                    const isSelected =
                                                        paymentMethod ===
                                                        method.id;
                                                    return (
                                                        <button
                                                            key={method.id}
                                                            type="button"
                                                            onClick={() =>
                                                                setPaymentMethod(
                                                                    method.id,
                                                                )
                                                            }
                                                            className={`flex flex-col items-center justify-center rounded border px-1 py-1.5 text-[11px] font-medium transition-all ${
                                                                isSelected
                                                                    ? 'border-primary bg-primary/10 font-bold text-primary'
                                                                    : 'border-input text-muted-foreground hover:bg-muted/50'
                                                            }`}
                                                        >
                                                            <Icon className="mb-0.5 h-3.5 w-3.5" />
                                                            {method.label}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {/* Breakdown */}
                                        <div className="space-y-1 pt-1 text-xs">
                                            <div className="flex justify-between text-muted-foreground">
                                                <span>Subtotal Base:</span>
                                                <span className="font-mono">
                                                    S/{' '}
                                                    {cartTotals.subtotal.toFixed(
                                                        2,
                                                    )}
                                                </span>
                                            </div>
                                            <div className="flex justify-between text-muted-foreground">
                                                <span>IGV (18%):</span>
                                                <span className="font-mono">
                                                    S/{' '}
                                                    {cartTotals.tax.toFixed(2)}
                                                </span>
                                            </div>
                                            <div className="flex items-baseline justify-between border-t pt-1 text-base font-bold text-foreground">
                                                <span>Total a Cobrar:</span>
                                                <span className="font-mono text-xl text-primary">
                                                    S/{' '}
                                                    {cartTotals.total.toFixed(
                                                        2,
                                                    )}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Discount & Operation Mode Controls */}
                                        <div className="grid grid-cols-3 gap-2">
                                            <select
                                                value={operationMode}
                                                onChange={(e) =>
                                                    setOperationMode(
                                                        e.target.value as
                                                            | 'direct_sale'
                                                            | 'draft'
                                                            | 'quote'
                                                            | 'sales_note',
                                                    )
                                                }
                                                className="flex h-8 rounded-md border border-input bg-background px-2 text-xs"
                                            >
                                                <option value="direct_sale">
                                                    Venta Directa
                                                </option>
                                                <option value="sales_note">
                                                    Nota de Venta
                                                </option>
                                                <option value="draft">
                                                    Pedido (Borrador)
                                                </option>
                                                <option value="quote">
                                                    Cotización
                                                </option>
                                            </select>
                                            <select
                                                value={discountType}
                                                onChange={(e) =>
                                                    setDiscountType(
                                                        e.target.value as
                                                            | 'none'
                                                            | 'percentage'
                                                            | 'fixed',
                                                    )
                                                }
                                                className="flex h-8 rounded-md border border-input bg-background px-2 text-xs"
                                            >
                                                <option value="none">
                                                    Sin Desc.
                                                </option>
                                                <option value="percentage">
                                                    Desc. %
                                                </option>
                                                <option value="fixed">
                                                    Desc. S/
                                                </option>
                                            </select>
                                            <Input
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                disabled={
                                                    discountType === 'none'
                                                }
                                                value={discountValue}
                                                onChange={(e) =>
                                                    setDiscountValue(
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="0.00"
                                                className="h-8 text-xs"
                                            />
                                        </div>

                                        <InputError
                                            message={saleForm.errors.items}
                                        />

                                        {/* Submit Button */}
                                        <Button
                                            type="button"
                                            onClick={handleProcessSale}
                                            disabled={
                                                cart.length === 0 ||
                                                saleForm.processing ||
                                                is_read_only ||
                                                !permissions.can_create_order
                                            }
                                            className="h-11 w-full gap-2 text-sm font-bold"
                                        >
                                            <CheckCircle2 className="h-5 w-5" />
                                            {saleForm.processing
                                                ? 'Procesando...'
                                                : operationMode === 'quote'
                                                  ? 'Emitir Cotización'
                                                  : operationMode === 'draft'
                                                    ? 'Guardar Pedido (Borrador)'
                                                    : 'Completar y Emitir Venta'}
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                )}

                {/* TAB 2: HISTORIAL DE VENTAS */}
                {activeTab === 'history' && (
                    <div className="space-y-4">
                        {/* History Filters */}
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="relative max-w-sm flex-1">
                                <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Buscar por N° orden o cliente..."
                                    value={historySearch}
                                    onChange={(e) =>
                                        setHistorySearch(e.target.value)
                                    }
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter')
                                            applyHistoryFilters(historySearch);
                                    }}
                                    className="pl-8"
                                />
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <select
                                    value={historyWh}
                                    onChange={(e) => {
                                        setHistoryWh(e.target.value);
                                        applyHistoryFilters(
                                            undefined,
                                            e.target.value,
                                            undefined,
                                            undefined,
                                        );
                                    }}
                                    className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
                                >
                                    <option value="all">Todas las Sedes</option>
                                    {warehouses.map((w) => (
                                        <option key={w.id} value={w.id}>
                                            {w.name} ({w.code})
                                        </option>
                                    ))}
                                </select>

                                <select
                                    value={historyPayment}
                                    onChange={(e) => {
                                        setHistoryPayment(e.target.value);
                                        applyHistoryFilters(
                                            undefined,
                                            undefined,
                                            e.target.value,
                                            undefined,
                                        );
                                    }}
                                    className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
                                >
                                    <option value="all">
                                        Todas las Formas de Pago
                                    </option>
                                    <option value="cash">Efectivo</option>
                                    <option value="card">Tarjeta</option>
                                    <option value="transfer">
                                        Transferencia
                                    </option>
                                    <option value="yape_plin">
                                        Yape / Plin
                                    </option>
                                </select>

                                <Input
                                    type="date"
                                    value={historyDate}
                                    onChange={(e) => {
                                        setHistoryDate(e.target.value);
                                        applyHistoryFilters(
                                            undefined,
                                            undefined,
                                            undefined,
                                            e.target.value,
                                        );
                                    }}
                                    className="h-9 w-auto text-xs"
                                />

                                {(historySearch ||
                                    historyWh !== 'all' ||
                                    historyPayment !== 'all' ||
                                    historyDate) && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setHistorySearch('');
                                            setHistoryWh('all');
                                            setHistoryPayment('all');
                                            setHistoryDate('');
                                            applyHistoryFilters(
                                                '',
                                                'all',
                                                'all',
                                                '',
                                            );
                                        }}
                                        className="h-9"
                                    >
                                        Limpiar
                                    </Button>
                                )}
                            </div>
                        </div>

                        {/* History Table */}
                        <div className="rounded-md border bg-card">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                                        <tr>
                                            <th className="px-4 py-3">
                                                N° Orden
                                            </th>
                                            <th className="px-4 py-3">
                                                Fecha y Hora
                                            </th>
                                            <th className="px-4 py-3">
                                                Cliente
                                            </th>
                                            <th className="px-4 py-3">
                                                Sede / Almacén
                                            </th>
                                            <th className="px-4 py-3">
                                                Forma Pago
                                            </th>
                                            <th className="px-4 py-3 text-right">
                                                Total (PEN)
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
                                            orders.map((o) => (
                                                <tr
                                                    key={o.id}
                                                    className="transition-colors hover:bg-muted/30"
                                                >
                                                    <td className="px-4 py-3 font-mono font-bold text-foreground">
                                                        {o.order_number}
                                                    </td>
                                                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                                        {new Date(
                                                            o.created_at,
                                                        ).toLocaleString(
                                                            'es-PE',
                                                            {
                                                                dateStyle:
                                                                    'short',
                                                                timeStyle:
                                                                    'medium',
                                                            },
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="text-xs font-semibold text-foreground">
                                                            {o.customer
                                                                ? o.customer
                                                                      .name
                                                                : 'Clientes Varios'}
                                                        </div>
                                                        {o.customer
                                                            ?.document_number && (
                                                            <div className="font-mono text-[11px] text-muted-foreground">
                                                                {o.customer.document_type.toUpperCase()}
                                                                :{' '}
                                                                {
                                                                    o.customer
                                                                        .document_number
                                                                }
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-xs text-muted-foreground">
                                                        {o.warehouse.name}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="flex items-center gap-1.5 text-xs">
                                                            {paymentIcon(
                                                                o.payment_method,
                                                            )}
                                                            <span>
                                                                {
                                                                    o.payment_method_label
                                                                }
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 text-right font-mono font-bold text-foreground">
                                                        S/{' '}
                                                        {o.total_amount.toFixed(
                                                            2,
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-center">
                                                        <Badge
                                                            variant="outline"
                                                            className="border-emerald-300 bg-emerald-500/10 text-xs text-emerald-600"
                                                        >
                                                            {o.status_label}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-4 py-3 text-center">
                                                        <div className="flex flex-wrap items-center justify-center gap-1">
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() =>
                                                                    openReceipt(
                                                                        o.id,
                                                                    )
                                                                }
                                                                className="h-8 gap-1 text-xs"
                                                            >
                                                                <Receipt className="h-3.5 w-3.5" />
                                                                Ver
                                                            </Button>
                                                            {o.status ===
                                                                'draft' &&
                                                                permissions.can_create_order &&
                                                                !is_read_only && (
                                                                    <Button
                                                                        size="sm"
                                                                        className="h-8 text-xs"
                                                                        onClick={() =>
                                                                            router.post(
                                                                                `/app/${company.slug}/sales/${o.id}/confirm`,
                                                                                {},
                                                                                {
                                                                                    preserveScroll: true,
                                                                                },
                                                                            )
                                                                        }
                                                                    >
                                                                        Confirmar
                                                                    </Button>
                                                                )}
                                                            {o.status ===
                                                                'confirmed' &&
                                                                permissions.can_create_order &&
                                                                !is_read_only && (
                                                                    <Button
                                                                        size="sm"
                                                                        className="h-8 text-xs"
                                                                        onClick={() =>
                                                                            router.post(
                                                                                `/app/${company.slug}/sales/${o.id}/complete`,
                                                                                {},
                                                                                {
                                                                                    preserveScroll: true,
                                                                                },
                                                                            )
                                                                        }
                                                                    >
                                                                        Completar
                                                                    </Button>
                                                                )}
                                                            {o.status !==
                                                                'cancelled' &&
                                                                permissions.can_cancel_order &&
                                                                !is_read_only && (
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        className="h-8 text-xs text-destructive"
                                                                        onClick={() => {
                                                                            if (
                                                                                confirm(
                                                                                    `¿Anular ${o.order_number}? Si ya descontó stock, se revertirá al Kardex.`,
                                                                                )
                                                                            ) {
                                                                                router.post(
                                                                                    `/app/${company.slug}/sales/${o.id}/cancel`,
                                                                                    {},
                                                                                    {
                                                                                        preserveScroll: true,
                                                                                    },
                                                                                );
                                                                            }
                                                                        }}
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
                                                    colSpan={8}
                                                    className="py-8 text-center text-muted-foreground"
                                                >
                                                    No se registran ventas para
                                                    los filtros seleccionados.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* TAB 3: COTIZACIONES DE VENTA */}
                {activeTab === 'quotes' && (
                    <div className="rounded-md border bg-card">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-4 py-3">
                                            N° Cotización
                                        </th>
                                        <th className="px-4 py-3">Cliente</th>
                                        <th className="px-4 py-3">Sede</th>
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
                                                <td className="px-4 py-3 font-mono font-bold">
                                                    {q.quote_number}
                                                </td>
                                                <td className="px-4 py-3 text-xs">
                                                    {q.customer?.name ||
                                                        'Clientes Varios'}
                                                </td>
                                                <td className="px-4 py-3 text-xs text-muted-foreground">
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
                                                        permissions.can_create_order &&
                                                        !is_read_only && (
                                                            <div className="flex justify-center gap-1.5">
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    className="h-8 text-xs"
                                                                    onClick={() =>
                                                                        router.post(
                                                                            `/app/${company.slug}/sales/quotes/${q.id}/convert`,
                                                                            {
                                                                                order_mode:
                                                                                    'draft',
                                                                            },
                                                                            {
                                                                                preserveScroll: true,
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    A Pedido
                                                                </Button>
                                                                <Button
                                                                    size="sm"
                                                                    className="h-8 text-xs"
                                                                    onClick={() =>
                                                                        router.post(
                                                                            `/app/${company.slug}/sales/quotes/${q.id}/convert`,
                                                                            {
                                                                                order_mode:
                                                                                    'direct_sale',
                                                                            },
                                                                            {
                                                                                preserveScroll: true,
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    A Venta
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
                                                No hay cotizaciones de venta
                                                registradas.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* Modal: Comprobante / Recibo de Venta */}
            <Dialog open={receiptModalOpen} onOpenChange={setReceiptModalOpen}>
                <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Receipt className="h-5 w-5 text-primary" />
                            Comprobante Interno de Venta
                        </DialogTitle>
                        <DialogDescription>
                            Detalle de la transacción comercial y despacho de
                            existencias.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="flex-1 overflow-y-auto pr-1">
                        {receiptLoading ? (
                            <div className="py-12 text-center text-sm text-muted-foreground">
                                Cargando detalle del comprobante...
                            </div>
                        ) : receiptDetail ? (
                            <div className="space-y-4 rounded-lg border bg-card p-4 font-sans text-xs">
                                {/* Header Ticket */}
                                <div className="space-y-1 border-b pb-3 text-center">
                                    <div className="text-sm font-bold tracking-wide text-foreground uppercase">
                                        {company.legal_name}
                                    </div>
                                    <div className="text-muted-foreground">
                                        Sede: {receiptDetail.warehouse.name} (
                                        {receiptDetail.warehouse.code})
                                    </div>
                                    <div className="font-mono text-base font-bold text-primary">
                                        {receiptDetail.order_number}
                                    </div>
                                    <div className="font-mono text-[11px] text-muted-foreground">
                                        Fecha: {receiptDetail.created_at}
                                    </div>
                                </div>

                                {/* Customer info */}
                                <div className="space-y-1 border-b pb-3">
                                    <div className="flex justify-between">
                                        <span className="font-semibold text-muted-foreground">
                                            Cliente:
                                        </span>
                                        <span className="font-medium text-foreground">
                                            {receiptDetail.customer
                                                ? receiptDetail.customer.name
                                                : 'Clientes Varios'}
                                        </span>
                                    </div>
                                    {receiptDetail.customer
                                        ?.document_number && (
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground">
                                                Doc:
                                            </span>
                                            <span className="font-mono">
                                                {
                                                    receiptDetail.customer
                                                        .document_type
                                                }
                                                :{' '}
                                                {
                                                    receiptDetail.customer
                                                        .document_number
                                                }
                                            </span>
                                        </div>
                                    )}
                                    <div className="flex justify-between">
                                        <span className="text-muted-foreground">
                                            Atendido por:
                                        </span>
                                        <span>{receiptDetail.user_name}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-muted-foreground">
                                            Pago:
                                        </span>
                                        <span className="font-semibold">
                                            {receiptDetail.payment_method}
                                        </span>
                                    </div>
                                </div>

                                {/* Items Table */}
                                <div className="space-y-2 border-b pb-3">
                                    <div className="text-[10px] font-semibold text-muted-foreground uppercase">
                                        Artículos Despachados
                                    </div>
                                    <table className="w-full text-left">
                                        <thead>
                                            <tr className="border-b text-[10px] text-muted-foreground">
                                                <th className="pb-1">
                                                    Cant. / Detalle
                                                </th>
                                                <th className="pb-1 text-right">
                                                    P. Unit
                                                </th>
                                                <th className="pb-1 text-right">
                                                    Total
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-dashed">
                                            {receiptDetail.items.map((it) => (
                                                <tr key={it.id}>
                                                    <td className="py-1.5 pr-2">
                                                        <div className="font-semibold text-foreground">
                                                            {it.product_name}
                                                        </div>
                                                        <div className="font-mono text-[10px] text-muted-foreground">
                                                            {it.quantity}{' '}
                                                            {it.unit_code} •
                                                            SKU:{' '}
                                                            {it.product_sku}
                                                        </div>
                                                    </td>
                                                    <td className="py-1.5 text-right align-top font-mono text-muted-foreground">
                                                        S/{' '}
                                                        {it.unit_price.toFixed(
                                                            2,
                                                        )}
                                                    </td>
                                                    <td className="py-1.5 text-right align-top font-mono font-bold">
                                                        S/{' '}
                                                        {it.total_amount.toFixed(
                                                            2,
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Totals */}
                                <div className="space-y-1 pt-1 text-xs">
                                    <div className="flex justify-between text-muted-foreground">
                                        <span>Subtotal Base:</span>
                                        <span className="font-mono">
                                            S/{' '}
                                            {receiptDetail.subtotal.toFixed(2)}
                                        </span>
                                    </div>
                                    <div className="flex justify-between text-muted-foreground">
                                        <span>IGV (18%):</span>
                                        <span className="font-mono">
                                            S/{' '}
                                            {receiptDetail.tax_amount.toFixed(
                                                2,
                                            )}
                                        </span>
                                    </div>
                                    <div className="flex justify-between border-t pt-1 text-base font-bold text-foreground">
                                        <span>Total Pagado:</span>
                                        <span className="font-mono text-primary">
                                            S/{' '}
                                            {receiptDetail.total_amount.toFixed(
                                                2,
                                            )}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        ) : null}
                    </div>

                    <DialogFooter className="flex items-center border-t pt-2 sm:justify-between">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => window.print()}
                            className="gap-1.5 text-xs"
                        >
                            <Printer className="h-4 w-4" />
                            Imprimir Ticket
                        </Button>
                        <Button
                            type="button"
                            onClick={() => setReceiptModalOpen(false)}
                        >
                            Cerrar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
