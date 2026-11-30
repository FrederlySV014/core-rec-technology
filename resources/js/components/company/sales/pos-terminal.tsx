import { Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    Calculator,
    Calendar,
    CheckCircle2,
    Minus,
    Package,
    Plus,
    RotateCcw,
    Search,
    ShoppingCart,
    Sparkles,
    Store,
    Trash2,
    UserPlus,
} from 'lucide-react';
import { type FormEventHandler, useMemo, useState } from 'react';
import { toast } from 'sonner';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { index as customersIndexRoute } from '@/routes/company/customers';
import { store as storeOrderRoute } from '@/routes/company/sales';
import { store as storeNoteRoute } from '@/routes/company/sales/notes';
import { store as storeQuoteRoute } from '@/routes/company/sales/quotes';
import { PAYMENT_METHOD_OPTIONS } from './status-badges';
import {
    computeLineBreakdown,
    currencySymbolFor,
    DEFAULT_SALES_CURRENCY,
    resolveTierUnitPrice,
    type CartItem,
    type CurrencyInfo,
    type CustomerOption,
    type OperationMode,
    type PaymentMethodValue,
    type PosProduct,
    type PriceListOption,
    type SalesCompany,
    type SalesPermissions,
    type WarehouseOption,
} from './types';

interface PosTerminalProps {
    company: SalesCompany;
    products: PosProduct[];
    warehouses: WarehouseOption[];
    customers: CustomerOption[];
    priceLists: PriceListOption[];
    permissions: SalesPermissions;
    isReadOnly: boolean;
    onOrderCreated?: () => void;
}

const OPERATION_MODES: Array<{
    value: OperationMode;
    label: string;
    description: string;
}> = [
    {
        value: 'direct_sale',
        label: 'Venta POS (Inmediata)',
        description: 'Descuenta stock al emitir',
    },
    {
        value: 'sales_note',
        label: 'Nota de Venta (NV)',
        description: 'Control interno con descuento de stock',
    },
    {
        value: 'draft',
        label: 'Pedido (Borrador)',
        description: 'No descuenta stock hasta confirmar',
    },
    {
        value: 'quote',
        label: 'Cotización (COTV)',
        description: 'Presupuesto sin afectar stock',
    },
];

