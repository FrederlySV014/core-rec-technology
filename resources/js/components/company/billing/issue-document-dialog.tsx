import { router } from '@inertiajs/react';
import { AlertTriangle, FileCheck2, Plus, Trash2 } from 'lucide-react';
import { type FormEventHandler, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formalize as formalizeNoteRoute } from '@/routes/company/billing/notes';
import { issue as issueOrderRoute } from '@/routes/company/billing/orders';
import {
    currencySymbolFor,
    DEFAULT_BILLING_CURRENCY,
    type BillingInstallment,
    type BillingSalesNoteSummary,
    type BillingSeriesItem,
    type CurrencyInfo,
    type PendingSalesOrderSummary,
} from './types';

export type IssueSourceTarget =
    | { kind: 'order'; record: PendingSalesOrderSummary }
    | { kind: 'note'; record: BillingSalesNoteSummary };

interface IssueDocumentDialogProps {
    companySlug: string;
    companyCurrency?: CurrencyInfo;
    target: IssueSourceTarget | null;
    series: BillingSeriesItem[];
    onClose: () => void;
}

export function IssueDocumentDialog({
    companySlug,
    companyCurrency = DEFAULT_BILLING_CURRENCY,
    target,
    series,
    onClose,
}: IssueDocumentDialogProps) {
    const [docType, setDocType] = useState<'01' | '03'>('03');
    const [selectedSeries, setSelectedSeries] = useState<string>('');
    const [paymentTerms, setPaymentTerms] = useState<'contado' | 'credito'>(
        'contado',
    );
    const [installments, setInstallments] = useState<BillingInstallment[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        if (!target) {
            return;
        }
        const hasRuc =
            target.record.customer_doc_type === 'ruc' &&
            /^\d{11}$/.test(target.record.customer_doc_number || '');
        const initialType: '01' | '03' = hasRuc ? '01' : '03';
        setDocType(initialType);
        setPaymentTerms('contado');
        setInstallments([]);
        setErrors({});

        const matchingSeries = series.filter(
            (s) => s.document_type === initialType && s.is_active,
        );
        const def =
            matchingSeries.find((s) => s.is_default) || matchingSeries[0];
        setSelectedSeries(def ? def.series : '');
    }, [target, series]);

    const availableSeries = useMemo(
        () =>
            series.filter((s) => s.document_type === docType && s.is_active),
        [series, docType],
    );

    const handleDocTypeChange = (next: '01' | '03') => {
        setDocType(next);
        if (next === '03') {
            setPaymentTerms('contado');
        }
        const matching = series.filter(
            (s) => s.document_type === next && s.is_active,
        );
        const def = matching.find((s) => s.is_default) || matching[0];
        setSelectedSeries(def ? def.series : '');
    };

    const handlePaymentTermsChange = (next: 'contado' | 'credito') => {
        setPaymentTerms(next);
        if (next === 'credito' && installments.length === 0 && target) {
            const nextMonth = new Date(Date.now() + 30 * 86400000)
                .toISOString()
                .slice(0, 10);
            setInstallments([
                {
                    amount: Number(target.record.total_amount.toFixed(2)),
                    due_date: nextMonth,
                },
            ]);
        }
    };

    if (!target) {
        return null;
    }

    const totalAmount = target.record.total_amount;
    const sym = currencySymbolFor(
        target.record.currency_code,
        companyCurrency.symbol,
    );
    const sourceNumber =
        target.kind === 'order'
            ? target.record.order_number
            : target.record.note_number;

    const missingRucForInvoice =
        docType === '01' &&
        (target.record.customer_doc_type !== 'ruc' ||
            !/^\d{11}$/.test(target.record.customer_doc_number || ''));
    const missingDocForHighBoleta =
        docType === '03' &&
        totalAmount > 700 &&
        (!target.record.customer_doc_number ||
            target.record.customer_doc_type === 'other');

    const installmentsSum = installments.reduce(
        (acc, q) => acc + (Number(q.amount) || 0),
        0,
    );

    const submit: FormEventHandler = (e) => {
        e.preventDefault();

        const endpoint =
            target.kind === 'order'
                ? issueOrderRoute.url([companySlug, target.record.id])
                : formalizeNoteRoute.url([companySlug, target.record.id]);

        setSubmitting(true);
        setErrors({});

        router.post(
            endpoint,
            {
                document_type: docType,
                series: selectedSeries || null,
                payment_terms: docType === '01' ? paymentTerms : 'contado',
                ...(docType === '01' && paymentTerms === 'credito'
                    ? { installments }
                    : {}),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        docType === '01'
                            ? 'Factura Electrónica emitida ante SUNAT.'
                            : 'Boleta de Venta Electrónica emitida ante SUNAT.',
                    );
                    onClose();
                },
                onError: (errs) => {
                    setErrors(errs as Record<string, string>);
                    toast.error(
                        Object.values(errs)[0] ||
                            'No se pudo emitir el comprobante electrónico.',
                    );
                },
                onFinish: () => setSubmitting(false),
            },
        );
    };

    return (
        <Dialog open={true} onOpenChange={(o) => !o && !submitting && onClose()}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <FileCheck2 className="h-5 w-5 text-primary" />
                        {target.kind === 'order'
                            ? `Emitir Comprobante — ${sourceNumber}`
                            : `Formalizar Nota — ${sourceNumber}`}
                    </DialogTitle>
                    <DialogDescription>
                        Cliente: <strong>{target.record.customer_name}</strong>{' '}
                        · Total:{' '}
                        <strong className="font-mono">
                            {sym} {totalAmount.toFixed(2)}
                        </strong>
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={submit} className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <Label className="text-xs font-semibold">
                                Tipo de Comprobante
                            </Label>
                            <select
                                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                                value={docType}
                                onChange={(e) =>
                                    handleDocTypeChange(
                                        e.target.value as '01' | '03',
                                    )
                                }
                            >
                                <option value="03">
                                    03 — Boleta de Venta Electrónica
                                </option>
                                <option value="01">
                                    01 — Factura Electrónica
                                </option>
                            </select>
                        </div>

                        <div className="space-y-1">
                            <Label className="text-xs font-semibold">
                                Serie SUNAT
                            </Label>
                            <select
                                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 font-mono text-sm"
                                value={selectedSeries}
                                onChange={(e) =>
                                    setSelectedSeries(e.target.value)
                                }
                            >
                                {availableSeries.length > 0 ? (
                                    availableSeries.map((s) => (
                                        <option key={s.id} value={s.series}>
                                            {s.series} (sig. #
                                            {s.current_correlative + 1})
                                        </option>
                                    ))
                                ) : (
                                    <option value="">
                                        Automática ({docType === '01' ? 'F001' : 'B001'})
                                    </option>
                                )}
                            </select>
                        </div>
                    </div>

                    {missingRucForInvoice && (
                        <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>
                                Para emitir <strong>Factura (01)</strong>, el
                                cliente debe tener RUC de 11 dígitos.
                            </span>
                        </div>
                    )}

                    {missingDocForHighBoleta && (
                        <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>
                                Por normativa SUNAT, toda{' '}
                                <strong>Boleta mayor a S/ 700.00</strong> exige
                                cliente identificado con DNI/RUC/C.E.
                            </span>
                        </div>
                    )}

                    {/* RS 193-2020 Forma de pago for Factura */}
                    {docType === '01' && (
                        <div className="space-y-3 rounded-md border bg-muted/30 p-3">
                            <div className="space-y-1">
                                <Label className="text-xs font-semibold">
                                    Forma de Pago SUNAT (RS 193-2020)
                                </Label>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            handlePaymentTermsChange('contado')
                                        }
                                        className={`rounded-md border py-1.5 text-xs font-semibold ${
                                            paymentTerms === 'contado'
                                                ? 'border-primary bg-primary text-primary-foreground'
                                                : 'bg-background hover:bg-muted'
                                        }`}
                                    >
                                        Al Contado
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            handlePaymentTermsChange('credito')
                                        }
                                        className={`rounded-md border py-1.5 text-xs font-semibold ${
                                            paymentTerms === 'credito'
                                                ? 'border-primary bg-primary text-primary-foreground'
                                                : 'bg-background hover:bg-muted'
                                        }`}
                                    >
                                        Al Crédito (Cuotas)
                                    </button>
                                </div>
                            </div>

                            {paymentTerms === 'credito' && (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-semibold text-muted-foreground">
                                            Cuotas ({installments.length}) ·
                                            Total cuotas:{' '}
                                            <span className="font-mono text-foreground">
                                                {sym}{' '}
                                                {installmentsSum.toFixed(2)}
                                            </span>
                                        </span>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="h-7 gap-1 text-xs"
                                            onClick={() =>
                                                setInstallments((prev) => [
                                                    ...prev,
                                                    {
                                                        amount: 0,
                                                        due_date: new Date(
                                                            Date.now() +
                                                                (prev.length +
                                                                    1) *
                                                                    30 *
                                                                    86400000,
                                                        )
                                                            .toISOString()
                                                            .slice(0, 10),
                                                    },
                                                ])
                                            }
                                        >
                                            <Plus className="h-3 w-3" />
                                            Cuota
                                        </Button>
                                    </div>

                                    <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                                        {installments.map((q, idx) => (
                                            <div
                                                key={idx}
                                                className="flex items-center gap-2"
                                            >
                                                <span className="w-16 font-mono text-[11px] text-muted-foreground">
                                                    Cuota{' '}
                                                    {String(idx + 1).padStart(
                                                        2,
                                                        '0',
                                                    )}
                                                </span>
                                                <Input
                                                    type="number"
                                                    step="0.01"
                                                    min="0.01"
                                                    value={q.amount}
                                                    onChange={(e) =>
                                                        setInstallments(
                                                            (prev) =>
                                                                prev.map(
                                                                    (row, i) =>
                                                                        i ===
                                                                        idx
                                                                            ? {
                                                                                  ...row,
                                                                                  amount: Number(
                                                                                      e
                                                                                          .target
                                                                                          .value,
                                                                                  ),
                                                                              }
                                                                            : row,
                                                                ),
                                                        )
                                                    }
                                                    className="h-8 flex-1 text-right font-mono text-xs"
                                                />
                                                <Input
                                                    type="date"
                                                    value={q.due_date}
                                                    onChange={(e) =>
                                                        setInstallments(
                                                            (prev) =>
                                                                prev.map(
                                                                    (row, i) =>
                                                                        i ===
                                                                        idx
                                                                            ? {
                                                                                  ...row,
                                                                                  due_date:
                                                                                      e
                                                                                          .target
                                                                                          .value,
                                                                              }
                                                                            : row,
                                                                ),
                                                        )
                                                    }
                                                    className="h-8 w-36 text-xs"
                                                />
                                                {installments.length > 1 && (
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8 text-destructive"
                                                        onClick={() =>
                                                            setInstallments(
                                                                (prev) =>
                                                                    prev.filter(
                                                                        (
                                                                            _,
                                                                            i,
                                                                        ) =>
                                                                            i !==
                                                                            idx,
                                                                    ),
                                                            )
                                                        }
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </Button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    <InputError
                        message={
                            errors.customer_id ||
                            errors.series ||
                            errors.installments ||
                            errors.document_type
                        }
                    />

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={submitting}
                            onClick={onClose}
                        >
                            Cancelar
                        </Button>
                        <Button type="submit" disabled={submitting}>
                            {submitting
                                ? 'Emitiendo XML...'
                                : docType === '01'
                                  ? 'Emitir Factura Electrónica'
                                  : 'Emitir Boleta Electrónica'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
