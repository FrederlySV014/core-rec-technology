import { Form } from '@inertiajs/react';
import { MailCheck, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import TwoFactorSetupModal from '@/components/two-factor-setup-modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { disable, enable } from '@/routes/two-factor';

export type Props = {
    canManageTwoFactor?: boolean;
    requiresConfirmation?: boolean;
    twoFactorEnabled?: boolean;
    twoFactorPendingConfirmation?: boolean;
    twoFactorEmail?: string | null;
    twoFactorCooldownSeconds?: number;
    isPrivileged?: boolean;
};

export default function ManageTwoFactor(props: Props) {
    const twoFactorEnabled = props.twoFactorEnabled ?? false;
    const twoFactorPendingConfirmation =
        props.twoFactorPendingConfirmation ?? false;
    const isPrivileged = props.isPrivileged ?? false;
    const [showSetupModal, setShowSetupModal] = useState<boolean>(false);

    if (!(props.canManageTwoFactor ?? false)) {
        return null;
    }

    return (
        <div className="space-y-6">
            <Heading
                variant="small"
                title="Autenticación en dos pasos por correo"
                description="Protege tu cuenta con códigos de verificación de un solo uso enviados a tu correo electrónico."
            />
            {twoFactorEnabled ? (
                <div className="flex flex-col items-start justify-start space-y-4">
                    <Badge
                        variant="outline"
                        className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    >
                        <MailCheck className="mr-1.5 size-3.5" />
                        Activado — Correo electrónico
                    </Badge>

                    <p className="text-sm text-muted-foreground">
                        {props.twoFactorEmail
                            ? `En cada inicio de sesión enviaremos un código de verificación de 8 dígitos a ${props.twoFactorEmail}. Cada código es de un solo uso y caduca en 10 minutos.`
                            : 'En cada inicio de sesión enviaremos un código de verificación de 8 dígitos a tu correo electrónico. Cada código es de un solo uso y caduca en 10 minutos.'}
                    </p>

                    {isPrivileged ? (
                        <p className="text-xs text-muted-foreground">
                            La verificación en dos pasos es obligatoria para
                            cuentas con privilegios administrativos o de
                            titularidad.
                        </p>
                    ) : (
                        <div className="relative inline">
                            <Form {...disable.form()}>
                                {({ processing, errors }) => (
                                    <div className="space-y-2">
                                        <Button
                                            variant="destructive"
                                            type="submit"
                                            disabled={processing}
                                        >
                                            Desactivar 2FA
                                        </Button>
                                        <InputError
                                            message={errors.two_factor}
                                        />
                                    </div>
                                )}
                            </Form>
                        </div>
                    )}
                </div>
            ) : (
                <div className="flex flex-col items-start justify-start space-y-4">
                    <p className="text-sm text-muted-foreground">
                        Al activar la autenticación en dos pasos, solicitaremos
                        un código de 8 dígitos enviado a tu correo electrónico
                        cada vez que inicies sesión.
                    </p>

                    <div className="flex flex-wrap items-center gap-3">
                        {twoFactorPendingConfirmation ? (
                            <Button onClick={() => setShowSetupModal(true)}>
                                <ShieldCheck className="mr-2 size-4" />
                                Continuar verificación
                            </Button>
                        ) : (
                            <Form
                                {...enable.form()}
                                onSuccess={() => setShowSetupModal(true)}
                            >
                                {({ processing }) => (
                                    <Button type="submit" disabled={processing}>
                                        Activar 2FA
                                    </Button>
                                )}
                            </Form>
                        )}
                    </div>
                </div>
            )}

            <TwoFactorSetupModal
                isOpen={showSetupModal}
                onClose={() => setShowSetupModal(false)}
                email={props.twoFactorEmail}
                cooldownSeconds={props.twoFactorCooldownSeconds}
            />
        </div>
    );
}
