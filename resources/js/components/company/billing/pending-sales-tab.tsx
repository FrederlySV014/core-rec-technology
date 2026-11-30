import { FileCheck2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    currencySymbolFor,
    DEFAULT_BILLING_CURRENCY,
    type BillingPermissions,
    type CurrencyInfo,
    type PendingSalesOrderSummary,
} from './types';

interface PendingSalesTabProps {
    companyCurrency?: CurrencyInfo;
    orders: PendingSalesOrderSummary[];
    permissions: BillingPermissions;
    isReadOnly: boolean;
    onIssueOrder: (order: PendingSalesOrderSummary) => void;
}

export function PendingSalesTab({
    companyCurrency = DEFAULT_BILLING_CURRENCY,
    orders,
    permissions,
    isReadOnly,
    onIssueOrder,
}: PendingSalesTabProps) {
    return (
        <div className="rounded-md border bg-card">
            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                        <tr>
                            <th className="px-4 py-3">N° Venta POS</th>
                            <th className="px-4 py-3">Cliente</th>
                            <th className="px-4 py-3">Sede</th>
                            <th className="px-4 py-3">Pago</th>
                            <th className="px-4 py-3 text-right">Total</th>
                            <th className="px-4 py-3 text-center">Emisión</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {orders.length > 0 ? (
                            orders.map((o) => {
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
                                        <td className="px-4 py-3 text-xs">
                                            <div className="font-semibold">
                                                {o.customer_name}
                                            </div>
                                            {o.customer_doc_number && (
                                                <div className="font-mono text-muted-foreground">
                                                    {o.customer_doc_type?.toUpperCase()}
                                                    : {o.customer_doc_number}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-xs text-muted-foreground">
                                            {o.warehouse_name}
                                        </td>
                                        <td className="px-4 py-3 text-xs text-muted-foreground">
                                            {o.payment_method_label}
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono font-semibold">
                                            {sym} {o.total_amount.toFixed(2)}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {permissions.can_issue &&
                                                !isReadOnly && (
                                                    <Button
                                                        size="sm"
                                                        className="h-8 gap-1.5 text-xs"
                                                        onClick={() =>
                                                            onIssueOrder(o)
                                                        }
                                                    >
                                                        <FileCheck2 className="h-3.5 w-3.5" />
                                                        Emitir CPE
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
                                    Todas las ventas completadas ya cuentan con
                                    comprobante electrónico vigente.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
