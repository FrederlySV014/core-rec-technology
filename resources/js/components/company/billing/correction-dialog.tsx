import { router } from '@inertiajs/react';
import { type FormEventHandler, useEffect, useState } from 'react';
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
import { creditNote, debitNote } from '@/routes/company/billing/documents';
import {
    currencySymbolFor,
    DEFAULT_BILLING_CURRENCY,
    type BillingCatalogs,
    type CurrencyInfo,
    type ElectronicDocSummary,
} from './types';

export interface CorrectionModalTarget {
    type: 'credit_note' | 'debit_note';
    doc: ElectronicDocSummary;
}

interface CorrectionDialogProps {
    companySlug: string;
    companyCurrency?: CurrencyInfo;
    target: CorrectionModalTarget | null;
    catalogs: BillingCatalogs;
    onClose: () => void;
}

export function CorrectionDialog({
    companySlug,
    companyCurrency = DEFAULT_BILLING_CURRENCY,
    target,
    catalogs,
    onClose,
}: CorrectionDialogProps) {
    const [reasonCode, setReasonCode] = useState('01');
    const [reasonDescription, setReasonDescription] = useState('');
    const [amount, setAmount] = useState('');
    const [restock, setRestock] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        if (!target) {
            return;
        }
        const reasons =
            target.type === 'credit_note'
                ? catalogs.credit_note_reasons
                : catalogs.debit_note_reasons;
        const defaultOpt =
            target.type === 'credit_note'
                ? reasons[0]
                : (reasons[1] ?? reasons[0]);

        setReasonCode(defaultOpt?.code ?? '01');
        setReasonDescription(
            defaultOpt?.label ??
                (target.type === 'credit_note'
                    ? 'Anulación de la operación'
                    : 'Aumento en el valor'),
        );
        setAmount(
            target.type === 'credit_note'
                ? String(target.doc.remaining_creditable_amount)
                : '10.00',
        );
        setRestock(target.type === 'credit_note');
        setErrors({});
    }, [target, catalogs]);

    if (!target) {
        return null;
    }

    const reasons =
        target.type === 'credit_note'
            ? catalogs.credit_note_reasons
            : catalogs.debit_note_reasons;
    const sym = currencySymbolFor(
        target.doc.currency_code,
        companyCurrency.symbol,
    );

    const handleReasonChange = (code: string) => {
        setReasonCode(code);
        const match = reasons.find((r) => r.code === code);
        if (match) {
            setReasonDescription(match.label);
        }
    };

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        setSubmitting(true);
        setErrors({});

        const endpoint =
            target.type === 'credit_note'
                ? creditNote.url([companySlug, target.doc.id])
                : debitNote.url([companySlug, target.doc.id]);

        router.post(
            endpoint,
            {
                reason_code: reasonCode,
                reason_description: reasonDescription,
                amount: Number(amount),
                ...(target.type === 'credit_note' ? { restock } : {}),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        target.type === 'credit_note'
                            ? 'Nota de Crédito emitida exitosamente.'
                            : 'Nota de Débito emitida exitosamente.',
                    );
                    onClose();
                },
                onError: (errs) => {
                    setErrors(errs as Record<string, string>);
                    toast.error(
                        Object.values(errs)[0] ||
                            'No se pudo emitir la nota electrónica.',
                    );
                },
                onFinish: () => setSubmitting(false),
            },
        );
    };

    return (
        <Dialog open={true} onOpenChange={(o) => !o && !submitting && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>
                        {target.type === 'credit_note'
                            ? 'Emitir Nota de Crédito Electrónica (07)'
                            : 'Emitir Nota de Débito Electrónica (08)'}
                    </DialogTitle>
                    <DialogDescription>
                        Comprobante de referencia:{' '}
                        <strong className="font-mono">
                            {target.doc.full_number}
                        </strong>
                        {target.type === 'credit_note' && (
                            <span className="mt-1 block text-xs">
                                Saldo acreditable disponible:{' '}
                                <strong className="font-mono">
                                    {sym}{' '}
                                    {target.doc.remaining_creditable_amount.toFixed(
                                        2,
                                    )}
                                </strong>
                            </span>
                        )}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={submit} className="space-y-3">
                    <div className="space-y-1">
                        <Label className="text-xs font-semibold">
                            Código Motivo SUNAT (
                            {target.type === 'credit_note'
                                ? 'Catálogo 09'
                                : 'Catálogo 10'}
                            )
                        </Label>
                        <select
                            value={reasonCode}
                            onChange={(e) => handleReasonChange(e.target.value)}
                            className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                        >
                            {reasons.map((r) => (
                                <option key={r.code} value={r.code}>
                                    {r.code} — {r.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="space-y-1">
                        <Label className="text-xs font-semibold">
                            Sustento / Descripción *
                        </Label>
                        <Input
                            value={reasonDescription}
                            onChange={(e) =>
                                setReasonDescription(e.target.value)
                            }
                            maxLength={255}
                            required
                        />
                    </div>

                    <div className="space-y-1">
                        <Label className="text-xs font-semibold">
                            Importe Total ({sym}) *
                        </Label>
                        <Input
                            type="number"
                            step="0.01"
                            min="0.01"
                            max={
                                target.type === 'credit_note'
                                    ? target.doc.remaining_creditable_amount
                                    : undefined
                            }
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            className="font-mono"
                            required
                        />
                    </div>

                    {target.type === 'credit_note' && (
                        <label className="flex items-center gap-2 rounded-md border bg-muted/40 p-2.5 text-xs">
                            <input
                                type="checkbox"
                                checked={restock}
                                onChange={(e) => setRestock(e.target.checked)}
                            />
                            <span>
                                Reingresar ítems físicos al Kardex del almacén
                                (omite servicios intangibles)
                            </span>
                        </label>
                    )}

                    <InputError
                        message={
                            errors.amount ||
                            errors.reason_code ||
                            errors.status ||
                            errors.document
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
                            {submitting ? 'Emitiendo...' : 'Emitir Nota'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
