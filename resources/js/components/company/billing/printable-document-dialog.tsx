import { FileText, Printer, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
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
import { DocumentStatusBadge } from './status-badges';
import {
    currencySymbolFor,
    DEFAULT_BILLING_CURRENCY,
    type CurrencyInfo,
    type PrintableDocumentDetail,
} from './types';

interface PrintableDocumentDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    loading: boolean;
    detail: PrintableDocumentDetail | null;
    companyCurrency?: CurrencyInfo;
}

export function PrintableDocumentDialog({
    open,
    onOpenChange,
    loading,
    detail,
    companyCurrency = DEFAULT_BILLING_CURRENCY,
}: PrintableDocumentDialogProps) {
    const [paperFormat, setPaperFormat] = useState<'a4' | 'ticket'>('a4');
    const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        if (!detail?.qr_payload) {
            setQrDataUrl(null);
            return;
        }

        QRCode.toDataURL(detail.qr_payload, {
            errorCorrectionLevel: 'Q',
            width: 160,
            margin: 2,
        })
            .then((url) => {
                if (active) {
                    setQrDataUrl(url);
                }
            })
            .catch(() => {
                if (active) {
                    setQrDataUrl(null);
                }
            });

        return () => {
            active = false;
        };
    }, [detail?.qr_payload]);

    const symbol = currencySymbolFor(
        detail?.currency_code,
        companyCurrency.symbol,
    );

    const customerDocLabel = (() => {
        switch (detail?.customer.document_type) {
            case 'ruc':
                return 'RUC';
            case 'dni':
                return 'DNI';
            case 'ce':
                return 'C.E.';
            case 'passport':
                return 'PASAPORTE';
            default:
                return 'DOC';
        }
    })();

    const gravada =
        detail?.items
            .filter((i) => i.tax_classification === 'taxable_18')
            .reduce((acc, i) => acc + i.subtotal, 0) ?? 0;
    const exonerada =
        detail?.items
            .filter((i) => i.tax_classification === 'exempt')
            .reduce((acc, i) => acc + i.subtotal, 0) ?? 0;
    const inafecta =
        detail?.items
            .filter((i) => i.tax_classification === 'unaffected')
            .reduce((acc, i) => acc + i.subtotal, 0) ?? 0;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className={`flex max-h-[92vh] flex-col ${
                    paperFormat === 'a4' ? 'sm:max-w-3xl' : 'sm:max-w-md'
                }`}
            >
                <DialogHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                        <DialogTitle className="flex items-center gap-2">
                            <FileText className="h-5 w-5 text-primary" />
                            Representación Impresa SUNAT
                        </DialogTitle>
                        <div className="flex items-center gap-1">
                            <Button
                                type="button"
                                size="sm"
                                variant={
                                    paperFormat === 'a4' ? 'default' : 'outline'
                                }
                                className="h-7 text-xs"
                                onClick={() => setPaperFormat('a4')}
                            >
                                Formato A4
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant={
                                    paperFormat === 'ticket'
                                        ? 'default'
                                        : 'outline'
                                }
                                className="h-7 text-xs"
                                onClick={() => setPaperFormat('ticket')}
                            >
                                Ticket 80mm
                            </Button>
                        </div>
                    </div>
                    <DialogDescription>
                        Comprobante de Pago Electrónico conforme a UBL 2.1 y
                        código QR oficial ISO/IEC 18004 nivel Q.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex-1 overflow-y-auto pr-1">
                    {loading ? (
                        <div className="py-12 text-center text-sm text-muted-foreground">
                            Cargando representación impresa del comprobante...
                        </div>
                    ) : detail ? (
                        <div
                            className={`mx-auto space-y-4 rounded-lg border bg-white p-5 text-xs text-slate-900 shadow-xs ${
                                paperFormat === 'ticket' ? 'max-w-[340px]' : ''
                            }`}
                        >
                            {/* Header: Issuer + RUC Box */}
                            <div
                                className={`flex gap-4 border-b border-slate-200 pb-4 ${
                                    paperFormat === 'ticket'
                                        ? 'flex-col text-center'
                                        : 'flex-col sm:flex-row sm:items-start sm:justify-between'
                                }`}
                            >
                                <div className="space-y-1">
                                    <div className="text-base font-bold tracking-tight uppercase">
                                        {detail.issuer.trade_name ||
                                            detail.issuer.legal_name}
                                    </div>
                                    <div className="text-[11px] font-medium text-slate-600">
                                        {detail.issuer.legal_name}
                                    </div>
                                    {detail.issuer.address && (
                                        <div className="text-[11px] text-slate-600">
                                            {detail.issuer.address}
                                            {detail.issuer.ubigeo
                                                ? ` (Ubigeo ${detail.issuer.ubigeo})`
                                                : ''}
                                        </div>
                                    )}
                                    <div className="pt-1">
                                        <DocumentStatusBadge
                                            status={detail.status}
                                            label={detail.status_label}
                                        />
                                    </div>
                                </div>

                                <div className="shrink-0 rounded-md border-2 border-slate-800 px-4 py-2.5 text-center">
                                    <div className="font-mono text-xs font-semibold">
                                        R.U.C. {detail.issuer.ruc}
                                    </div>
                                    <div className="mt-0.5 text-xs font-bold uppercase">
                                        {detail.document_type_label}
                                    </div>
                                    <div className="mt-0.5 font-mono text-base font-extrabold tracking-wide text-indigo-700">
                                        {detail.full_number}
                                    </div>
                                </div>
                            </div>

                            {/* Customer & Metadata */}
                            <div
                                className={`grid gap-2 border-b border-slate-200 pb-3 ${
                                    paperFormat === 'ticket'
                                        ? 'grid-cols-1'
                                        : 'grid-cols-1 sm:grid-cols-2'
                                }`}
                            >
                                <div className="space-y-1">
                                    <div>
                                        <span className="font-semibold text-slate-600">
                                            Cliente:{' '}
                                        </span>
                                        <span className="font-medium">
                                            {detail.customer.name}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="font-semibold text-slate-600">
                                            {customerDocLabel}:{' '}
                                        </span>
                                        <span className="font-mono">
                                            {detail.customer.document_number ||
                                                '00000000'}
                                        </span>
                                    </div>
                                    {detail.customer.address && (
                                        <div>
                                            <span className="font-semibold text-slate-600">
                                                Dirección:{' '}
                                            </span>
                                            <span>
                                                {detail.customer.address}
                                            </span>
                                        </div>
                                    )}
                                </div>

                                <div className="space-y-1">
                                    <div>
                                        <span className="font-semibold text-slate-600">
                                            Fecha Emisión:{' '}
                                        </span>
                                        <span className="font-mono">
                                            {detail.issued_at || '—'}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="font-semibold text-slate-600">
                                            Moneda:{' '}
                                        </span>
                                        <span className="font-mono font-semibold">
                                            {detail.currency_code}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="font-semibold text-slate-600">
                                            Forma de Pago:{' '}
                                        </span>
                                        <span className="font-semibold uppercase">
                                            {detail.payment_terms === 'credito'
                                                ? 'Crédito'
                                                : 'Contado'}
                                        </span>
                                    </div>
                                    {detail.related_document_number && (
                                        <div>
                                            <span className="font-semibold text-slate-600">
                                                Doc. Modificado:{' '}
                                            </span>
                                            <span className="font-mono font-semibold">
                                                {detail.related_document_number}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Credit Installments (RS 193-2020) */}
                            {detail.payment_terms === 'credito' &&
                                detail.installments.length > 0 && (
                                    <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                                        <div className="mb-1.5 text-[10px] font-bold tracking-wider text-slate-700 uppercase">
                                            Cronograma de Cuotas al Crédito (RS
                                            193-2020/SUNAT)
                                        </div>
                                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                                            {detail.installments.map(
                                                (q, idx) => (
                                                    <div
                                                        key={`${q.due_date}-${idx}`}
                                                        className="rounded border bg-white px-2 py-1 font-mono text-[11px]"
                                                    >
                                                        <div className="font-bold">
                                                            Cuota{' '}
                                                            {String(
                                                                idx + 1,
                                                            ).padStart(3, '0')}
                                                        </div>
                                                        <div>
                                                            {symbol}{' '}
                                                            {Number(
                                                                q.amount,
                                                            ).toFixed(2)}{' '}
                                                            · {q.due_date}
                                                        </div>
                                                    </div>
                                                ),
                                            )}
                                        </div>
                                    </div>
                                )}

                            {/* Items Table */}
                            <table className="w-full text-left">
                                <thead>
                                    <tr className="border-b border-slate-300 text-[10px] font-bold text-slate-600 uppercase">
                                        <th className="py-1.5">Cant.</th>
                                        <th className="py-1.5">Descripción</th>
                                        <th className="py-1.5 text-right">
                                            P. Unit
                                        </th>
                                        <th className="py-1.5 text-right">
                                            Total
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200">
                                    {detail.items.map((it) => (
                                        <tr key={it.id}>
                                            <td className="py-1.5 pr-2 align-top font-mono whitespace-nowrap">
                                                {it.quantity} {it.unit_code}
                                            </td>
                                            <td className="py-1.5 pr-2">
                                                <div className="font-medium">
                                                    {it.product_name}
                                                </div>
                                                <div className="font-mono text-[10px] text-slate-500">
                                                    SKU: {it.product_sku}
                                                </div>
                                            </td>
                                            <td className="py-1.5 text-right align-top font-mono">
                                                {symbol}{' '}
                                                {it.unit_price.toFixed(2)}
                                            </td>
                                            <td className="py-1.5 text-right align-top font-mono font-bold">
                                                {symbol}{' '}
                                                {it.total_amount.toFixed(2)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            {/* Totals & Amount in Words */}
                            <div className="space-y-1 border-t border-slate-300 pt-3">
                                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                                    <div className="space-y-1 text-[11px]">
                                        <div className="font-semibold text-slate-800 uppercase">
                                            {detail.amount_in_words}
                                        </div>
                                        {detail.correction_reason_description && (
                                            <div className="text-slate-600">
                                                Sustento:{' '}
                                                {detail.correction_reason_code
                                                    ? `[${detail.correction_reason_code}] `
                                                    : ''}
                                                {
                                                    detail.correction_reason_description
                                                }
                                            </div>
                                        )}
                                    </div>

                                    <div className="min-w-[200px] space-y-1 text-xs">
                                        {gravada > 0 && (
                                            <div className="flex justify-between text-slate-600">
                                                <span>Op. Gravada:</span>
                                                <span className="font-mono">
                                                    {symbol}{' '}
                                                    {gravada.toFixed(2)}
                                                </span>
                                            </div>
                                        )}
                                        {exonerada > 0 && (
                                            <div className="flex justify-between text-slate-600">
                                                <span>Op. Exonerada:</span>
                                                <span className="font-mono">
                                                    {symbol}{' '}
                                                    {exonerada.toFixed(2)}
                                                </span>
                                            </div>
                                        )}
                                        {inafecta > 0 && (
                                            <div className="flex justify-between text-slate-600">
                                                <span>Op. Inafecta:</span>
                                                <span className="font-mono">
                                                    {symbol}{' '}
                                                    {inafecta.toFixed(2)}
                                                </span>
                                            </div>
                                        )}
                                        {gravada === 0 &&
                                            exonerada === 0 &&
                                            inafecta === 0 && (
                                                <div className="flex justify-between text-slate-600">
                                                    <span>Subtotal:</span>
                                                    <span className="font-mono">
                                                        {symbol}{' '}
                                                        {detail.subtotal.toFixed(
                                                            2,
                                                        )}
                                                    </span>
                                                </div>
                                            )}
                                        <div className="flex justify-between text-slate-600">
                                            <span>IGV (18%):</span>
                                            <span className="font-mono">
                                                {symbol}{' '}
                                                {detail.tax_amount.toFixed(2)}
                                            </span>
                                        </div>
                                        <div className="flex justify-between border-t border-slate-300 pt-1 text-sm font-bold text-slate-900">
                                            <span>IMPORTE TOTAL:</span>
                                            <span className="font-mono text-indigo-700">
                                                {symbol}{' '}
                                                {detail.total_amount.toFixed(2)}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* QR + Hash + Legal Legend */}
                            <div className="flex flex-col items-center justify-between gap-4 border-t border-dashed border-slate-300 pt-3 sm:flex-row">
                                <div className="flex items-center gap-3">
                                    {qrDataUrl ? (
                                        <img
                                            src={qrDataUrl}
                                            alt={`QR ${detail.full_number}`}
                                            className="h-24 w-24 shrink-0 rounded border border-slate-200 bg-white p-1"
                                        />
                                    ) : (
                                        <div className="flex h-24 w-24 items-center justify-center rounded border bg-slate-50 text-slate-400">
                                            <QrCode className="h-8 w-8" />
                                        </div>
                                    )}
                                    <div className="space-y-1 text-[10px] text-slate-600">
                                        <div>
                                            Representación impresa del{' '}
                                            <strong>
                                                {detail.document_type_label}
                                            </strong>
                                            .
                                        </div>
                                        {detail.hash_cpe && (
                                            <div className="font-mono break-all text-slate-500">
                                                Hash CPE: {detail.hash_cpe}
                                            </div>
                                        )}
                                        {detail.sunat_ticket && (
                                            <div className="font-mono text-slate-600">
                                                Ticket SUNAT:{' '}
                                                <Badge
                                                    variant="outline"
                                                    className="ml-1 font-mono text-[9px]"
                                                >
                                                    {detail.sunat_ticket}
                                                </Badge>
                                            </div>
                                        )}
                                        {detail.sunat_response_description && (
                                            <div className="text-slate-500">
                                                CDR ({detail.sunat_response_code}
                                                ):{' '}
                                                {
                                                    detail.sunat_response_description
                                                }
                                            </div>
                                        )}
                                    </div>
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
                        Imprimir Comprobante
                    </Button>
                    <Button type="button" onClick={() => onOpenChange(false)}>
                        Cerrar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
