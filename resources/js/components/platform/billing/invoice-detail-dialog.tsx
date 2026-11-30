import { Link } from '@inertiajs/react';
import {
    Building2,
    CalendarClock,
    Download,
    ExternalLink,
    Printer,
    Receipt,
    UserCheck,
} from 'lucide-react';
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
import { InvoiceStatusBadge } from './invoice-status-badge';
import {
    extraordinaryCategoryLabel,
    formatDateDisplay,
    formatMoney,
    formatPaymentMethod,
    type InvoiceItem,
    invoiceTypeLabel,
    paymentSourceLabel,
} from './types';

interface InvoiceDetailDialogProps {
    invoice: InvoiceItem | null;
    onClose: () => void;
}

export function InvoiceDetailDialog({
    invoice,
    onClose,
}: InvoiceDetailDialogProps) {
    if (!invoice) {
        return null;
    }

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <div className="flex flex-wrap items-center gap-2 pr-6">
                        <Receipt className="h-5 w-5 text-primary" />
                        <DialogTitle>
                            Comprobante B2B {invoice.invoice_number}
                        </DialogTitle>
                        <Badge variant="outline">
                            {invoiceTypeLabel(invoice.invoice_type)}
                        </Badge>
                        <InvoiceStatusBadge
                            status={invoice.status}
                            daysOverdue={invoice.days_overdue}
                        />
                    </div>
                    <DialogDescription>{invoice.concept}</DialogDescription>
                </DialogHeader>

                <div className="space-y-4 text-sm">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5 rounded-lg border bg-muted/20 p-4 text-xs">
                            <div className="flex items-center gap-1.5 font-semibold tracking-wider text-muted-foreground uppercase">
                                <Building2 className="h-3.5 w-3.5" />
                                Cliente Facturado
                            </div>
                            {invoice.company ? (
                                <div className="space-y-1">
                                    <p className="text-sm font-semibold text-foreground">
                                        {invoice.company.legal_name}
                                    </p>
                                    <p className="text-muted-foreground">
                                        {invoice.company.tax_id_type}:{' '}
                                        {invoice.company.tax_id}
                                    </p>
                                    <Link
                                        href={`/platform/companies?search=${encodeURIComponent(invoice.company.slug)}`}
                                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                                    >
                                        /app/{invoice.company.slug}
                                        <ExternalLink className="h-3 w-3" />
                                    </Link>
                                </div>
                            ) : (
                                <p className="text-muted-foreground">
                                    Sin empresa vinculada
                                </p>
                            )}
                        </div>

                        <div className="space-y-1.5 rounded-lg border bg-muted/20 p-4 text-xs">
                            <div className="flex items-center gap-1.5 font-semibold tracking-wider text-muted-foreground uppercase">
                                <CalendarClock className="h-3.5 w-3.5" />
                                Fechas y Ciclo
                            </div>
                            <div className="space-y-1">
                                <p>
                                    Emisión:{' '}
                                    <strong>
                                        {formatDateDisplay(invoice.issued_at)}
                                    </strong>
                                </p>
                                <p>
                                    Vencimiento:{' '}
                                    <strong>
                                        {formatDateDisplay(invoice.due_at)}
                                    </strong>
                                </p>
                                {invoice.billing_period_start &&
                                    invoice.billing_period_end && (
                                        <p>
                                            Periodo Facturado:{' '}
                                            <strong>
                                                {formatDateDisplay(
                                                    invoice.billing_period_start,
                                                )}{' '}
                                                –{' '}
                                                {formatDateDisplay(
                                                    invoice.billing_period_end,
                                                )}
                                            </strong>
                                        </p>
                                    )}
                                {invoice.invoice_type === 'extraordinary' &&
                                    invoice.extraordinary_category && (
                                        <p>
                                            Categoría:{' '}
                                            <strong>
                                                {extraordinaryCategoryLabel(
                                                    invoice.extraordinary_category,
                                                )}
                                            </strong>
                                        </p>
                                    )}
                                {invoice.license && (
                                    <p>
                                        Licencia:{' '}
                                        <Link
                                            href={`/platform/licenses?search=${encodeURIComponent(invoice.license.license_key)}`}
                                            className="font-mono font-medium text-primary hover:underline"
                                        >
                                            {invoice.license.license_key}
                                        </Link>{' '}
                                        ({invoice.license.plan_name})
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Financial Breakdown */}
                    <div className="rounded-lg border p-4">
                        <div className="mb-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                            Desglose Contable ({invoice.currency_code})
                        </div>
                        <div className="space-y-1.5 text-xs">
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">
                                    Base Imponible / Subtotal
                                </span>
                                <span className="font-mono font-medium">
                                    {formatMoney(
                                        invoice.subtotal,
                                        invoice.currency_code,
                                    )}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">
                                    IGV (18%)
                                </span>
                                <span className="font-mono font-medium">
                                    {formatMoney(
                                        invoice.tax_amount,
                                        invoice.currency_code,
                                    )}
                                </span>
                            </div>
                            <div className="flex justify-between border-t pt-2 text-sm font-bold">
                                <span>Importe Total Facturado</span>
                                <span className="font-mono text-primary">
                                    {formatMoney(
                                        invoice.total_amount,
                                        invoice.currency_code,
                                    )}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Payment & Audit Trail */}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5 rounded-lg border bg-muted/20 p-4 text-xs">
                            <div className="font-semibold tracking-wider text-muted-foreground uppercase">
                                Conciliación y Canal de Pago
                            </div>
                            {invoice.status === 'paid' ? (
                                <div className="space-y-1">
                                    <p>
                                        Origen:{' '}
                                        <strong>
                                            {paymentSourceLabel(
                                                invoice.payment_source,
                                            )}
                                        </strong>
                                    </p>
                                    {invoice.payment_gateway && (
                                        <p>
                                            Pasarela:{' '}
                                            <strong className="uppercase">
                                                {invoice.payment_gateway}
                                            </strong>{' '}
                                            (
                                            <code>
                                                {invoice.gateway_transaction_id}
                                            </code>
                                            )
                                        </p>
                                    )}
                                    <p>
                                        Método:{' '}
                                        <strong>
                                            {formatPaymentMethod(
                                                invoice.payment_method,
                                            )}
                                        </strong>
                                    </p>
                                    <p>
                                        N° Operación:{' '}
                                        <code>
                                            {invoice.payment_reference || '—'}
                                        </code>
                                    </p>
                                    <p>
                                        Fecha de Pago:{' '}
                                        <strong>
                                            {formatDateDisplay(invoice.paid_at)}
                                        </strong>
                                    </p>
                                    {invoice.reconciled_by && (
                                        <p>
                                            Conciliado por:{' '}
                                            <strong>
                                                {invoice.reconciled_by.name}
                                            </strong>
                                        </p>
                                    )}
                                    {invoice.evidence_url && (
                                        <div className="pt-1">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                asChild
                                                className="h-7 gap-1.5 text-xs"
                                            >
                                                <a
                                                    href={invoice.evidence_url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                >
                                                    <Download className="h-3.5 w-3.5" />
                                                    Descargar Voucher (
                                                    {invoice.evidence_original_name ||
                                                        'Evidencia'}
                                                    )
                                                </a>
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-1 text-muted-foreground">
                                    <p>
                                        En espera de pago del cliente (portal
                                        digital o transferencia).
                                    </p>
                                    {invoice.payment_token && (
                                        <div className="space-y-1.5">
                                            <p>
                                                Token Pasarela:{' '}
                                                <code className="break-all text-foreground">
                                                    {invoice.payment_token}
                                                </code>
                                            </p>
                                            <a
                                                href={`/pay/${invoice.payment_token}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                                            >
                                                Abrir Portal de Pago B2B
                                                <ExternalLink className="h-3 w-3" />
                                            </a>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="space-y-1.5 rounded-lg border bg-muted/20 p-4 text-xs">
                            <div className="flex items-center gap-1.5 font-semibold tracking-wider text-muted-foreground uppercase">
                                <UserCheck className="h-3.5 w-3.5" />
                                Emisión y Trazabilidad
                            </div>
                            {invoice.created_by ? (
                                <div className="space-y-1">
                                    <p className="font-medium text-foreground">
                                        {invoice.created_by.name}
                                    </p>
                                    <p className="text-muted-foreground">
                                        {invoice.created_by.email}
                                    </p>
                                </div>
                            ) : (
                                <p className="text-muted-foreground">
                                    Emitido automáticamente por el motor de
                                    facturación SaaS
                                </p>
                            )}
                        </div>
                    </div>

                    {invoice.notes && (
                        <div className="rounded-lg border bg-muted/20 p-3 text-xs">
                            <span className="font-semibold text-muted-foreground">
                                Notas / Historial:{' '}
                            </span>
                            <span>{invoice.notes}</span>
                        </div>
                    )}
                </div>

                <DialogFooter className="border-t pt-3 print:hidden">
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={() => window.print()}
                        className="gap-1.5"
                    >
                        <Printer className="h-3.5 w-3.5" />
                        Imprimir Comprobante
                    </Button>
                    <Button type="button" variant="outline" onClick={onClose}>
                        Cerrar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
