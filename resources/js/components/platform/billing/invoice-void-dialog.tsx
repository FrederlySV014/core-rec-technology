import { useForm } from '@inertiajs/react';
import { AlertTriangle } from 'lucide-react';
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
import { Label } from '@/components/ui/label';
import { sanitizeGeneralTextInput } from '@/lib/fiscal-validation';
import { formatMoney, type InvoiceItem, TEXTAREA_CLASS } from './types';

interface InvoiceVoidDialogProps {
    invoice: InvoiceItem;
    onClose: () => void;
}

export function InvoiceVoidDialog({
    invoice,
    onClose,
}: InvoiceVoidDialogProps) {
    const [clientError, setClientError] = useState<string | null>(null);

    const form = useForm({
        reason: '',
    });

    const reasonError =
        clientError ??
        form.errors.reason ??
        (form.errors as Record<string, string | undefined>).invoice;

    const handleSubmit: FormEventHandler = (e) => {
        e.preventDefault();

        if (form.data.reason.trim().length < 5) {
            setClientError(
                'Debe indicar el motivo contable de anulación (mínimo 5 caracteres).',
            );
            return;
        }

        setClientError(null);
        form.transform((data) => ({
            reason: data.reason.trim(),
        }));
        form.post(PlatformBillingController.voidInvoice.url(invoice.id), {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-lg">
                <form noValidate onSubmit={handleSubmit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>
                            Anular Comprobante — {invoice.invoice_number}
                        </DialogTitle>
                        <DialogDescription>
                            Importe:{' '}
                            <strong>
                                {formatMoney(
                                    invoice.total_amount,
                                    invoice.currency_code,
                                )}
                            </strong>{' '}
                            ({invoice.company?.legal_name})
                        </DialogDescription>
                    </DialogHeader>

                    <Alert className="border-amber-500/40 bg-amber-500/10">
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                        <AlertTitle>Operación Contable Irreversible</AlertTitle>
                        <AlertDescription>
                            El documento pasará a estado{' '}
                            <strong>Anulado</strong> y dejará de contabilizarse
                            en cuentas por cobrar. Esta acción queda registrada
                            en la bitácora central.
                        </AlertDescription>
                    </Alert>

                    <div className="space-y-1.5">
                        <Label htmlFor="void-invoice-reason">
                            Motivo de Anulación{' '}
                            <span className="text-destructive">*</span>
                        </Label>
                        <textarea
                            id="void-invoice-reason"
                            rows={3}
                            maxLength={500}
                            aria-invalid={Boolean(reasonError)}
                            value={form.data.reason}
                            onChange={(e) => {
                                setClientError(null);
                                form.clearErrors('reason');
                                form.setData(
                                    'reason',
                                    sanitizeGeneralTextInput(e.target.value),
                                );
                            }}
                            placeholder="Ej. Comprobante emitido por duplicado o corrección de importe acordado..."
                            className={TEXTAREA_CLASS}
                        />
                        <InputError message={reasonError} />
                    </div>

                    <DialogFooter className="flex flex-col-reverse gap-3 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
                        <p
                            className={`text-xs ${
                                reasonError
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
                            <Button
                                type="submit"
                                variant="destructive"
                                disabled={form.processing}
                            >
                                {form.processing
                                    ? 'Anulando...'
                                    : 'Confirmar Anulación'}
                            </Button>
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
