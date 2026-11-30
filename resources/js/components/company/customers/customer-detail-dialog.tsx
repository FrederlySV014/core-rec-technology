import { Mail, MapPin, Phone, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
    type CustomerCurrency,
    type CustomerDetailPayload,
    type CustomerDocumentSummary,
    formatCustomerMoney,
} from '@/components/company/customers/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { show as showCustomerRoute } from '@/routes/company/customers';

interface CustomerDetailDialogProps {
    customerId: number | null;
    onClose: () => void;
    companySlug: string;
    currency: CustomerCurrency;
}

export function CustomerDetailDialog({
    customerId,
    onClose,
    companySlug,
    currency,
}: CustomerDetailDialogProps) {
    const [loading, setLoading] = useState(false);
    const [detail, setDetail] = useState<CustomerDetailPayload | null>(null);
    const [docTab, setDocTab] = useState<'orders' | 'quotes' | 'notes'>(
        'orders',
    );

    useEffect(() => {
        if (customerId === null) {
            setDetail(null);
            return;
        }

        const loadDetail = async () => {
            setLoading(true);
            setDocTab('orders');
            try {
                const response = await fetch(
                    showCustomerRoute.url([companySlug, customerId]),
                    {
                        headers: {
                            Accept: 'application/json',
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                    },
                );
                if (!response.ok) {
                    throw new Error('HTTP error');
                }
                const data = (await response.json()) as CustomerDetailPayload;
                setDetail(data);
            } catch {
                toast.error('No se pudo cargar la ficha comercial del cliente.');
                setDetail(null);
            } finally {
                setLoading(false);
            }
        };

        void loadDetail();
    }, [customerId, companySlug]);

    const activeDocs: CustomerDocumentSummary[] = !detail
        ? []
        : docTab === 'orders'
          ? detail.recent_orders
          : docTab === 'quotes'
            ? detail.recent_quotes
            : detail.recent_notes;

    return (
        <Dialog
            open={customerId !== null}
            onOpenChange={(open) => !open && onClose()}
        >
            <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>
                        {detail
                            ? detail.customer.name
                            : 'Ficha Comercial 360°'}
                    </DialogTitle>
                    <DialogDescription>
                        {detail
                            ? `${detail.customer.document_type_label}: ${detail.customer.document_number || 'Sin documento'}${detail.customer.trade_name ? ` • ${detail.customer.trade_name}` : ''}`
                            : 'Cargando perfil e historial comercial...'}
                    </DialogDescription>
                </DialogHeader>

                {loading || !detail ? (
                    <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        Cargando historial del cliente...
                    </div>
                ) : (
                    <div className="flex-1 space-y-4 overflow-y-auto pr-1 text-xs">
                        {/* Contact & Fiscal */}
                        <div className="flex flex-wrap items-center gap-4 rounded-md border bg-muted/30 p-3 text-muted-foreground">
                            <span className="flex items-center gap-1.5">
                                <Phone className="h-3.5 w-3.5 text-primary" />
                                {detail.customer.phone || 'Sin teléfono'}
                            </span>
                            <span className="flex items-center gap-1.5">
                                <Mail className="h-3.5 w-3.5" />
                                {detail.customer.email || 'Sin correo'}
                            </span>
                            <span className="flex items-center gap-1.5">
                                <MapPin className="h-3.5 w-3.5" />
                                {detail.customer.address || 'Sin dirección'}
                            </span>
                        </div>

                        {/* Summary metrics */}
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <div className="rounded-md border p-2.5">
                                <div className="text-[11px] text-muted-foreground">
                                    Total Comprado
                                </div>
                                <div className="mt-0.5 font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">
                                    {formatCustomerMoney(
                                        detail.customer.total_spent,
                                        currency,
                                    )}
                                </div>
                            </div>
                            <div className="rounded-md border p-2.5">
                                <div className="text-[11px] text-muted-foreground">
                                    Ventas / Pedidos
                                </div>
                                <div className="mt-0.5 font-mono text-sm font-bold">
                                    {detail.customer.sales_orders_count}
                                </div>
                            </div>
                            <div className="rounded-md border p-2.5">
                                <div className="text-[11px] text-muted-foreground">
                                    Cotizaciones
                                </div>
                                <div className="mt-0.5 font-mono text-sm font-bold">
                                    {detail.customer.sales_quotes_count ?? 0}
                                </div>
                            </div>
                            <div className="rounded-md border p-2.5">
                                <div className="text-[11px] text-muted-foreground">
                                    Notas de Venta
                                </div>
                                <div className="mt-0.5 font-mono text-sm font-bold">
                                    {detail.customer.sales_notes_count ?? 0}
                                </div>
                            </div>
                        </div>

                        {/* Document Sub-tabs */}
                        <div className="flex gap-2 border-b pb-2">
                            <Button
                                type="button"
                                size="sm"
                                variant={
                                    docTab === 'orders' ? 'default' : 'outline'
                                }
                                onClick={() => setDocTab('orders')}
                                className="h-7 text-xs"
                            >
                                Ventas ({detail.recent_orders.length})
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant={
                                    docTab === 'quotes' ? 'default' : 'outline'
                                }
                                onClick={() => setDocTab('quotes')}
                                className="h-7 text-xs"
                            >
                                Cotizaciones ({detail.recent_quotes.length})
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant={
                                    docTab === 'notes' ? 'default' : 'outline'
                                }
                                onClick={() => setDocTab('notes')}
                                className="h-7 text-xs"
                            >
                                Notas de Venta ({detail.recent_notes.length})
                            </Button>
                        </div>

                        {activeDocs.length > 0 ? (
                            <div className="rounded-md border">
                                <table className="w-full text-left text-xs">
                                    <thead className="border-b bg-muted/40 font-semibold text-muted-foreground uppercase">
                                        <tr>
                                            <th className="px-3 py-2">
                                                Documento
                                            </th>
                                            <th className="px-3 py-2">Sede</th>
                                            <th className="px-3 py-2">Fecha</th>
                                            <th className="px-3 py-2 text-center">
                                                Estado
                                            </th>
                                            <th className="px-3 py-2 text-right">
                                                Total
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {activeDocs.map((doc) => (
                                            <tr key={doc.id}>
                                                <td className="px-3 py-2 font-mono font-semibold">
                                                    {doc.number}
                                                </td>
                                                <td className="px-3 py-2 text-muted-foreground">
                                                    {doc.warehouse_name}
                                                </td>
                                                <td className="px-3 py-2 font-mono text-muted-foreground">
                                                    {doc.created_at
                                                        ? new Date(
                                                              doc.created_at,
                                                          ).toLocaleDateString(
                                                              currency.locale,
                                                          )
                                                        : '—'}
                                                </td>
                                                <td className="px-3 py-2 text-center">
                                                    <Badge variant="outline">
                                                        {doc.status_label}
                                                    </Badge>
                                                </td>
                                                <td className="px-3 py-2 text-right font-mono font-semibold">
                                                    {formatCustomerMoney(
                                                        doc.total_amount,
                                                        currency,
                                                        doc.currency_code,
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="py-6 text-center text-muted-foreground">
                                No hay documentos recientes en esta categoría.
                            </div>
                        )}
                    </div>
                )}

                <DialogFooter className="border-t pt-2">
                    <Button variant="outline" onClick={onClose}>
                        Cerrar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
