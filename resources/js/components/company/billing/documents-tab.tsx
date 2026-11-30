import { router } from '@inertiajs/react';
import { Download, Printer, Search } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { index as billingIndexRoute } from '@/routes/company/billing';
import {
    cdr as downloadCdrRoute,
    queryStatus as queryStatusRoute,
    retry as retryDocumentRoute,
    summaryXml as downloadSummaryXmlRoute,
    xml as downloadXmlRoute,
} from '@/routes/company/billing/documents';
import type { CorrectionModalTarget } from './correction-dialog';
import {
    DeadlineAlertBadge,
    DocumentStatusBadge,
    DocumentTypeBadge,
} from './status-badges';
import {
    currencySymbolFor,
    DEFAULT_BILLING_CURRENCY,
    type BillingFilters,
    type BillingPermissions,
    type CurrencyInfo,
    type ElectronicDocSummary,
} from './types';

interface DocumentsTabProps {
    companySlug: string;
    companyCurrency?: CurrencyInfo;
    documents: ElectronicDocSummary[];
    filters: BillingFilters;
    permissions: BillingPermissions;
    isReadOnly: boolean;
    onOpenPrintable: (docId: number) => void;
    onOpenCorrection: (target: CorrectionModalTarget) => void;
    onOpenVoid: (doc: ElectronicDocSummary) => void;
}

