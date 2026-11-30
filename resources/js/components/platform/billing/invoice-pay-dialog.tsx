import { useForm } from '@inertiajs/react';
import { FileCheck2, ShieldAlert, Upload } from 'lucide-react';
import { type FormEventHandler, useState } from 'react';
import PlatformBillingController from '@/actions/App/Http/Controllers/Platform/PlatformBillingController';
import InputError from '@/components/input-error';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import {
    sanitizeBillingNotesInput,
    sanitizeReferenceInput,
    validatePaymentForm,
} from './billing-validation';
import {
    formatMoney,
    type InvoiceItem,
    SELECT_CLASS,
    TEXTAREA_CLASS,
    todayInputValue,
} from './types';

interface InvoicePayDialogProps {
    invoice: InvoiceItem;
    onClose: () => void;
}

export function InvoicePayDialog({ invoice, onClose }: InvoicePayDialogProps) {
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );
    const todayStr = todayInputValue();

    const form = useForm<{
        payment_method: string;
        payment_reference: string;
        paid_at: string;
        evidence: File | null;
        notes: string;
    }>({
        payment_method: 'transfer',
        payment_reference: '',
        paid_at: todayStr,
        evidence: null,
        notes: invoice.notes || '',
    });

    const getError = (field: string): string | undefined => {
        return (
            clientErrors[field] ??
            (form.errors as Record<string, string | undefined>)[field]
        );
    };

    const clearError = (field: string) => {
        form.clearErrors(field as never);
        setClientErrors((prev) => {
            if (!prev[field]) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });
    };

    const hasValidationErrors =
        Object.keys(clientErrors).length > 0 ||
        Object.keys(form.errors).length > 0;

    const handleSubmit: FormEventHandler = (e) => {
        e.preventDefault();

        const nextErrors = validatePaymentForm({
            payment_method: form.data.payment_method,
            payment_reference: form.data.payment_reference,
            paid_at: form.data.paid_at,
            issuedAt: invoice.issued_at,
            today: todayStr,
            evidence: form.data.evidence,
            notes: form.data.notes,
        });

        if (Object.keys(nextErrors).length > 0) {
            setClientErrors(nextErrors);
            return;
        }

        setClientErrors({});
        form.transform((data) => ({
            ...data,
            payment_reference: data.payment_reference.trim(),
            paid_at: data.paid_at || null,
            notes: data.notes.trim() || null,
        }));

        form.post(PlatformBillingController.recordPayment.url(invoice.id), {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>
                        Conciliar Pago Bancario — {invoice.invoice_number}
                    </DialogTitle>
                    <DialogDescription>
                        Importe a conciliar:{' '}
                        <strong className="text-foreground">
                            {formatMoney(
                                invoice.total_amount,
                                invoice.currency_code,
                            )}
                        </strong>{' '}
                        ({invoice.company?.legal_name})
                    </DialogDescription>
                </DialogHeader>

                <Alert className="border-amber-500/40 bg-amber-500/10">
                    <ShieldAlert className="h-4 w-4 text-amber-600" />
                    <AlertTitle>Procedimiento Excepcional Auditado</AlertTitle>
                    <AlertDescription>
                        Los pagos digitales del cliente se confirman
                        automáticamente vía pasarela. Usa esta conciliación solo
                        para transferencias o depósitos bancarios adjuntando la
                        constancia obligatoria del cliente.
                    </AlertDescription>
                </Alert>

                <form noValidate onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 text-xs sm:grid-cols-3">
                        <div>
                            <span className="text-muted-foreground">
                                Subtotal:
                            </span>{' '}
                            <strong>
                                {formatMoney(
                                    invoice.subtotal,
                                    invoice.currency_code,
                                )}
                            </strong>
                        </div>
                        <div>
                            <span className="text-muted-foreground">IGV:</span>{' '}
                            <strong>
                                {formatMoney(
                                    invoice.tax_amount,
                                    invoice.currency_code,
                                )}
                            </strong>
                        </div>
                        <div>
                            <span className="text-muted-foreground">
                                Total:
                            </span>{' '}
                            <strong className="text-primary">
                                {formatMoney(
                                    invoice.total_amount,
                                    invoice.currency_code,
                                )}
                            </strong>
                        </div>
                    </div>

                    <InputError
                        message={
                            (form.errors as Record<string, string | undefined>)
                                .invoice
                        }
                    />

                    <div className="space-y-1.5">
                        <Label htmlFor="pay-method">
                            Canal Bancario{' '}
                            <span className="text-destructive">*</span>
                        </Label>
                        <select
                            id="pay-method"
                            aria-invalid={Boolean(getError('payment_method'))}
                            value={form.data.payment_method}
                            onChange={(e) => {
                                clearError('payment_method');
                                form.setData('payment_method', e.target.value);
                            }}
                            className={SELECT_CLASS}
                        >
                            <option value="transfer">
                                Transferencia Bancaria / CCI (BCP / BBVA /
                                Interbank)
                            </option>
                            <option value="yape_plin">
                                Yape / Plin Corporativo con Constancia
                            </option>
                            <option value="cash">
                                Depósito en Ventanilla / Agente
                            </option>
                            <option value="card">
                                Link / POS Externo Conciliado
                            </option>
                            <option value="other">Otro Abono Verificado</option>
                        </select>
                        <InputError message={getError('payment_method')} />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="pay-ref">
                                N° Operación Bancaria (Único){' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="pay-ref"
                                maxLength={100}
                                aria-invalid={Boolean(
                                    getError('payment_reference'),
                                )}
                                value={form.data.payment_reference}
                                onChange={(e) => {
                                    clearError('payment_reference');
                                    form.setData(
                                        'payment_reference',
                                        sanitizeReferenceInput(e.target.value),
                                    );
                                }}
                                placeholder="Ej. OP-BCP-992831"
                            />
                            <InputError
                                message={getError('payment_reference')}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="pay-date">
                                Fecha del Abono{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="pay-date"
                                type="date"
                                min={invoice.issued_at}
                                max={todayStr}
                                aria-invalid={Boolean(getError('paid_at'))}
                                value={form.data.paid_at}
                                onChange={(e) => {
                                    clearError('paid_at');
                                    form.setData('paid_at', e.target.value);
                                }}
                            />
                            <InputError message={getError('paid_at')} />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="pay-evidence">
                            Voucher / Constancia de Transferencia (PDF, JPG, PNG
                            o WEBP · Máx. 5 MB){' '}
                            <span className="text-destructive">*</span>
                        </Label>
                        <label
                            htmlFor="pay-evidence"
                            className={`flex cursor-pointer items-center justify-between gap-3 rounded-md border border-dashed px-3 py-2.5 text-xs transition-colors hover:bg-muted/40 ${
                                getError('evidence')
                                    ? 'border-destructive bg-destructive/5'
                                    : 'border-input'
                            }`}
                        >
                            <div className="flex min-w-0 items-center gap-2">
                                {form.data.evidence ? (
                                    <>
                                        <FileCheck2 className="h-4 w-4 shrink-0 text-emerald-600" />
                                        <span className="truncate font-medium text-foreground">
                                            {form.data.evidence.name}
                                        </span>
                                        <span className="shrink-0 text-muted-foreground">
                                            (
                                            {Math.max(
                                                1,
                                                Math.round(
                                                    form.data.evidence.size /
                                                        1024,
                                                ),
                                            )}{' '}
                                            KB)
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        <Upload className="h-4 w-4 shrink-0 text-muted-foreground" />
                                        <span className="text-muted-foreground">
                                            Seleccionar archivo de respaldo del
                                            cliente...
                                        </span>
                                    </>
                                )}
                            </div>
                            <span className="shrink-0 rounded bg-secondary px-2 py-1 font-medium text-secondary-foreground">
                                Examinar
                            </span>
                        </label>
                        <input
                            id="pay-evidence"
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                            className="sr-only"
                            onChange={(e) => {
                                clearError('evidence');
                                const file = e.target.files?.[0] ?? null;
                                form.setData('evidence', file);
                            }}
                        />
                        <InputError message={getError('evidence')} />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="pay-notes">
                            Observaciones de Conciliación
                        </Label>
                        <textarea
                            id="pay-notes"
                            rows={2}
                            maxLength={1000}
                            aria-invalid={Boolean(getError('notes'))}
                            value={form.data.notes}
                            onChange={(e) => {
                                clearError('notes');
                                form.setData(
                                    'notes',
                                    sanitizeBillingNotesInput(e.target.value),
                                );
                            }}
                            placeholder="Abono verificado en estado de cuenta corriente..."
                            className={TEXTAREA_CLASS}
                        />
                        <InputError message={getError('notes')} />
                    </div>

                    <DialogFooter className="flex flex-col-reverse gap-3 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
                        <p
                            className={`text-xs ${
                                hasValidationErrors
                                    ? 'font-medium text-destructive'
                                    : 'text-muted-foreground'
                            }`}
                        >
                            <span className="text-destructive">*</span> Campos
                            obligatorios
                        </p>
                        <div className="flex items-center justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={onClose}
                            >
                                Cancelar
                            </Button>
                            <Button type="submit" disabled={form.processing}>
                                {form.processing
                                    ? 'Conciliando...'
                                    : 'Conciliar con Evidencia'}
                            </Button>
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
