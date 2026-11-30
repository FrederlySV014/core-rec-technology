import { useForm } from '@inertiajs/react';
import { ShieldAlert } from 'lucide-react';
import { type FormEventHandler, useState } from 'react';
import PlatformLicenseController from '@/actions/App/Http/Controllers/Platform/PlatformLicenseController';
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
import { sanitizeLicenseKeyInput } from './license-validation';
import {
    type LicenseAdminStatus,
    type LicenseItem,
    SELECT_CLASS,
    TEXTAREA_CLASS,
} from './types';

interface LicenseStatusDialogProps {
    license: LicenseItem;
    defaultStatus: LicenseAdminStatus;
    onClose: () => void;
}

export function LicenseStatusDialog({
    license,
    defaultStatus,
    onClose,
}: LicenseStatusDialogProps) {
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );

    const form = useForm({
        administrative_status: defaultStatus,
        reason: '',
        confirm_license_key: '',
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
            form.data.confirm_license_key.trim().toUpperCase() !==
                license.license_key.toUpperCase()
        ) {
            nextErrors.confirm_license_key = `Debe escribir "${license.license_key}" para confirmar la cancelación definitiva.`;
        }

        if (Object.keys(nextErrors).length > 0) {
            setClientErrors(nextErrors);
            return;
        }

        setClientErrors({});
        form.patch(PlatformLicenseController.updateStatus.url(license.id), {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-lg">
                <form noValidate onSubmit={handleSubmit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>Cambiar Estado de Licencia</DialogTitle>
                        <DialogDescription>
                            Contrato <code>{license.license_key}</code> —{' '}
                            <strong>
                                {license.company?.legal_name ??
                                    license.plan_name}
                            </strong>
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-3">
                        <div className="space-y-1">
                            <Label htmlFor="license-status-next">
                                Nuevo Estado Administrativo{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <select
                                id="license-status-next"
                                aria-invalid={Boolean(
                                    getError('administrative_status'),
                                )}
                                className={SELECT_CLASS}
                                value={form.data.administrative_status}
                                onChange={(e) => {
                                    clearClientError('administrative_status');
                                    clearClientError('reason');
                                    clearClientError('confirm_license_key');
                                    form.setData(
                                        'administrative_status',
                                        e.target.value as LicenseAdminStatus,
                                    );
                                }}
                            >
                                <option value="active">
                                    Activa — Habilita módulos y operación dentro
                                    de su vigencia
                                </option>
                                <option value="suspended">
                                    Suspendida — Revoca acceso comercial
                                    temporalmente
                                </option>
                                <option value="cancelled">
                                    Cancelada — Cierre definitivo e irreversible
                                    del contrato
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
                                    {form.data.administrative_status ===
                                    'cancelled'
                                        ? 'Acción Definitiva'
                                        : 'Impacto Operativo Inmediato'}
                                </AlertTitle>
                                <AlertDescription>
                                    {form.data.administrative_status ===
                                    'cancelled'
                                        ? 'La cancelación es irreversible: la licencia no podrá reactivarse ni editarse posteriormente.'
                                        : 'La empresa perderá acceso inmediato a los módulos comerciales del ERP hasta que se reactive la licencia.'}
                                </AlertDescription>
                            </Alert>
                        )}

                        <div className="space-y-1">
                            <Label htmlFor="license-status-reason">
                                Motivo del cambio{' '}
                                {requiresReason ? (
                                    <span className="text-destructive">*</span>
                                ) : (
                                    '(Opcional)'
                                )}
                            </Label>
                            <textarea
                                id="license-status-reason"
                                rows={3}
                                maxLength={500}
                                aria-invalid={Boolean(getError('reason'))}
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
                                placeholder="Ej. Regularización de pago B2B, suspensión por mora o cierre contractual..."
                                className={TEXTAREA_CLASS}
                            />
                            <InputError message={getError('reason')} />
                        </div>

                        {form.data.administrative_status === 'cancelled' && (
                            <div className="space-y-1">
                                <Label htmlFor="license-confirm-key">
                                    Escriba{' '}
                                    <code className="rounded bg-muted px-1">
                                        {license.license_key}
                                    </code>{' '}
                                    para confirmar cancelación{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="license-confirm-key"
                                    aria-invalid={Boolean(
                                        getError('confirm_license_key'),
                                    )}
                                    value={form.data.confirm_license_key}
                                    onChange={(e) => {
                                        clearClientError('confirm_license_key');
                                        form.setData(
                                            'confirm_license_key',
                                            sanitizeLicenseKeyInput(
                                                e.target.value,
                                            ),
                                        );
                                    }}
                                    className="font-mono uppercase"
                                />
                                <InputError
                                    message={getError('confirm_license_key')}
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
                                Confirmar Cambio
                            </Button>
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
