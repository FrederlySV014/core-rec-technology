import { router } from '@inertiajs/react';
import { AlertTriangle } from 'lucide-react';
import { type FormEventHandler, useState } from 'react';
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
import { voidMethod } from '@/routes/company/billing/documents';
import type { ElectronicDocSummary } from './types';

interface VoidDialogProps {
    companySlug: string;
    doc: ElectronicDocSummary | null;
    onClose: () => void;
}

export function VoidDialog({ companySlug, doc, onClose }: VoidDialogProps) {
    const [reason, setReason] = useState('Error en emisión de comprobante');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | undefined>(undefined);

    if (!doc) {
        return null;
    }

    const isSummaryVoid =
        doc.document_type === '03' || doc.series.startsWith('B');

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        if (!reason.trim()) {
            setError('Debe indicar el motivo de la anulación.');
            return;
        }

        setSubmitting(true);
        setError(undefined);

        router.post(
            voidMethod.url([companySlug, doc.id]),
            { reason: reason.trim() },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        isSummaryVoid
                            ? `Resumen diario de anulación registrado para ${doc.full_number}.`
                            : `Comunicación de Baja registrada para ${doc.full_number}.`,
                    );
                    onClose();
                },
                onError: (errs) => {
                    const msg =
                        Object.values(errs)[0] ||
                        'No se pudo registrar la baja ante SUNAT.';
                    setError(msg);
                    toast.error(msg);
                },
                onFinish: () => setSubmitting(false),
            },
        );
    };

    return (
        <Dialog open={true} onOpenChange={(o) => !o && !submitting && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5 text-destructive" />
                        {isSummaryVoid
                            ? `Anular Boleta vía Resumen (RC) — ${doc.full_number}`
                            : `Comunicación de Baja (RA) — ${doc.full_number}`}
                    </DialogTitle>
                    <DialogDescription>
                        {isSummaryVoid
                            ? 'Según normativa SUNAT, las boletas dentro de los 7 días calendario se anulan mediante Resumen Diario (RC) con ConditionCode 3.'
                            : 'Según normativa SUNAT, las facturas no otorgadas dentro de los 7 días calendario se anulan mediante Comunicación de Baja (RA). Si ya fue entregada al cliente, emita una Nota de Crédito.'}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={submit} className="space-y-3">
                    <div className="space-y-1">
                        <Label className="text-xs font-semibold">
                            Motivo de Baja / Anulación *
                        </Label>
                        <Input
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            maxLength={255}
                            placeholder="Ej. Error en razón social o monto..."
                            required
                        />
                        <InputError message={error} />
                    </div>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={submitting}
                            onClick={onClose}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            variant="destructive"
                            disabled={submitting}
                        >
                            {submitting
                                ? 'Registrando...'
                                : isSummaryVoid
                                  ? 'Generar Resumen RC'
                                  : 'Generar Baja RA'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
