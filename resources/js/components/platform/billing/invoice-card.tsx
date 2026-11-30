import { Link } from '@inertiajs/react';
import {
    Building2,
    Check,
    Copy,
    Eye,
    FileCheck2,
    MoreHorizontal,
    Paperclip,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { InvoiceStatusBadge } from './invoice-status-badge';
import {
    extraordinaryCategoryLabel,
    formatDateDisplay,
    formatMoney,
    formatPaymentMethod,
    type InvoiceItem,
    invoiceTypeLabel,
    paymentSourceLabel,
    type PlatformBillingPermissions,
} from './types';

interface InvoiceCardProps {
    invoice: InvoiceItem;
    can: PlatformBillingPermissions;
    onInspect: (invoice: InvoiceItem) => void;
    onPay: (invoice: InvoiceItem) => void;
    onVoid: (invoice: InvoiceItem) => void;
}

export function InvoiceCard({
    invoice,
    can,
    onInspect,
    onPay,
    onVoid,
}: InvoiceCardProps) {
    const [copiedToken, setCopiedToken] = useState(false);

    const canCollect =
        can.manage_billing &&
        (invoice.status === 'pending' || invoice.status === 'overdue');

    const handleCopyPaymentCode = () => {
        if (!invoice.payment_token) return;
        const checkoutUrl = `${window.location.origin}/pay/${invoice.payment_token}`;
        void navigator.clipboard?.writeText(checkoutUrl);
        setCopiedToken(true);
        setTimeout(() => setCopiedToken(false), 2000);
    };

    return (
        <Card className="transition-shadow hover:shadow-sm">
            <CardContent className="p-5">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <code className="rounded bg-muted px-2 py-0.5 text-sm font-bold">
                                {invoice.invoice_number}
                            </code>
                            <Badge
                                variant={
                                    invoice.invoice_type === 'extraordinary'
                                        ? 'secondary'
                                        : 'outline'
                                }
                                className="text-[11px]"
                            >
                                {invoiceTypeLabel(invoice.invoice_type)}
                            </Badge>
                            {invoice.invoice_type === 'extraordinary' &&
                                invoice.extraordinary_category && (
                                    <Badge
                                        variant="outline"
                                        className="text-[11px] font-normal"
                                    >
                                        {extraordinaryCategoryLabel(
                                            invoice.extraordinary_category,
                                        )}
                                    </Badge>
                                )}
                            <InvoiceStatusBadge
                                status={invoice.status}
                                daysOverdue={invoice.days_overdue}
                            />
                        </div>

                        <p className="font-semibold text-foreground">
                            {invoice.concept}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            {invoice.company && (
                                <span className="flex items-center gap-1 font-medium text-foreground">
                                    <Building2 className="h-3.5 w-3.5 text-primary" />
                                    {invoice.company.legal_name} (
                                    {invoice.company.tax_id_type}:{' '}
                                    {invoice.company.tax_id})
                                </span>
                            )}
                            {invoice.license && (
                                <Link
                                    href={`/platform/licenses?search=${encodeURIComponent(invoice.license.license_key)}`}
                                    className="text-primary hover:underline"
                                >
                                    Licencia: {invoice.license.license_key}
                                </Link>
                            )}
                            {invoice.billing_period_start &&
                                invoice.billing_period_end && (
                                    <span>
                                        Periodo:{' '}
                                        {formatDateDisplay(
                                            invoice.billing_period_start,
                                        )}{' '}
                                        –{' '}
                                        {formatDateDisplay(
                                            invoice.billing_period_end,
                                        )}
                                    </span>
                                )}
                            <span>
                                Emisión: {formatDateDisplay(invoice.issued_at)}
                            </span>
                            <span>
                                Vencimiento:{' '}
                                <strong className="text-foreground">
                                    {formatDateDisplay(invoice.due_at)}
                                </strong>
                            </span>
                        </div>

                        {invoice.status === 'paid' && (
                            <div className="flex flex-wrap items-center gap-3 text-xs text-emerald-700 dark:text-emerald-400">
                                <Badge
                                    variant="outline"
                                    className="border-emerald-500/40 text-[11px] text-emerald-700 dark:text-emerald-300"
                                >
                                    {paymentSourceLabel(invoice.payment_source)}
                                </Badge>
                                <span>
                                    Medio:{' '}
                                    <strong>
                                        {formatPaymentMethod(
                                            invoice.payment_method,
                                        )}
                                    </strong>
                                </span>
                                {invoice.payment_reference && (
                                    <span>
                                        Ref:{' '}
                                        <code>{invoice.payment_reference}</code>
                                    </span>
                                )}
                                {invoice.evidence_url && (
                                    <a
                                        href={invoice.evidence_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 font-medium underline"
                                    >
                                        <Paperclip className="h-3 w-3" />
                                        Voucher adjunto
                                    </a>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 lg:justify-end">
                        <div className="text-right">
                            <div className="text-lg font-bold">
                                {formatMoney(
                                    invoice.total_amount,
                                    invoice.currency_code,
                                )}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                                Subt:{' '}
                                {formatMoney(
                                    invoice.subtotal,
                                    invoice.currency_code,
                                )}{' '}
                                + IGV:{' '}
                                {formatMoney(
                                    invoice.tax_amount,
                                    invoice.currency_code,
                                )}
                            </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                            <Button
                                variant="secondary"
                                size="sm"
                                className="h-8 gap-1.5"
                                onClick={() => onInspect(invoice)}
                            >
                                <Eye className="h-3.5 w-3.5" />
                                Detalle
                            </Button>

                            {canCollect && (
                                <>
                                    {invoice.payment_token && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-8 gap-1.5"
                                            onClick={handleCopyPaymentCode}
                                        >
                                            {copiedToken ? (
                                                <>
                                                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                                                    Copiado
                                                </>
                                            ) : (
                                                <>
                                                    <Copy className="h-3.5 w-3.5" />
                                                    Link Pago
                                                </>
                                            )}
                                        </Button>
                                    )}

                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button
                                                variant="outline"
                                                size="icon"
                                                className="h-8 w-8"
                                                aria-label="Acciones excepcionales"
                                            >
                                                <MoreHorizontal className="h-4 w-4" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent
                                            align="end"
                                            className="w-56"
                                        >
                                            <DropdownMenuLabel>
                                                Excepciones Auditadas
                                            </DropdownMenuLabel>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem
                                                onSelect={() => onPay(invoice)}
                                            >
                                                <FileCheck2 className="h-4 w-4 text-primary" />
                                                Conciliar Voucher Bancario
                                            </DropdownMenuItem>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem
                                                onSelect={() => onVoid(invoice)}
                                                className="text-destructive focus:text-destructive"
                                            >
                                                <XCircle className="h-4 w-4 text-destructive" />
                                                Anular Comprobante
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
