import { Link } from '@inertiajs/react';
import { FileCheck2, Search, ShoppingCart } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { index as billingIndexRoute } from '@/routes/company/billing';
import { index as salesIndexRoute } from '@/routes/company/sales';
import {
    currencySymbolFor,
    DEFAULT_STOREFRONT_CURRENCY,
    type CurrencyInfo,
    type OnlineOrderSummary,
} from './types';

interface OnlineOrdersTabProps {
    companySlug: string;
    companyCurrency?: CurrencyInfo;
    onlineOrders: OnlineOrderSummary[];
}

export function OnlineOrdersTab({
    companySlug,
    companyCurrency = DEFAULT_STOREFRONT_CURRENCY,
    onlineOrders,
}: OnlineOrdersTabProps) {
    const [search, setSearch] = useState('');

    const filtered = useMemo(() => {
        const needle = search.trim().toLowerCase();
        if (!needle) {
            return onlineOrders;
        }

        return onlineOrders.filter(
            (o) =>
                o.order_number.toLowerCase().includes(needle) ||
                (o.external_reference?.toLowerCase().includes(needle) ??
                    false) ||
                o.customer_name.toLowerCase().includes(needle),
        );
    }, [onlineOrders, search]);

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
                <div className="relative min-w-[240px] flex-1">
                    <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Buscar por referencia externa, N° orden ERP o cliente..."
                        className="h-9 pl-9 text-xs"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" asChild>
                        <Link
                            href={salesIndexRoute.url(companySlug)}
                            className="gap-1.5 text-xs"
                        >
                            <ShoppingCart className="h-3.5 w-3.5" />
                            Ver en Ventas
                        </Link>
                    </Button>
                    <Button variant="outline" size="sm" asChild>
                        <Link
                            href={billingIndexRoute.url(companySlug)}
                            className="gap-1.5 text-xs"
                        >
                            <FileCheck2 className="h-3.5 w-3.5" />
                            Facturar en SUNAT
                        </Link>
                    </Button>
                </div>
            </div>

            <div className="rounded-md border bg-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                            <tr>
                                <th className="px-4 py-3">N° Orden ERP</th>
                                <th className="px-4 py-3">
                                    Referencia Ecommerce
                                </th>
                                <th className="px-4 py-3">Cliente</th>
                                <th className="px-4 py-3">Sede Despacho</th>
                                <th className="px-4 py-3 text-right">Total</th>
                                <th className="px-4 py-3 text-center">
                                    Estado ERP
                                </th>
                                <th className="px-4 py-3 text-center">
                                    CPE SUNAT
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {filtered.length > 0 ? (
                                filtered.map((o) => {
                                    const sym = currencySymbolFor(
                                        o.currency_code,
                                        companyCurrency.symbol,
                                    );
                                    return (
                                        <tr
                                            key={o.id}
                                            className="hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3 font-mono font-bold text-primary">
                                                {o.order_number}
                                            </td>
                                            <td className="px-4 py-3 font-mono text-xs">
                                                {o.external_reference || '—'}
                                            </td>
                                            <td className="px-4 py-3 text-xs font-medium">
                                                {o.customer_name}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-muted-foreground">
                                                {o.warehouse_name}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono font-semibold">
                                                {sym}{' '}
                                                {o.total_amount.toFixed(2)}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <Badge variant="outline">
                                                    {o.status_label}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                {o.electronic_document_number ? (
                                                    <Badge
                                                        variant="outline"
                                                        className="border-emerald-300 bg-emerald-500/10 font-mono text-xs text-emerald-700 dark:text-emerald-300"
                                                    >
                                                        {
                                                            o.electronic_document_number
                                                        }
                                                    </Badge>
                                                ) : (
                                                    <span className="text-xs text-muted-foreground">
                                                        Pendiente
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td
                                        colSpan={7}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        No se han recibido pedidos desde la API
                                        de Tienda Virtual aún.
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
