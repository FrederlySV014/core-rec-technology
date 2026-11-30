import { FileCheck2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    currencySymbolFor,
    DEFAULT_BILLING_CURRENCY,
    type BillingPermissions,
    type BillingSalesNoteSummary,
    type CurrencyInfo,
} from './types';

interface SalesNotesTabProps {
    companyCurrency?: CurrencyInfo;
    salesNotes: BillingSalesNoteSummary[];
    permissions: BillingPermissions;
    isReadOnly: boolean;
    onFormalizeNote: (note: BillingSalesNoteSummary) => void;
}

export function BillingSalesNotesTab({
    companyCurrency = DEFAULT_BILLING_CURRENCY,
    salesNotes,
    permissions,
    isReadOnly,
    onFormalizeNote,
}: SalesNotesTabProps) {
    return (
        <div className="rounded-md border bg-card">
            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                        <tr>
                            <th className="px-4 py-3">N° Nota</th>
                            <th className="px-4 py-3">Cliente</th>
                            <th className="px-4 py-3">Sede</th>
                            <th className="px-4 py-3 text-right">Total</th>
                            <th className="px-4 py-3 text-center">Estado</th>
                            <th className="px-4 py-3 text-center">
                                Formalización SUNAT
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {salesNotes.length > 0 ? (
                            salesNotes.map((n) => {
                                const sym = currencySymbolFor(
                                    n.currency_code,
                                    companyCurrency.symbol,
                                );
                                return (
                                    <tr
                                        key={n.id}
                                        className="hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3 font-mono font-bold text-primary">
                                            {n.note_number}
                                        </td>
                                        <td className="px-4 py-3 text-xs">
                                            <div className="font-semibold">
                                                {n.customer_name}
                                            </div>
                                            {n.customer_doc_number && (
                                                <div className="font-mono text-muted-foreground">
                                                    {n.customer_doc_type?.toUpperCase()}
                                                    : {n.customer_doc_number}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-xs text-muted-foreground">
                                            {n.warehouse_name}
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono font-semibold">
                                            {sym} {n.total_amount.toFixed(2)}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <Badge variant="outline">
                                                {n.status_label}
                                            </Badge>
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {n.status === 'issued' &&
                                                permissions.can_issue &&
                                                !isReadOnly && (
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-8 gap-1.5 text-xs"
                                                        onClick={() =>
                                                            onFormalizeNote(n)
                                                        }
                                                    >
                                                        <FileCheck2 className="h-3.5 w-3.5" />
                                                        Formalizar a Factura /
                                                        Boleta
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
                                    No hay notas de venta registradas.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