export function DocumentsTab({
    companySlug,
    companyCurrency = DEFAULT_BILLING_CURRENCY,
    documents,
    filters,
    permissions,
    isReadOnly,
    onOpenPrintable,
    onOpenCorrection,
    onOpenVoid,
}: DocumentsTabProps) {
    const [search, setSearch] = useState(filters.search || '');
    const [docType, setDocType] = useState(filters.document_type || 'all');
    const [status, setStatus] = useState(filters.status || 'all');
    const [date, setDate] = useState(filters.date || '');

    const applyFilters = () => {
        const query: Record<string, string> = {};
        if (search.trim()) {
            query.search = search.trim();
        }
        if (docType !== 'all') {
            query.document_type = docType;
        }
        if (status !== 'all') {
            query.status = status;
        }
        if (date) {
            query.date = date;
        }

        router.get(billingIndexRoute.url(companySlug), query, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const clearFilters = () => {
        setSearch('');
        setDocType('all');
        setStatus('all');
        setDate('');
        router.get(
            billingIndexRoute.url(companySlug),
            {},
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
            },
        );
    };

    const handleQueryStatus = (doc: ElectronicDocSummary) => {
        router.post(
            queryStatusRoute.url([companySlug, doc.id]),
            {},
            {
                preserveScroll: true,
                onSuccess: () =>
                    toast.success(`Estado actualizado para ${doc.full_number}.`),
                onError: (errs) =>
                    toast.error(
                        Object.values(errs)[0] ||
                            'No se pudo consultar el estado en SUNAT.',
                    ),
            },
        );
    };

    const handleRetry = (doc: ElectronicDocSummary) => {
        router.post(
            retryDocumentRoute.url([companySlug, doc.id]),
            {},
            {
                preserveScroll: true,
                onSuccess: () =>
                    toast.success(
                        `Reintento enviado para ${doc.full_number}.`,
                    ),
                onError: (errs) =>
                    toast.error(
                        Object.values(errs)[0] ||
                            'No se pudo reintentar la emisión.',
                    ),
            },
        );
    };

    const hasActiveFilters =
        filters.search ||
        (filters.document_type && filters.document_type !== 'all') ||
        (filters.status && filters.status !== 'all') ||
        filters.date;

    return (
        <div className="space-y-4">
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3">
                <div className="relative min-w-[220px] flex-1">
                    <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Serie/correlativo, cliente o RUC/DNI..."
                        className="h-9 pl-9 text-xs"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
                    />
                </div>
                <select
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                >
                    <option value="all">Todos los Tipos</option>
                    <option value="01">01 — Factura</option>
                    <option value="03">03 — Boleta</option>
                    <option value="07">07 — Nota de Crédito</option>
                    <option value="08">08 — Nota de Débito</option>
                </select>
                <select
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                >
                    <option value="all">Todos los Estados</option>
                    <option value="accepted">Aceptado SUNAT</option>
                    <option value="observed">Observado</option>
                    <option value="pending">Pendiente</option>
                    <option value="rejected">Rechazado</option>
                    <option value="voided">Comunicado de Baja</option>
                </select>
                <Input
                    type="date"
                    className="h-9 w-auto text-xs"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                />
                <Button size="sm" onClick={applyFilters}>
                    Filtrar
                </Button>
                {hasActiveFilters && (
                    <Button size="sm" variant="ghost" onClick={clearFilters}>
                        Limpiar
                    </Button>
                )}
            </div>

            {/* Documents Table */}
            <div className="rounded-md border bg-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                            <tr>
                                <th className="px-4 py-3">Comprobante</th>
                                <th className="px-4 py-3">Cliente</th>
                                <th className="px-4 py-3">Pago / Origen</th>
                                <th className="px-4 py-3 text-right">Total</th>
                                <th className="px-4 py-3 text-center">
                                    Estado SUNAT
                                </th>
                                <th className="px-4 py-3 text-center">
                                    Acciones y Archivos
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {documents.length > 0 ? (
                                documents.map((doc) => {
                                    const sym = currencySymbolFor(
                                        doc.currency_code,
                                        companyCurrency.symbol,
                                    );
                                    return (
                                        <tr
                                            key={doc.id}
                                            className="hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3">
                                                <div className="font-mono font-bold text-primary">
                                                    {doc.full_number}
                                                </div>
                                                <div className="mt-1">
                                                    <DocumentTypeBadge
                                                        type={doc.document_type}
                                                        label={
                                                            doc.document_type_label
                                                        }
                                                    />
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-xs">
                                                <div className="font-semibold">
                                                    {doc.customer_name}
                                                </div>
                                                <div className="font-mono text-muted-foreground">
                                                    {doc.customer_document_type.toUpperCase()}
                                                    :{' '}
                                                    {doc.customer_document_number ||
                                                        '—'}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-xs">
                                                <div className="font-mono text-muted-foreground">
                                                    Ref: {doc.source_label}
                                                </div>
                                                {doc.document_type === '01' && (
                                                    <div className="mt-0.5 text-[11px] font-medium capitalize">
                                                        {doc.payment_terms ===
                                                        'credito'
                                                            ? `Crédito (${doc.installments.length} cuota${doc.installments.length === 1 ? '' : 's'})`
                                                            : 'Contado'}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono font-semibold">
                                                <div>
                                                    {sym}{' '}
                                                    {doc.total_amount.toFixed(2)}
                                                </div>
                                                {doc.credited_amount > 0 && (
                                                    <div className="text-[10px] font-normal text-rose-600 dark:text-rose-400">
                                                        NC: -{sym}{' '}
                                                        {doc.credited_amount.toFixed(
                                                            2,
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <div className="flex flex-col items-center gap-1">
                                                    <DocumentStatusBadge
                                                        status={doc.status}
                                                        label={doc.status_label}
                                                    />
                                                    {doc.is_near_deadline && (
                                                        <DeadlineAlertBadge
                                                            daysSinceIssue={
                                                                doc.days_since_issue
                                                            }
                                                            deadlineDays={
                                                                doc.deadline_days
                                                            }
                                                        />
                                                    )}
                                                    {doc.sunat_ticket && (
                                                        <span className="font-mono text-[10px] text-muted-foreground">
                                                            {doc.sunat_ticket}
                                                        </span>
                                                    )}
                                                    {doc.sunat_response_description && (
                                                        <div className="max-w-xs truncate text-[10px] text-muted-foreground">
                                                            {
                                                                doc.sunat_response_description
                                                            }
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <div className="flex flex-wrap items-center justify-center gap-1">
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-7 gap-1 text-xs"
                                                        onClick={() =>
                                                            onOpenPrintable(
                                                                doc.id,
                                                            )
                                                        }
                                                    >
                                                        <Printer className="h-3 w-3" />
                                                        PDF/QR
                                                    </Button>
                                                    {doc.has_xml && (
                                                        <a
                                                            href={downloadXmlRoute.url(
                                                                [
                                                                    companySlug,
                                                                    doc.id,
                                                                ],
                                                            )}
                                                            className="inline-flex h-7 items-center gap-1 rounded border px-2 text-xs hover:bg-muted"
                                                        >
                                                            <Download className="h-3 w-3" />
                                                            XML
                                                        </a>
                                                    )}
                                                    {doc.has_cdr && (
                                                        <a
                                                            href={downloadCdrRoute.url(
                                                                [
                                                                    companySlug,
                                                                    doc.id,
                                                                ],
                                                            )}
                                                            className="inline-flex h-7 items-center gap-1 rounded border px-2 text-xs hover:bg-muted"
                                                        >
                                                            <Download className="h-3 w-3" />
                                                            CDR
                                                        </a>
                                                    )}
                                                    {doc.has_summary_xml && (
                                                        <a
                                                            href={downloadSummaryXmlRoute.url(
                                                                [
                                                                    companySlug,
                                                                    doc.id,
                                                                ],
                                                            )}
                                                            className="inline-flex h-7 items-center gap-1 rounded border px-2 text-xs hover:bg-muted"
                                                        >
                                                            <Download className="h-3 w-3" />
                                                            RA/RC
                                                        </a>
                                                    )}
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="h-7 text-xs"
                                                        onClick={() =>
                                                            handleQueryStatus(
                                                                doc,
                                                            )
                                                        }
                                                    >
                                                        Estado
                                                    </Button>
                                                    {(doc.status === 'pending' ||
                                                        doc.status ===
                                                            'rejected') &&
                                                        permissions.can_issue &&
                                                        !isReadOnly && (
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                className="h-7 text-xs"
                                                                onClick={() =>
                                                                    handleRetry(
                                                                        doc,
                                                                    )
                                                                }
                                                            >
                                                                Reintentar
                                                            </Button>
                                                        )}
                                                    {(doc.document_type ===
                                                        '01' ||
                                                        doc.document_type ===
                                                            '03') &&
                                                        (doc.status ===
                                                            'accepted' ||
                                                            doc.status ===
                                                                'observed') &&
                                                        !isReadOnly && (
                                                            <>
                                                                {permissions.can_cancel &&
                                                                    doc.remaining_creditable_amount >
                                                                        0 && (
                                                                        <Button
                                                                            variant="outline"
                                                                            size="sm"
                                                                            className="h-7 text-xs"
                                                                            onClick={() =>
                                                                                onOpenCorrection(
                                                                                    {
                                                                                        type: 'credit_note',
                                                                                        doc,
                                                                                    },
                                                                                )
                                                                            }
                                                                        >
                                                                            NC
                                                                        </Button>
                                                                    )}
                                                                {permissions.can_issue && (
                                                                    <Button
                                                                        variant="outline"
                                                                        size="sm"
                                                                        className="h-7 text-xs"
                                                                        onClick={() =>
                                                                            onOpenCorrection(
                                                                                {
                                                                                    type: 'debit_note',
                                                                                    doc,
                                                                                },
                                                                            )
                                                                        }
                                                                    >
                                                                        ND
                                                                    </Button>
                                                                )}
                                                                {permissions.can_cancel &&
                                                                    doc.can_void && (
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            className="h-7 text-xs text-destructive"
                                                                            onClick={() =>
                                                                                onOpenVoid(
                                                                                    doc,
                                                                                )
                                                                            }
                                                                        >
                                                                            Baja
                                                                        </Button>
                                                                    )}
                                                            </>
                                                        )}
                                                </div>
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
                                        No se han emitido comprobantes
                                        electrónicos para los filtros actuales.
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
