import { useForm } from '@inertiajs/react';
import { LogOut, ShieldAlert, Trash2, UserCheck, UserX } from 'lucide-react';
import { type FormEventHandler, useState } from 'react';
import {
    destroy,
    terminateSessions,
    toggleSuspension,
} from '@/actions/App/Http/Controllers/Platform/PlatformStaffController';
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
import { validateActionReason } from './staff-validation';
import { type StaffOperatorItem, TEXTAREA_CLASS } from './types';

export type StaffActionKind =
    | 'suspend'
    | 'reactivate'
    | 'revoke'
    | 'terminate_sessions';

interface OperatorActionDialogProps {
    operator: StaffOperatorItem;
    action: StaffActionKind;
    onClose: () => void;
}

export function OperatorActionDialog({
    operator,
    action,
    onClose,
}: OperatorActionDialogProps) {
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );

    const reasonRequired = action === 'suspend' || action === 'revoke';

    const form = useForm({
        reason: '',
    });

    const getError = (field: string): string | undefined => {
        return (
            clientErrors[field] ??
            (form.errors as Record<string, string | undefined>)[field]
        );
    };

    const meta = (() => {
        switch (action) {
            case 'suspend':
                return {
                    title: 'Suspender Acceso al Core',
                    description: `Se bloqueará temporalmente el acceso de ${operator.email} a todos los módulos del Core Administrativo y se cerrarán sus sesiones activas. Su cuenta global y membresías ERP permanecerán intactas.`,
                    submitLabel: 'Confirmar Suspensión',
                    variant: 'destructive' as const,
                    Icon: UserX,
                };
            case 'reactivate':
                return {
                    title: 'Reactivar Acceso al Core',
                    description: `Se habilitarán nuevamente los roles administrativos asignados a ${operator.email}.`,
                    submitLabel: 'Confirmar Reactivación',
                    variant: 'default' as const,
                    Icon: UserCheck,
                };
            case 'revoke':
                return {
                    title: 'Retirar Acceso de Plataforma (Revocar)',
                    description: `Se retirarán TODOS los roles de plataforma de ${operator.email} y se cerrarán sus sesiones activas. Su usuario global y membresías comerciales se conservarán intactas.`,
                    submitLabel: 'Revocar Acceso',
                    variant: 'destructive' as const,
                    Icon: Trash2,
                };
            case 'terminate_sessions':
                return {
                    title: 'Cerrar Sesiones Activas',
                    description: `Se invalidarán las ${operator.active_sessions_count} sesión(es) web activa(s) de ${operator.email} y se rotará su token persistente, obligándolo a autenticarse y validar 2FA nuevamente.`,
                    submitLabel: 'Cerrar Sesiones',
                    variant: 'destructive' as const,
                    Icon: LogOut,
                };
        }
    })();

    const ActionIcon = meta.Icon;

    const handleSubmit: FormEventHandler = (e) => {
        e.preventDefault();
        const nextErrors = validateActionReason(
            form.data.reason,
            reasonRequired,
        );
        if (Object.keys(nextErrors).length > 0) {
            setClientErrors(nextErrors);
            return;
        }

        setClientErrors({});
        form.transform((data) => ({
            reason: data.reason.trim() || null,
        }));

        if (action === 'suspend' || action === 'reactivate') {
            form.post(toggleSuspension.url(operator.id), {
                preserveScroll: true,
                onSuccess: onClose,
            });
            return;
        }

        if (action === 'terminate_sessions') {
            form.post(terminateSessions.url(operator.id), {
                preserveScroll: true,
                onSuccess: onClose,
            });
            return;
        }

        form.delete(destroy.url(operator.id), {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-lg">
                <form noValidate onSubmit={handleSubmit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <ActionIcon className="h-4 w-4" />
                            {meta.title}
                        </DialogTitle>
                        <DialogDescription>
                            {meta.description}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-1.5">
                        <Label htmlFor="staff-action-reason">
                            Motivo para bitácora de auditoría{' '}
                            {reasonRequired ? (
                                <span className="text-destructive">*</span>
                            ) : (
                                <span className="text-xs font-normal text-muted-foreground">
                                    (opcional)
                                </span>
                            )}
                        </Label>
                        <textarea
                            id="staff-action-reason"
                            aria-invalid={Boolean(getError('reason'))}
                            value={form.data.reason}
                            onChange={(e) => {
                                form.clearErrors('reason');
                                setClientErrors({});
                                form.setData('reason', e.target.value);
                            }}
                            placeholder="Ej. Cambio de área operativa / cierre preventivo por auditoría..."
                            className={TEXTAREA_CLASS}
                        />
                        <InputError message={getError('reason')} />
                    </div>

                    {getError('user') && (
                        <Alert variant="destructive">
                            <ShieldAlert className="h-4 w-4" />
                            <AlertTitle>Operación no permitida</AlertTitle>
                            <AlertDescription>
                                {getError('user')}
                            </AlertDescription>
                        </Alert>
                    )}

                    <DialogFooter className="border-t pt-3">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            variant={meta.variant}
                            disabled={form.processing}
                        >
                            {form.processing
                                ? 'Procesando...'
                                : meta.submitLabel}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
