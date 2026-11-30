import { useForm } from '@inertiajs/react';
import { ShieldAlert } from 'lucide-react';
import { type FormEventHandler, useState } from 'react';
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
import { sanitizeGeneralTextInput } from '@/lib/fiscal-validation';
import { type CompanyItem, SELECT_CLASS } from './types';

interface CompanyStatusDialogProps {
    company: CompanyItem;
    defaultStatus: 'active' | 'suspended' | 'cancelled';
    onClose: () => void;
}

export function CompanyStatusDialog({
    company,
    defaultStatus,
    onClose,
}: CompanyStatusDialogProps) {
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );

    const form = useForm({
        administrative_status: defaultStatus as
            | 'active'
            | 'suspended'
            | 'cancelled'
            | 'pending',
        reason: '',
        confirm_slug: '',
    });

    const requiresReason =
        form.data.administrative_status === 'suspended' ||
        form.data.administrative_status === 'cancelled';

    const getError = (field: string): string | undefined => {
        return (
            clientErrors[field] ??
            (form.errors as Record<string, string | undefined>)[field]
        );
    };

    const clearClientError = (field: string) => {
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

        const nextErrors: Record<string, string> = {};
        if (requiresReason && form.data.reason.trim().length < 5) {
            nextErrors.reason =
                'Debe indicar un motivo válido de al menos 5 caracteres.';
        } else if (
            form.data.reason.trim() !== '' &&
            form.data.reason.trim().length < 5
        ) {
            nextErrors.reason = 'El motivo debe tener al menos 5 caracteres.';
        }

        if (
            form.data.administrative_status === 'cancelled' &&
            form.data.confirm_slug.trim().toLowerCase() !== company.slug
        ) {
            nextErrors.confirm_slug = `Debe escribir "${company.slug}" para confirmar la cancelación.`;
        }

        if (Object.keys(nextErrors).length > 0) {
            setClientErrors(nextErrors);
            return;
        }

        setClientErrors({});
        form.patch(`/platform/companies/${company.id}/status`, {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-lg">
                <form noValidate onSubmit={handleSubmit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>Cambiar Estado Administrativo</DialogTitle>
                        <DialogDescription>
                            Empresa: <strong>{company.legal_name}</strong> (
                            <code>{company.slug}</code>)
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-3">
                        <div className="space-y-1">
                            <Label htmlFor="status-next">
                                Nuevo Estado Administrativo{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <select
                                id="status-next"
                                aria-invalid={Boolean(
                                    getError('administrative_status'),
                                )}
                                className={SELECT_CLASS}
                                value={form.data.administrative_status}
                                onChange={(e) => {
                                    clearClientError('administrative_status');
                                    clearClientError('reason');
                                    clearClientError('confirm_slug');
                                    form.setData(
                                        'administrative_status',
                                        e.target.value as
                                            | 'active'
                                            | 'suspended'
                                            | 'cancelled'
                                            | 'pending',
                                    );
                                }}
                            >
                                <option value="active">
                                    Activa — Habilita el espacio comercial y API
                                </option>
                                <option value="suspended">
                                    Suspendida — Bloquea acceso /app/slug y API
                                    Storefront
                                </option>
                                <option value="cancelled">
                                    Cancelada — Cierre administrativo de la
                                    cuenta
                                </option>
                                <option value="pending">
                                    Pendiente — En evaluación / alta
                                </option>
                            </select>
                            <InputError
                                message={getError('administrative_status')}
                            />
                        </div>

                        {requiresReason && (
                            <Alert className="border-amber-500/40 bg-amber-500/10">
                                <ShieldAlert className="h-4 w-4 text-amber-600" />
                                <AlertTitle>
                                    Impacto Operativo Inmediato
                                </AlertTitle>
                                <AlertDescription>
                                    Bloqueará de inmediato el acceso de todos
                                    los usuarios al espacio{' '}
                                    <code>/app/{company.slug}</code> y rechazará
                                    peticiones de la API Tienda Virtual con HTTP
                                    403.
                                </AlertDescription>
                            </Alert>
                        )}

                        <div className="space-y-1">
                            <Label htmlFor="status-reason">
                                Motivo del cambio{' '}
                                {requiresReason ? (
                                    <span className="text-destructive">*</span>
                                ) : (
                                    '(Opcional)'
                                )}
                            </Label>
                            <textarea
                                id="status-reason"
                                rows={3}
                                aria-invalid={Boolean(getError('reason'))}
                                maxLength={500}
                                value={form.data.reason}
                                onChange={(e) => {
                                    clearClientError('reason');
                                    form.setData(
                                        'reason',
                                        sanitizeGeneralTextInput(
                                            e.target.value,
                                        ),
                                    );
                                }}
                                placeholder="Ej. Incumplimiento de pago de factura B2B o solicitud formal de suspensión..."
                                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20"
                            />
                            <InputError message={getError('reason')} />
                        </div>

                        {form.data.administrative_status === 'cancelled' && (
                            <div className="space-y-1">
                                <Label htmlFor="status-confirm-slug">
                                    Escriba{' '}
                                    <code className="rounded bg-muted px-1">
                                        {company.slug}
                                    </code>{' '}
                                    para confirmar cancelación{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="status-confirm-slug"
                                    aria-invalid={Boolean(
                                        getError('confirm_slug'),
                                    )}
                                    value={form.data.confirm_slug}
                                    onChange={(e) => {
                                        clearClientError('confirm_slug');
                                        form.setData(
                                            'confirm_slug',
                                            e.target.value
                                                .toLowerCase()
                                                .replace(/[^a-z0-9-]/g, ''),
                                        );
                                    }}
                                />
                                <InputError
                                    message={getError('confirm_slug')}
                                />
                            </div>
                        )}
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
                                Cerrar
                            </Button>
                            <Button
                                type="submit"
                                variant={
                                    form.data.administrative_status === 'active'
                                        ? 'default'
                                        : 'destructive'
                                }
                                disabled={form.processing}
                            >
                                Confirmar Cambio de Estado
                            </Button>
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
