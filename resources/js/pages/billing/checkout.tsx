import { Head } from '@inertiajs/react';
import {
    AlertTriangle,
    Building2,
    CheckCircle2,
    Clock,
    Copy,
    Check,
    CreditCard,
    Printer,
    QrCode,
    Receipt,
    ShieldCheck,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';

interface PublicInvoiceProps {
    invoice: {
        invoice_number: string;
        invoice_type: string;
        concept: string;
        currency_code: string;
        subtotal: number;
        tax_amount: number;
        total_amount: number;
        status: string;
        issued_at: string;
        due_at: string;
        billing_period_start: string | null;
        billing_period_end: string | null;
        paid_at: string | null;
        payment_gateway: string | null;
        payment_method: string | null;
        payment_reference: string | null;
        payment_token: string | null;
        company: {
            legal_name: string;
            trade_name: string | null;
            tax_id_type: string;
            tax_id: string;
            slug: string;
        } | null;
        license: {
            license_key: string;
            plan_name: string;
        } | null;
    };
}

function formatMoney(amount: number, currency: string): string {
    const symbol = currency === 'USD' ? 'US$' : 'S/';
    return `${symbol} ${amount.toLocaleString('es-PE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function formatDate(dateStr: string | null): string {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('es-PE', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
    });
}

export default function InvoiceCheckout({ invoice }: PublicInvoiceProps) {
    const [selectedChannel, setSelectedChannel] = useState<
        'card' | 'wallet' | 'transfer'
    >('wallet');
    const [copiedCode, setCopiedCode] = useState(false);

    const isPayable =
        invoice.status === 'pending' || invoice.status === 'overdue';

    const copyPaymentCode = () => {
        const text = `${invoice.invoice_number} | TOKEN: ${invoice.payment_token ?? ''}`;
        void navigator.clipboard?.writeText(text);
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
    };

    const renderStatusBadge = () => {
        switch (invoice.status) {
            case 'paid':
                return (
                    <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Comprobante Pagado
                    </Badge>
                );
            case 'overdue':
                return (
                    <Badge variant="destructive" className="gap-1">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Vencido (Pendiente de Pago)
                    </Badge>
                );
            case 'voided':
                return (
                    <Badge variant="secondary" className="gap-1">
                        <XCircle className="h-3.5 w-3.5" />
                        Anulado
                    </Badge>
                );
            default:
                return (
                    <Badge
                        variant="secondary"
                        className="gap-1 border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                    >
                        <Clock className="h-3.5 w-3.5" />
                        Pendiente de Pago
                    </Badge>
                );
        }
    };

    return (
        <>
            <Head title={`Pago B2B ${invoice.invoice_number}`} />

            <div className="min-h-screen bg-muted/30 px-4 py-10">
                <div className="mx-auto max-w-3xl space-y-6">
                    {/* Brand Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                                <Receipt className="h-5 w-5" />
                            </div>
                            <div>
                                <div className="text-sm font-bold tracking-tight">
                                    Rec Technology SaaS — Portal de Pagos B2B
                                </div>
                                <div className="text-xs text-muted-foreground">
                                    Checkout oficial verificado por token de
                                    cobranza
                                </div>
                            </div>
                        </div>

                        {renderStatusBadge()}
                    </div>

                    {/* Main Invoice Summary Card */}
                    <Card>
                        <CardHeader className="border-b pb-4">
                            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                                <div className="space-y-1">
                                    <CardDescription className="font-mono text-xs uppercase">
                                        Comprobante {invoice.invoice_number}
                                    </CardDescription>
                                    <CardTitle className="text-xl">
                                        {invoice.concept}
                                    </CardTitle>
                                    {invoice.company && (
                                        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                                            <Building2 className="h-4 w-4 text-primary" />
                                            <span className="font-medium text-foreground">
                                                {invoice.company.legal_name}
                                            </span>{' '}
                                            ({invoice.company.tax_id_type}:{' '}
                                            {invoice.company.tax_id})
                                        </p>
                                    )}
                                </div>

                                <div className="text-left sm:text-right">
                                    <div className="text-xs text-muted-foreground">
                                        Importe Total
                                    </div>
                                    <div className="text-2xl font-bold text-primary">
                                        {formatMoney(
                                            invoice.total_amount,
                                            invoice.currency_code,
                                        )}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                        Vencimiento:{' '}
                                        <strong className="text-foreground">
                                            {formatDate(invoice.due_at)}
                                        </strong>
                                    </div>
                                </div>
                            </div>
                        </CardHeader>

                        <CardContent className="space-y-6 pt-5">
                            {/* Accounting breakdown */}
                            <div className="grid gap-3 rounded-lg border bg-muted/20 p-4 text-xs sm:grid-cols-3">
                                <div>
                                    <span className="text-muted-foreground">
                                        Base Imponible / Subtotal
                                    </span>
                                    <div className="mt-0.5 font-mono text-sm font-semibold">
                                        {formatMoney(
                                            invoice.subtotal,
                                            invoice.currency_code,
                                        )}
                                    </div>
                                </div>
                                <div>
                                    <span className="text-muted-foreground">
                                        IGV (18%)
                                    </span>
                                    <div className="mt-0.5 font-mono text-sm font-semibold">
                                        {formatMoney(
                                            invoice.tax_amount,
                                            invoice.currency_code,
                                        )}
                                    </div>
                                </div>
                                <div>
                                    <span className="text-muted-foreground">
                                        Licencia / Periodo
                                    </span>
                                    <div className="mt-0.5 font-medium">
                                        {invoice.license?.license_key ??
                                            'Cargo Extraordinario'}
                                        {invoice.billing_period_start &&
                                            invoice.billing_period_end && (
                                                <span className="block text-muted-foreground">
                                                    {formatDate(
                                                        invoice.billing_period_start,
                                                    )}{' '}
                                                    –{' '}
                                                    {formatDate(
                                                        invoice.billing_period_end,
                                                    )}
                                                </span>
                                            )}
                                    </div>
                                </div>
                            </div>

                            {invoice.status === 'paid' && (
                                <div className="space-y-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm">
                                    <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
                                        <CheckCircle2 className="h-5 w-5" />
                                        Pago confirmado y conciliado
                                    </div>
                                    <div className="grid gap-2 text-xs sm:grid-cols-3">
                                        <div>
                                            <span className="text-muted-foreground">
                                                Fecha de confirmación:
                                            </span>
                                            <div className="font-medium">
                                                {formatDate(invoice.paid_at)}
                                            </div>
                                        </div>
                                        <div>
                                            <span className="text-muted-foreground">
                                                Pasarela / Método:
                                            </span>
                                            <div className="font-medium uppercase">
                                                {invoice.payment_gateway ??
                                                    'Conciliación B2B'}{' '}
                                                (
                                                {invoice.payment_method ??
                                                    'digital'}
                                                )
                                            </div>
                                        </div>
                                        <div>
                                            <span className="text-muted-foreground">
                                                N° Referencia / Transacción:
                                            </span>
                                            <div className="font-mono font-semibold">
                                                {invoice.payment_reference ??
                                                    '—'}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="pt-1 print:hidden">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="gap-1.5"
                                            onClick={() => window.print()}
                                        >
                                            <Printer className="h-3.5 w-3.5" />
                                            Imprimir Constancia
                                        </Button>
                                    </div>
                                </div>
                            )}

                            {invoice.status === 'voided' && (
                                <div className="rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground">
                                    Este comprobante fue anulado
                                    administrativamente y ya no admite pagos.
                                </div>
                            )}

                            {isPayable && (
                                <div className="space-y-4">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant={
                                                selectedChannel === 'wallet'
                                                    ? 'default'
                                                    : 'outline'
                                            }
                                            className="gap-1.5"
                                            onClick={() =>
                                                setSelectedChannel('wallet')
                                            }
                                        >
                                            <QrCode className="h-4 w-4" />
                                            Billetera Digital (Yape / Plin QR)
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant={
                                                selectedChannel === 'card'
                                                    ? 'default'
                                                    : 'outline'
                                            }
                                            className="gap-1.5"
                                            onClick={() =>
                                                setSelectedChannel('card')
                                            }
                                        >
                                            <CreditCard className="h-4 w-4" />
                                            Tarjeta Corporativa / Pasarela
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant={
                                                selectedChannel === 'transfer'
                                                    ? 'default'
                                                    : 'outline'
                                            }
                                            className="gap-1.5"
                                            onClick={() =>
                                                setSelectedChannel('transfer')
                                            }
                                        >
                                            <Building2 className="h-4 w-4" />
                                            Transferencia Interbancaria
                                        </Button>
                                    </div>

                                    <div className="space-y-3 rounded-lg border bg-background p-4 text-sm">
                                        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                                            <div>
                                                <div className="text-xs text-muted-foreground">
                                                    Código Único de Cobro B2B
                                                </div>
                                                <code className="text-xs font-bold">
                                                    {invoice.payment_token}
                                                </code>
                                            </div>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="h-8 gap-1.5"
                                                onClick={copyPaymentCode}
                                            >
                                                {copiedCode ? (
                                                    <>
                                                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                                                        Copiado
                                                    </>
                                                ) : (
                                                    <>
                                                        <Copy className="h-3.5 w-3.5" />
                                                        Copiar Código
                                                    </>
                                                )}
                                            </Button>
                                        </div>

                                        {selectedChannel === 'wallet' && (
                                            <p className="text-xs text-muted-foreground">
                                                Escanea o autoriza el pago vía
                                                pasarela integrada (Culqi /
                                                MercadoPago Yape). Una vez
                                                aprobado, el sistema confirma el
                                                comprobante y reactiva tu
                                                servicio automáticamente vía
                                                webhook firmado.
                                            </p>
                                        )}

                                        {selectedChannel === 'card' && (
                                            <p className="text-xs text-muted-foreground">
                                                Autoriza el cargo digital por{' '}
                                                <strong className="text-foreground">
                                                    {formatMoney(
                                                        invoice.total_amount,
                                                        invoice.currency_code,
                                                    )}
                                                </strong>{' '}
                                                con el identificador de pedido{' '}
                                                <code>
                                                    {invoice.payment_token}
                                                </code>
                                                . La acreditación es
                                                instantánea.
                                            </p>
                                        )}

                                        {selectedChannel === 'transfer' && (
                                            <p className="text-xs text-muted-foreground">
                                                Si realizas abono en cuenta
                                                corriente empresarial, conserva
                                                tu constancia/voucher e indica
                                                el número{' '}
                                                <strong>
                                                    {invoice.invoice_number}
                                                </strong>{' '}
                                                para su conciliación bancaria
                                                auditada.
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}

                            <div className="flex items-center gap-2 border-t pt-4 text-xs text-muted-foreground">
                                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                                <span>
                                    Confirmación automática mediante firma
                                    criptográfica HMAC-SHA256. Ningún operador
                                    puede alterar comprobantes pagados.
                                </span>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </>
    );
}
