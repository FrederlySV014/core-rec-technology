import {
    CheckCircle2,
    Download,
    FileCheck2,
    FileSpreadsheet,
    Landmark,
    ReceiptText,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    formatReportMoney,
    type ReportCurrencySpec,
    type SunatLedgerReportData,
} from './types';

interface SunatLedgerTabProps {
    report: SunatLedgerReportData;
    currency: ReportCurrencySpec;
    exportUrl: string;
}

const STATUS_STYLE: Record<string, string> = {
    accepted: 'border-emerald-200 bg-emerald-500/10 text-emerald-700',
    observed: 'border-amber-200 bg-amber-500/10 text-amber-700',
    pending: 'border-slate-200 bg-slate-500/10 text-slate-700',
    sent: 'border-blue-200 bg-blue-500/10 text-blue-700',
    voided: 'border-rose-200 bg-rose-500/10 text-rose-700',
    rejected: 'border-rose-200 bg-rose-500/10 text-rose-700',
};

export function SunatLedgerTab({
    report,
    currency,
    exportUrl,
}: SunatLedgerTabProps) {
    const { summary, by_document_type, documents } = report;

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-base font-semibold">
                        Registro Tributario de Ventas Electrónicas (SUNAT / RVIE)
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        Neteo fiscal oficial: suma Facturas (01), Boletas (03) y
                        Notas de Débito (08), resta Notas de Crédito (07) y excluye
                        comprobantes de baja o rechazados.
                    </p>
                </div>
                <Button variant="outline" size="sm" asChild className="print:hidden">
                    <a href={exportUrl}>
                        <Download className="mr-1.5 h-3.5 w-3.5" />
                        Exportar CSV Registro SUNAT
                    </a>
                </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Base Imponible Neta
                        </CardTitle>
                        <FileSpreadsheet className="h-4 w-4 text-primary" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {formatReportMoney(
                                summary.net_taxable_base,
                                currency,
                            )}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Valor de venta neto afecto / exonerado
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            IGV Débito Fiscal Neto
                        </CardTitle>
                        <Landmark className="h-4 w-4 text-purple-600" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {formatReportMoney(
                                summary.net_igv_payable,
                                currency,
                            )}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Impuesto neto descontando Notas de Crédito
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Total Facturado Neto
                        </CardTitle>
                        <ReceiptText className="h-4 w-4 text-emerald-600" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {formatReportMoney(
                                summary.net_total_billed,
                                currency,
                            )}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            01 + 03 + 08 − 07 (comprobantes válidos)
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-xs font-medium text-muted-foreground">
                            Estado ante SUNAT
                        </CardTitle>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {summary.accepted_count} / {summary.documents_count}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {summary.pending_count} pend. · {summary.voided_count}{' '}
                            baja · {summary.rejected_count} rech.
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* By Document Type */}
            <Card className="shadow-xs">
                <CardHeader className="border-b pb-3">
                    <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                        <FileCheck2 className="h-4 w-4 text-purple-600" />
                        Resumen por Tipo de Comprobante (Válidos)
                    </CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                    {by_document_type.length === 0 ? (
                        <p className="text-center text-xs text-muted-foreground">
                            No se emitieron comprobantes válidos en el período.
                        </p>
                    ) : (
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            {by_document_type.map((typeItem) => {
                                const isCreditNote =
                                    typeItem.document_type === '07';

                                return (
                                    <div
                                        key={typeItem.document_type}
                                        className="rounded-lg border p-3 text-xs"
                                    >
                                        <div className="flex items-center justify-between">
                                            <Badge variant="outline">
                                                Cód. {typeItem.document_type}
                                            </Badge>
                                            <span className="font-semibold">
                                                {typeItem.documents_count} doc.
                                            </span>
                                        </div>
                                        <p className="mt-2 font-semibold">
                                            {typeItem.label}
                                        </p>
                                        <div className="mt-2 space-y-0.5 text-[11px] text-muted-foreground">
                                            <div className="flex justify-between">
                                                <span>Base:</span>
                                                <span className="font-mono">
                                                    {isCreditNote ? '-' : ''}
                                                    {formatReportMoney(
                                                        typeItem.subtotal,
                                                        currency,
                                                    )}
                                                </span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span>IGV:</span>
                                                <span className="font-mono">
                                                    {isCreditNote ? '-' : ''}
                                                    {formatReportMoney(
                                                        typeItem.tax_amount,
                                                        currency,
                                                    )}
                                                </span>
                                            </div>
                                            <div className="flex justify-between font-semibold text-foreground">
                                                <span>Total:</span>
                                                <span className="font-mono">
                                                    {isCreditNote ? '-' : ''}
                                                    {formatReportMoney(
                                                        typeItem.total_amount,
                                                        currency,
                                                    )}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* RVIE Ledger Table */}
            <Card className="shadow-xs">
                <CardHeader className="border-b pb-3">
                    <CardTitle className="text-sm font-semibold">
                        Detalle de Comprobantes del Período (Últimos 50)
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    {documents.length === 0 ? (
                        <div className="p-6 text-center text-xs text-muted-foreground">
                            No hay comprobantes electrónicos registrados en el
                            período.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b bg-muted/40 text-muted-foreground">
                                    <tr>
                                        <th className="px-4 py-2.5 font-medium">
                                            Emisión
                                        </th>
                                        <th className="px-4 py-2.5 font-medium">
                                            Comprobante
                                        </th>
                                        <th className="px-4 py-2.5 font-medium">
                                            Cliente
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Base
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            IGV
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Total
                                        </th>
                                        <th className="px-4 py-2.5 font-medium">
                                            Estado SUNAT
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {documents.map((doc) => {
                                        const isCreditNote =
                                            doc.document_type === '07';
                                        const statusClass =
                                            STATUS_STYLE[doc.status] ??
                                            'border-slate-200 text-slate-700';

                                        return (
                                            <tr
                                                key={doc.id}
                                                className="hover:bg-muted/20"
                                            >
                                                <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">
                                                    {doc.issued_at ?? '—'}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="font-mono font-semibold">
                                                        {doc.full_number}
                                                    </div>
                                                    <div className="text-[11px] text-muted-foreground">
                                                        {doc.document_type_label}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="font-medium">
                                                        {doc.customer_name}
                                                    </div>
                                                    <div className="font-mono text-[11px] text-muted-foreground">
                                                        {doc.customer_document_type}
                                                        {doc.customer_document_number
                                                            ? `: ${doc.customer_document_number}`
                                                            : ''}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-mono">
                                                    {isCreditNote ? '-' : ''}
                                                    {formatReportMoney(
                                                        doc.subtotal,
                                                        currency,
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-mono">
                                                    {isCreditNote ? '-' : ''}
                                                    {formatReportMoney(
                                                        doc.tax_amount,
                                                        currency,
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-mono font-semibold">
                                                    {isCreditNote ? '-' : ''}
                                                    {formatReportMoney(
                                                        doc.total_amount,
                                                        currency,
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <Badge
                                                        variant="outline"
                                                        className={statusClass}
                                                    >
                                                        {doc.status_label}
                                                    </Badge>
                                                    {doc.sunat_response_code && (
                                                        <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">
                                                            ({doc.sunat_response_code})
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