export function PosTerminal({
    company,
    products,
    warehouses,
    customers,
    priceLists,
    permissions,
    isReadOnly,
}: PosTerminalProps) {
    const companyCurrency: CurrencyInfo =
        company.currency ?? DEFAULT_SALES_CURRENCY;

    const defaultWh = warehouses.find((w) => w.is_default) || warehouses[0];
    const defaultPl = priceLists.find((pl) => pl.is_default) || priceLists[0];

    const [operationMode, setOperationMode] =
        useState<OperationMode>('direct_sale');
    const [selectedWarehouseId, setSelectedWarehouseId] = useState<number>(
        defaultWh ? defaultWh.id : 0,
    );
    const [selectedPriceListId, setSelectedPriceListId] = useState<
        number | null
    >(defaultPl ? defaultPl.id : null);
    const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(
        null,
    );
    const [customerSearch, setCustomerSearch] = useState('');
    const [validUntil, setValidUntil] = useState('');

    const [paymentMethod, setPaymentMethod] =
        useState<PaymentMethodValue>('cash');
    const [cashReceived, setCashReceived] = useState<string>('');
    const [discountType, setDiscountType] = useState<
        'none' | 'percentage' | 'fixed'
    >('none');
    const [discountValue, setDiscountValue] = useState<string>('0');
    const [orderNotes, setOrderNotes] = useState<string>('');

    const [cart, setCart] = useState<CartItem[]>([]);
    const [posSearch, setPosSearch] = useState<string>('');
    const [processing, setProcessing] = useState(false);
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});

    const activePriceList = useMemo(
        () => priceLists.find((pl) => pl.id === selectedPriceListId) ?? null,
        [priceLists, selectedPriceListId],
    );

    const activeCurrencySymbol = currencySymbolFor(
        activePriceList?.currency_code,
        companyCurrency.symbol,
    );

    const requiresImmediateStock =
        operationMode === 'direct_sale' || operationMode === 'sales_note';

    const filteredCustomers = useMemo(() => {
        const needle = customerSearch.trim().toLowerCase();
        if (!needle) {
            return customers;
        }

        return customers.filter(
            (c) =>
                c.name.toLowerCase().includes(needle) ||
                (c.document_number &&
                    c.document_number.toLowerCase().includes(needle)),
        );
    }, [customers, customerSearch]);

    const filteredPosProducts = useMemo(() => {
        if (!posSearch.trim()) {
            return products;
        }

        const q = posSearch.trim().toLowerCase();
        return products.filter(
            (p) =>
                p.name.toLowerCase().includes(q) ||
                p.sku.toLowerCase().includes(q) ||
                (p.barcode && p.barcode.toLowerCase().includes(q)),
        );
    }, [products, posSearch]);

    const handlePriceListChange = (nextPriceListId: number | null) => {
        setSelectedPriceListId(nextPriceListId);

        setCart((prev) =>
            prev.map((item) => {
                if (item.price_overridden) {
                    return item;
                }

                const { unitPrice, hasConfiguredPrice } = resolveTierUnitPrice(
                    item.product,
                    item.quantity,
                    nextPriceListId,
                );
                const breakdown = computeLineBreakdown(
                    item.product,
                    item.quantity,
                    unitPrice,
                    item.discount_percent,
                );

                return {
                    ...item,
                    unit_price: unitPrice,
                    has_configured_price: hasConfiguredPrice,
                    ...breakdown,
                };
            }),
        );
    };

    const addToCart = (product: PosProduct) => {
        const currentWhStock = product.stocks[selectedWarehouseId] ?? 0;

        const existingIndex = cart.findIndex(
            (item) => item.product.id === product.id,
        );

        if (existingIndex > -1) {
            const existing = cart[existingIndex];
            const newQty = Number((existing.quantity + 1).toFixed(4));

            if (
                requiresImmediateStock &&
                product.is_physical &&
                newQty > currentWhStock
            ) {
                toast.error(
                    `Existencias insuficientes en esta sede. Stock disponible: ${currentWhStock} ${product.unit_of_measure.code}`,
                );
                return;
            }

            setCart((prev) =>
                prev.map((item, idx) => {
                    if (idx !== existingIndex) {
                        return item;
                    }

                    const resolved = item.price_overridden
                        ? {
                              unitPrice: item.unit_price,
                              hasConfiguredPrice: item.has_configured_price,
                          }
                        : resolveTierUnitPrice(
                              product,
                              newQty,
                              selectedPriceListId,
                          );
                    const breakdown = computeLineBreakdown(
                        product,
                        newQty,
                        resolved.unitPrice,
                        item.discount_percent,
                    );

                    return {
                        ...item,
                        quantity: newQty,
                        unit_price: resolved.unitPrice,
                        has_configured_price: resolved.hasConfiguredPrice,
                        ...breakdown,
                    };
                }),
            );
            return;
        }

        if (requiresImmediateStock && product.is_physical && currentWhStock < 1) {
            toast.error(
                `Sin stock suficiente en esta sede (${currentWhStock} ${product.unit_of_measure.code}). Cambia a Pedido Borrador o Cotización si deseas registrarlo sin stock.`,
            );
            return;
        }

        const { unitPrice, hasConfiguredPrice } = resolveTierUnitPrice(
            product,
            1,
            selectedPriceListId,
        );
        const breakdown = computeLineBreakdown(product, 1, unitPrice, 0);

        setCart((prev) => [
            ...prev,
            {
                product,
                quantity: 1,
                unit_price: unitPrice,
                price_overridden: false,
                has_configured_price: hasConfiguredPrice,
                discount_percent: 0,
                ...breakdown,
            },
        ]);
    };

    const removeFromCart = (productId: number) => {
        setCart((prev) =>
            prev.filter((item) => item.product.id !== productId),
        );
    };

    const updateCartQty = (productId: number, newQty: number) => {
        if (newQty <= 0) {
            removeFromCart(productId);
            return;
        }

        const target = cart.find((item) => item.product.id === productId);
        if (!target) {
            return;
        }

        const currentWhStock = target.product.stocks[selectedWarehouseId] ?? 0;
        if (
            requiresImmediateStock &&
            target.product.is_physical &&
            newQty > currentWhStock
        ) {
            toast.error(
                `Stock máximo en esta sede: ${currentWhStock} ${target.product.unit_of_measure.code}`,
            );
            return;
        }

        setCart((prev) =>
            prev.map((item) => {
                if (item.product.id !== productId) {
                    return item;
                }

                const resolved = item.price_overridden
                    ? {
                          unitPrice: item.unit_price,
                          hasConfiguredPrice: item.has_configured_price,
                      }
                    : resolveTierUnitPrice(
                          item.product,
                          newQty,
                          selectedPriceListId,
                      );
                const breakdown = computeLineBreakdown(
                    item.product,
                    newQty,
                    resolved.unitPrice,
                    item.discount_percent,
                );

                return {
                    ...item,
                    quantity: newQty,
                    unit_price: resolved.unitPrice,
                    has_configured_price: resolved.hasConfiguredPrice,
                    ...breakdown,
                };
            }),
        );
    };

    const updateCartUnitPrice = (productId: number, unitPrice: number) => {
        const safePrice = Math.max(0, Number.isFinite(unitPrice) ? unitPrice : 0);

        setCart((prev) =>
            prev.map((item) => {
                if (item.product.id !== productId) {
                    return item;
                }

                const breakdown = computeLineBreakdown(
                    item.product,
                    item.quantity,
                    safePrice,
                    item.discount_percent,
                );

                return {
                    ...item,
                    unit_price: safePrice,
                    price_overridden: true,
                    ...breakdown,
                };
            }),
        );
    };

    const resetCartItemPrice = (productId: number) => {
        setCart((prev) =>
            prev.map((item) => {
                if (item.product.id !== productId) {
                    return item;
                }

                const { unitPrice, hasConfiguredPrice } = resolveTierUnitPrice(
                    item.product,
                    item.quantity,
                    selectedPriceListId,
                );
                const breakdown = computeLineBreakdown(
                    item.product,
                    item.quantity,
                    unitPrice,
                    item.discount_percent,
                );

                return {
                    ...item,
                    unit_price: unitPrice,
                    price_overridden: false,
                    has_configured_price: hasConfiguredPrice,
                    ...breakdown,
                };
            }),
        );
    };

    const updateCartLineDiscount = (
        productId: number,
        discountPercent: number,
    ) => {
        const clampedPct = Math.min(
            100,
            Math.max(0, Number.isFinite(discountPercent) ? discountPercent : 0),
        );

        setCart((prev) =>
            prev.map((item) => {
                if (item.product.id !== productId) {
                    return item;
                }

                const breakdown = computeLineBreakdown(
                    item.product,
                    item.quantity,
                    item.unit_price,
                    clampedPct,
                );

                return {
                    ...item,
                    discount_percent: clampedPct,
                    ...breakdown,
                };
            }),
        );
    };

    const clearCart = () => {
        setCart([]);
        setOrderNotes('');
        setDiscountType('none');
        setDiscountValue('0');
        setCashReceived('');
        setValidUntil('');
        setFormErrors({});
    };

    const stockDeficitItems = useMemo(() => {
        if (!requiresImmediateStock) {
            return [];
        }

        return cart.filter((item) => {
            if (!item.product.is_physical) {
                return false;
            }
            const available = item.product.stocks[selectedWarehouseId] ?? 0;
            return item.quantity > available;
        });
    }, [cart, requiresImmediateStock, selectedWarehouseId]);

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
        const lineDiscounts = cart.reduce(
            (acc, item) => acc + item.discount_amount,
            0,
        );
        const discNum = Math.max(0, Number(discountValue) || 0);
        const globalDiscount =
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
                ? Math.max(0, (grossTotal - globalDiscount) / grossTotal)
                : 1;

        return {
            lineDiscounts,
            globalDiscount,
            totalDiscount: lineDiscounts + globalDiscount,
            subtotal: grossSubtotal * factor,
            tax: grossTax * factor,
            total: Math.max(0, grossTotal - globalDiscount),
        };
    }, [cart, discountType, discountValue]);

    const cashNumeric = Number(cashReceived);
    const cashDifference =
        cashReceived.trim() !== '' && Number.isFinite(cashNumeric)
            ? cashNumeric - cartTotals.total
            : null;

    const submitLabel = (() => {
        if (processing) {
            return 'Procesando operación...';
        }
        switch (operationMode) {
            case 'direct_sale':
                return 'Completar y Emitir Venta';
            case 'sales_note':
                return 'Emitir Nota de Venta';
            case 'draft':
                return 'Guardar Pedido Borrador';
            case 'quote':
                return 'Generar Cotización';
        }
    })();

    const handleProcessSale: FormEventHandler = (e) => {
        e.preventDefault();

        if (cart.length === 0) {
            toast.error('Agregue al menos un ítem a la canasta de venta.');
            return;
        }
        if (!selectedWarehouseId) {
            toast.error('Seleccione el almacén o sede de despacho.');
            return;
        }
        if (stockDeficitItems.length > 0) {
            toast.error(
                `Hay ${stockDeficitItems.length} producto(s) sin stock suficiente en la sede seleccionada.`,
            );
            return;
        }

        const basePayload = {
            warehouse_id: selectedWarehouseId,
            customer_id: selectedCustomerId,
            price_list_id: selectedPriceListId,
            discount_type: discountType,
            discount_value: Number(discountValue) || 0,
            notes: orderNotes.trim() || null,
            items: cart.map((item) => ({
                product_id: item.product.id,
                quantity: item.quantity,
                unit_price: item.unit_price,
                discount_percent: item.discount_percent,
            })),
        };

        const targetUrl =
            operationMode === 'quote'
                ? storeQuoteRoute.url(company.slug)
                : operationMode === 'sales_note'
                  ? storeNoteRoute.url(company.slug)
                  : storeOrderRoute.url(company.slug);

        const payload =
            operationMode === 'quote'
                ? {
                      ...basePayload,
                      valid_until: validUntil || null,
                  }
                : operationMode === 'sales_note'
                  ? {
                        ...basePayload,
                        payment_method: paymentMethod,
                    }
                  : {
                        ...basePayload,
                        payment_method: paymentMethod,
                        order_mode: operationMode,
                    };

        setProcessing(true);
        setFormErrors({});

        router.post(targetUrl, payload, {
            preserveScroll: true,
            onSuccess: () => {
                clearCart();
                if (operationMode === 'quote') {
                    toast.success('Cotización generada exitosamente.');
                } else if (operationMode === 'sales_note') {
                    toast.success('Nota de Venta emitida exitosamente.');
                } else if (operationMode === 'draft') {
                    toast.success('Pedido borrador guardado exitosamente.');
                } else {
                    toast.success('Venta completada exitosamente.');
                }
            },
            onError: (errors) => {
                setFormErrors(errors as Record<string, string>);
                const firstError = Object.values(errors)[0];
                toast.error(
                    firstError ||
                        'No se pudo procesar la operación. Revise los datos ingresados.',
                );
            },
            onFinish: () => setProcessing(false),
        });
    };

    return (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left: Product Picker */}
            <div className="space-y-4 lg:col-span-7">
                {/* Configuration bar */}
                <Card className="border-primary/20 bg-primary/5">
                    <CardContent className="space-y-3 p-4">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div className="space-y-1">
                                <Label className="text-xs font-semibold">
                                    Sede de Despacho
                                </Label>
                                <select
                                    className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs focus:ring-1 focus:ring-ring focus:outline-none"
                                    value={selectedWarehouseId}
                                    onChange={(e) =>
                                        setSelectedWarehouseId(
                                            Number(e.target.value),
                                        )
                                    }
                                >
                                    {warehouses.map((wh) => (
                                        <option key={wh.id} value={wh.id}>
                                            {wh.name} ({wh.code})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="space-y-1">
                                <Label className="text-xs font-semibold">
                                    Lista de Precios
                                </Label>
                                <select
                                    className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs focus:ring-1 focus:ring-ring focus:outline-none"
                                    value={selectedPriceListId ?? ''}
                                    onChange={(e) =>
                                        handlePriceListChange(
                                            e.target.value
                                                ? Number(e.target.value)
                                                : null,
                                        )
                                    }
                                >
                                    <option value="">Sin tarifa asignada</option>
                                    {priceLists.map((pl) => (
                                        <option key={pl.id} value={pl.id}>
                                            {pl.name} ({pl.currency_code})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="space-y-1">
                                <Label className="text-xs font-semibold">
                                    Tipo de Operación
                                </Label>
                                <select
                                    className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs font-semibold focus:ring-1 focus:ring-ring focus:outline-none"
                                    value={operationMode}
                                    onChange={(e) =>
                                        setOperationMode(
                                            e.target.value as OperationMode,
                                        )
                                    }
                                >
                                    {OPERATION_MODES.map((m) => (
                                        <option key={m.value} value={m.value}>
                                            {m.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                            <div
                                className={
                                    operationMode === 'quote'
                                        ? 'space-y-1 sm:col-span-8'
                                        : 'space-y-1 sm:col-span-12'
                                }
                            >
                                <div className="flex items-center justify-between">
                                    <Label className="text-xs font-semibold">
                                        Cliente Comercial
                                    </Label>
                                    {permissions.can_manage_customers && (
                                        <Link
                                            href={customersIndexRoute.url(
                                                company.slug,
                                            )}
                                            className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                                        >
                                            <UserPlus className="h-3 w-3" />
                                            Gestionar Clientes
                                        </Link>
                                    )}
                                </div>
                                <div className="flex gap-2">
                                    <Input
                                        placeholder="Filtrar cliente por nombre o doc..."
                                        value={customerSearch}
                                        onChange={(e) =>
                                            setCustomerSearch(e.target.value)
                                        }
                                        className="h-9 max-w-[200px] text-xs"
                                    />
                                    <select
                                        className="flex h-9 flex-1 rounded-md border border-input bg-background px-2.5 text-xs focus:ring-1 focus:ring-ring focus:outline-none"
                                        value={selectedCustomerId ?? ''}
                                        onChange={(e) =>
                                            setSelectedCustomerId(
                                                e.target.value
                                                    ? Number(e.target.value)
                                                    : null,
                                            )
                                        }
                                    >
                                        <option value="">
                                            Clientes Varios (Genérico)
                                        </option>
                                        {filteredCustomers.map((c) => (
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

                            {operationMode === 'quote' && (
                                <div className="space-y-1 sm:col-span-4">
                                    <Label className="flex items-center gap-1 text-xs font-semibold">
                                        <Calendar className="h-3.5 w-3.5 text-primary" />
                                        Válida Hasta
                                    </Label>
                                    <Input
                                        type="date"
                                        value={validUntil}
                                        onChange={(e) =>
                                            setValidUntil(e.target.value)
                                        }
                                        className="h-9 text-xs"
                                    />
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* Product Search */}
                <div className="relative">
                    <Search className="absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Buscar producto o servicio por nombre, código SKU o código de barras..."
                        className="h-10 bg-card pl-10 text-sm"
                        value={posSearch}
                        onChange={(e) => setPosSearch(e.target.value)}
                    />
                </div>

                {/* Product Grid */}
                <div className="grid max-h-[600px] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
                    {filteredPosProducts.length > 0 ? (
                        filteredPosProducts.map((p) => {
                            const whStock = p.stocks[selectedWarehouseId] ?? 0;
                            const { unitPrice, hasConfiguredPrice } =
                                resolveTierUnitPrice(
                                    p,
                                    1,
                                    selectedPriceListId,
                                );
                            const outOfStock = p.is_physical && whStock <= 0;
                            const blockedByStock =
                                requiresImmediateStock && outOfStock;

                            return (
                                <button
                                    key={p.id}
                                    type="button"
                                    disabled={isReadOnly || blockedByStock}
                                    onClick={() => addToCart(p)}
                                    className={`group relative flex flex-col justify-between rounded-xl border bg-card p-3 text-left transition-all hover:border-primary/50 hover:shadow-sm ${
                                        blockedByStock
                                            ? 'cursor-not-allowed opacity-50'
                                            : 'cursor-pointer active:scale-[0.98]'
                                    }`}
                                >
                                    <div className="space-y-2">
                                        <div className="flex items-start justify-between gap-2">
                                            {p.primary_image_url ? (
                                                <img
                                                    src={p.primary_image_url}
                                                    alt={p.name}
                                                    className="h-10 w-10 shrink-0 rounded-md border object-cover"
                                                />
                                            ) : (
                                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-muted/50 text-muted-foreground">
                                                    {p.is_physical ? (
                                                        <Package className="h-4 w-4" />
                                                    ) : (
                                                        <Sparkles className="h-4 w-4 text-purple-500" />
                                                    )}
                                                </div>
                                            )}

                                            {!p.is_physical ? (
                                                <Badge
                                                    variant="outline"
                                                    className="border-purple-300 bg-purple-500/10 text-[10px] text-purple-700 dark:text-purple-300"
                                                >
                                                    Servicio
                                                </Badge>
                                            ) : outOfStock ? (
                                                <Badge
                                                    variant="outline"
                                                    className="border-amber-300 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                                                >
                                                    {requiresImmediateStock
                                                        ? 'Agotado'
                                                        : 'Stock: 0'}
                                                </Badge>
                                            ) : (
                                                <Badge
                                                    variant="outline"
                                                    className="border-emerald-300 bg-emerald-500/10 font-mono text-[10px] text-emerald-700 dark:text-emerald-300"
                                                >
                                                    {whStock}{' '}
                                                    {p.unit_of_measure.code}
                                                </Badge>
                                            )}
                                        </div>

                                        <div>
                                            <div className="font-mono text-[10px] text-muted-foreground">
                                                {p.sku}
                                            </div>
                                            <h3 className="line-clamp-2 text-xs leading-snug font-semibold text-foreground group-hover:text-primary">
                                                {p.name}
                                            </h3>
                                        </div>
                                    </div>

                                    <div className="mt-3 flex items-baseline justify-between border-t pt-2">
                                        {hasConfiguredPrice ? (
                                            <span className="font-mono text-sm font-bold text-primary">
                                                {activeCurrencySymbol}{' '}
                                                {unitPrice.toFixed(2)}
                                            </span>
                                        ) : (
                                            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                                                Sin tarifa
                                            </span>
                                        )}
                                        <span className="text-[10px] text-muted-foreground">
                                            / {p.unit_of_measure.code}
                                        </span>
                                    </div>
                                </button>
                            );
                        })
                    ) : (
                        <div className="col-span-full py-12 text-center text-sm text-muted-foreground">
                            No se encontraron productos ni servicios.
                        </div>
                    )}
                </div>
            </div>

            {/* Right: Cart & Payment Terminal */}
            <div className="lg:col-span-5">
                <Card className="sticky top-6 border-2 border-primary/20 shadow-md">
                    <CardHeader className="border-b bg-muted/30 px-4 py-3">
                        <div className="flex items-center justify-between">
                            <CardTitle className="flex items-center gap-2 text-base">
                                <ShoppingCart className="h-4 w-4 text-primary" />
                                Ticket de Venta ({cart.length})
                            </CardTitle>
                            {cart.length > 0 && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={clearCart}
                                    className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                                >
                                    Vaciar
                                </Button>
                            )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                            {
                                OPERATION_MODES.find(
                                    (m) => m.value === operationMode,
                                )?.description
                            }
                        </p>
                    </CardHeader>

                    <form onSubmit={handleProcessSale}>
                        <CardContent className="space-y-4 p-4">
                            {stockDeficitItems.length > 0 && (
                                <div className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
                                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                                    <div>
                                        <strong>
                                            Stock insuficiente tras cambio de
                                            sede:
                                        </strong>{' '}
                                        ajusta las cantidades marcadas o cambia a
                                        Pedido Borrador / Cotización.
                                    </div>
                                </div>
                            )}

                            {/* Cart Items List */}
                            <div className="max-h-[310px] space-y-2.5 overflow-y-auto pr-1">
                                {cart.length > 0 ? (
                                    cart.map((item) => {
                                        const availableWh =
                                            item.product.stocks[
                                                selectedWarehouseId
                                            ] ?? 0;
                                        const hasDeficit =
                                            requiresImmediateStock &&
                                            item.product.is_physical &&
                                            item.quantity > availableWh;

                                        return (
                                            <div
                                                key={item.product.id}
                                                className={`space-y-2 rounded-lg border p-2.5 text-xs ${
                                                    hasDeficit
                                                        ? 'border-rose-400 bg-rose-500/5'
                                                        : 'bg-background'
                                                }`}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="truncate font-semibold text-foreground">
                                                                {
                                                                    item.product
                                                                        .name
                                                                }
                                                            </span>
                                                            {!item.product
                                                                .is_physical && (
                                                                <Badge
                                                                    variant="outline"
                                                                    className="h-4 border-purple-300 bg-purple-500/10 px-1 text-[9px] text-purple-700 dark:text-purple-300"
                                                                >
                                                                    Servicio
                                                                </Badge>
                                                            )}
                                                        </div>
                                                        <div className="font-mono text-[10px] text-muted-foreground">
                                                            {item.product.sku}
                                                            {item.product
                                                                .is_physical &&
                                                                ` • Disp. sede: ${availableWh} ${item.product.unit_of_measure.code}`}
                                                        </div>
                                                        {hasDeficit && (
                                                            <div className="mt-0.5 text-[10px] font-medium text-rose-600 dark:text-rose-400">
                                                                Excede stock de
                                                                sede (máx.{' '}
                                                                {availableWh})
                                                            </div>
                                                        )}
                                                    </div>

                                                    <div className="flex items-center gap-2">
                                                        <span className="font-mono font-bold text-foreground">
                                                            {activeCurrencySymbol}{' '}
                                                            {item.total_amount.toFixed(
                                                                2,
                                                            )}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                removeFromCart(
                                                                    item.product
                                                                        .id,
                                                                )
                                                            }
                                                            className="text-muted-foreground hover:text-destructive"
                                                            aria-label="Quitar producto"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-12 items-center gap-2">
                                                    {/* Quantity */}
                                                    <div className="col-span-5 flex items-center gap-1">
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="icon"
                                                            className="h-7 w-7 shrink-0"
                                                            onClick={() =>
                                                                updateCartQty(
                                                                    item.product
                                                                        .id,
                                                                    Number(
                                                                        (
                                                                            item.quantity -
                                                                            1
                                                                        ).toFixed(
                                                                            4,
                                                                        ),
                                                                    ),
                                                                )
                                                            }
                                                        >
                                                            <Minus className="h-3 w-3" />
                                                        </Button>
                                                        <Input
                                                            type="number"
                                                            step="0.01"
                                                            min="0.01"
                                                            value={
                                                                item.quantity
                                                            }
                                                            onChange={(e) =>
                                                                updateCartQty(
                                                                    item.product
                                                                        .id,
                                                                    Number(
                                                                        e.target
                                                                            .value,
                                                                    ),
                                                                )
                                                            }
                                                            className="h-7 px-1 text-center font-mono text-xs"
                                                        />
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="icon"
                                                            className="h-7 w-7 shrink-0"
                                                            onClick={() =>
                                                                updateCartQty(
                                                                    item.product
                                                                        .id,
                                                                    Number(
                                                                        (
                                                                            item.quantity +
                                                                            1
                                                                        ).toFixed(
                                                                            4,
                                                                        ),
                                                                    ),
                                                                )
                                                            }
                                                        >
                                                            <Plus className="h-3 w-3" />
                                                        </Button>
                                                    </div>

                                                    {/* Unit Price */}
                                                    <div className="col-span-4">
                                                        <div className="flex items-center gap-1">
                                                            <span className="text-[10px] text-muted-foreground">
                                                                P.U.
                                                            </span>
                                                            <Input
                                                                type="number"
                                                                step="0.01"
                                                                min="0"
                                                                value={
                                                                    item.unit_price
                                                                }
                                                                onChange={(e) =>
                                                                    updateCartUnitPrice(
                                                                        item
                                                                            .product
                                                                            .id,
                                                                        Number(
                                                                            e
                                                                                .target
                                                                                .value,
                                                                        ),
                                                                    )
                                                                }
                                                                className="h-7 px-1.5 text-right font-mono text-xs"
                                                            />
                                                            {item.price_overridden && (
                                                                <button
                                                                    type="button"
                                                                    title="Restaurar precio de tarifa"
                                                                    onClick={() =>
                                                                        resetCartItemPrice(
                                                                            item
                                                                                .product
                                                                                .id,
                                                                        )
                                                                    }
                                                                    className="text-muted-foreground hover:text-primary"
                                                                >
                                                                    <RotateCcw className="h-3 w-3" />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Line Discount % */}
                                                    <div className="col-span-3">
                                                        <div className="flex items-center gap-1">
                                                            <span className="text-[10px] text-muted-foreground">
                                                                %
                                                            </span>
                                                            <Input
                                                                type="number"
                                                                step="1"
                                                                min="0"
                                                                max="100"
                                                                title="Descuento de línea (%)"
                                                                value={
                                                                    item.discount_percent
                                                                }
                                                                onChange={(e) =>
                                                                    updateCartLineDiscount(
                                                                        item
                                                                            .product
                                                                            .id,
                                                                        Number(
                                                                            e
                                                                                .target
                                                                                .value,
                                                                        ),
                                                                    )
                                                                }
                                                                className="h-7 px-1 text-right font-mono text-xs"
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })
                                ) : (
                                    <div className="flex flex-col items-center justify-center py-8 text-center text-muted-foreground">
                                        <Store className="mb-2 h-8 w-8 opacity-20" />
                                        <p className="text-xs">
                                            La canasta está vacía. Haz clic en
                                            un producto para agregarlo.
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* Payment & Global Discount */}
                            <div className="space-y-3 border-t pt-3">
                                {operationMode !== 'quote' && (
                                    <div className="space-y-2">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold">
                                                Método de Pago
                                            </Label>
                                            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                                                {PAYMENT_METHOD_OPTIONS.map(
                                                    (pm) => (
                                                        <button
                                                            key={pm.value}
                                                            type="button"
                                                            onClick={() =>
                                                                setPaymentMethod(
                                                                    pm.value,
                                                                )
                                                            }
                                                            className={`flex items-center justify-center rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                                                                paymentMethod ===
                                                                pm.value
                                                                    ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                                                                    : 'bg-background hover:bg-muted'
                                                            }`}
                                                        >
                                                            {pm.shortLabel}
                                                        </button>
                                                    ),
                                                )}
                                            </div>
                                        </div>

                                        {paymentMethod === 'cash' &&
                                            cart.length > 0 && (
                                                <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-2.5 py-2 text-xs">
                                                    <div className="flex items-center gap-1.5 font-medium text-muted-foreground">
                                                        <Calculator className="h-3.5 w-3.5 text-emerald-600" />
                                                        <span>Recibido:</span>
                                                    </div>
                                                    <Input
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        placeholder={cartTotals.total.toFixed(
                                                            2,
                                                        )}
                                                        value={cashReceived}
                                                        onChange={(e) =>
                                                            setCashReceived(
                                                                e.target.value,
                                                            )
                                                        }
                                                        className="h-7 w-24 text-right font-mono text-xs"
                                                    />
                                                    <div className="min-w-[95px] text-right font-mono">
                                                        {cashDifference ===
                                                        null ? (
                                                            <span className="text-muted-foreground">
                                                                Vuelto: —
                                                            </span>
                                                        ) : cashDifference >=
                                                          0 ? (
                                                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                                                Vuelto:{' '}
                                                                {
                                                                    activeCurrencySymbol
                                                                }{' '}
                                                                {cashDifference.toFixed(
                                                                    2,
                                                                )}
                                                            </span>
                                                        ) : (
                                                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                                                                Falta:{' '}
                                                                {
                                                                    activeCurrencySymbol
                                                                }{' '}
                                                                {Math.abs(
                                                                    cashDifference,
                                                                ).toFixed(2)}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                    </div>
                                )}

                                {/* Global Discount */}
                                <div className="grid grid-cols-2 gap-2">
                                    <div className="space-y-1">
                                        <Label className="text-xs font-semibold">
                                            Descuento Global
                                        </Label>
                                        <select
                                            className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs focus:ring-1 focus:ring-ring focus:outline-none"
                                            value={discountType}
                                            onChange={(e) =>
                                                setDiscountType(
                                                    e.target.value as
                                                        | 'none'
                                                        | 'percentage'
                                                        | 'fixed',
                                                )
                                            }
                                        >
                                            <option value="none">
                                                Sin descuento
                                            </option>
                                            <option value="percentage">
                                                Porcentaje (%)
                                            </option>
                                            <option value="fixed">
                                                Monto Fijo (
                                                {activeCurrencySymbol})
                                            </option>
                                        </select>
                                    </div>

                                    {discountType !== 'none' && (
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold">
                                                {discountType === 'percentage'
                                                    ? '% Descuento'
                                                    : `Descuento (${activeCurrencySymbol})`}
                                            </Label>
                                            <Input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                max={
                                                    discountType ===
                                                    'percentage'
                                                        ? '100'
                                                        : undefined
                                                }
                                                value={discountValue}
                                                onChange={(e) =>
                                                    setDiscountValue(
                                                        e.target.value,
                                                    )
                                                }
                                                className="h-8 text-right font-mono text-xs"
                                            />
                                        </div>
                                    )}
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-semibold">
                                        Notas / Referencia (Opcional)
                                    </Label>
                                    <Input
                                        placeholder="Observaciones de entrega o referencia..."
                                        value={orderNotes}
                                        onChange={(e) =>
                                            setOrderNotes(e.target.value)
                                        }
                                        className="h-8 text-xs"
                                    />
                                </div>

                                {/* Totals */}
                                <div className="space-y-1 rounded-lg bg-muted/50 p-3 text-xs">
                                    {cartTotals.totalDiscount > 0 && (
                                        <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                                            <span>Descuento Total:</span>
                                            <span className="font-mono font-semibold">
                                                - {activeCurrencySymbol}{' '}
                                                {cartTotals.totalDiscount.toFixed(
                                                    2,
                                                )}
                                            </span>
                                        </div>
                                    )}
                                    <div className="flex justify-between text-muted-foreground">
                                        <span>Op. Gravada / Subtotal:</span>
                                        <span className="font-mono">
                                            {activeCurrencySymbol}{' '}
                                            {cartTotals.subtotal.toFixed(2)}
                                        </span>
                                    </div>
                                    <div className="flex justify-between text-muted-foreground">
                                        <span>IGV (18%):</span>
                                        <span className="font-mono">
                                            {activeCurrencySymbol}{' '}
                                            {cartTotals.tax.toFixed(2)}
                                        </span>
                                    </div>
                                    <div className="flex justify-between border-t pt-1.5 text-base font-bold text-foreground">
                                        <span>TOTAL A COBRAR:</span>
                                        <span className="font-mono text-primary">
                                            {activeCurrencySymbol}{' '}
                                            {cartTotals.total.toFixed(2)}
                                        </span>
                                    </div>
                                </div>

                                <InputError
                                    message={
                                        formErrors.items ||
                                        formErrors.warehouse_id ||
                                        formErrors.customer_id
                                    }
                                />

                                <Button
                                    type="submit"
                                    disabled={
                                        processing ||
                                        cart.length === 0 ||
                                        stockDeficitItems.length > 0 ||
                                        !permissions.can_create_order ||
                                        isReadOnly
                                    }
                                    className="h-11 w-full gap-2 text-sm font-bold shadow-sm"
                                >
                                    <CheckCircle2 className="h-4 w-4" />
                                    {submitLabel}
                                </Button>
                            </div>
                        </CardContent>
                    </form>
                </Card>
            </div>
        </div>
    );
}
