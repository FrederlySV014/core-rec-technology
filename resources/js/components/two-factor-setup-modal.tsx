import { Form } from '@inertiajs/react';
import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { MailCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    InputOTP,
    InputOTPGroup,
    InputOTPSeparator,
    InputOTPSlot,
} from '@/components/ui/input-otp';
import { OTP_MAX_LENGTH, useResendCooldown } from '@/hooks/use-two-factor-auth';
import { confirm, resend } from '@/routes/two-factor';

function MailVerificationIcon() {
    return (
        <div className="mb-3 rounded-full border border-border bg-card p-0.5 shadow-sm">
            <div className="relative overflow-hidden rounded-full border border-border bg-muted p-2.5">
                <MailCheck className="relative z-20 size-6 text-foreground" />
            </div>
        </div>
    );
}

type Props = {
    isOpen: boolean;
    onClose: () => void;
    email?: string | null;
    cooldownSeconds?: number;
};

export default function TwoFactorSetupModal({
    isOpen,
    onClose,
    email,
    cooldownSeconds = 0,
}: Props) {
    const [code, setCode] = useState<string>('');
    const pinInputContainerRef = useRef<HTMLDivElement>(null);
    const { remainingSeconds, resetCooldown } =
        useResendCooldown(cooldownSeconds);

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        const timeout = window.setTimeout(() => {
            pinInputContainerRef.current?.querySelector('input')?.focus();
        }, 0);

        return () => window.clearTimeout(timeout);
    }, [isOpen]);

    const handleClose = useCallback(() => {
        setCode('');
        onClose();
    }, [onClose]);

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader className="flex items-center justify-center">
                    <MailVerificationIcon />
                    <DialogTitle>Verificar código de correo</DialogTitle>
                    <DialogDescription className="text-center">
                        {email
                            ? `Enviamos un código de 8 dígitos a ${email} (válido por 10 minutos). Ingrésalo para activar la verificación en dos pasos.`
                            : 'Enviamos un código de 8 dígitos a tu correo electrónico (válido por 10 minutos). Ingrésalo para activar la verificación en dos pasos.'}
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col items-center space-y-4">
                    <Form
                        {...confirm.form()}
                        onSuccess={handleClose}
                        onError={() => setCode('')}
                        resetOnError
                        resetOnSuccess
                        className="w-full"
                    >
                        {({
                            processing,
                            errors,
                        }: {
                            processing: boolean;
                            errors?: {
                                confirmTwoFactorAuthentication?: {
                                    code?: string;
                                };
                            };
                        }) => (
                            <div
                                ref={pinInputContainerRef}
                                className="relative w-full space-y-4"
                            >
                                <div className="flex w-full flex-col items-center space-y-3 py-2">
                                    <InputOTP
                                        id="otp"
                                        name="code"
                                        maxLength={OTP_MAX_LENGTH}
                                        value={code}
                                        onChange={setCode}
                                        disabled={processing}
                                        pattern={REGEXP_ONLY_DIGITS}
                                        autoFocus
                                    >
                                        <InputOTPGroup>
                                            {[0, 1, 2, 3].map((index) => (
                                                <InputOTPSlot
                                                    key={index}
                                                    index={index}
                                                />
                                            ))}
                                        </InputOTPGroup>
                                        <InputOTPSeparator />
                                        <InputOTPGroup>
                                            {[4, 5, 6, 7].map((index) => (
                                                <InputOTPSlot
                                                    key={index}
                                                    index={index}
                                                />
                                            ))}
                                        </InputOTPGroup>
                                    </InputOTP>
                                    <InputError
                                        message={
                                            errors
                                                ?.confirmTwoFactorAuthentication
                                                ?.code
                                        }
                                    />
                                </div>

                                <div className="flex w-full gap-3">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        className="flex-1"
                                        onClick={handleClose}
                                        disabled={processing}
                                    >
                                        Cancelar
                                    </Button>
                                    <Button
                                        type="submit"
                                        className="flex-1"
                                        disabled={
                                            processing ||
                                            code.length < OTP_MAX_LENGTH
                                        }
                                    >
                                        Confirmar
                                    </Button>
                                </div>
                            </div>
                        )}
                    </Form>

                    <Form
                        {...resend.form()}
                        onSuccess={() => resetCooldown()}
                        className="text-center"
                    >
                        {({
                            processing,
                            errors,
                        }: {
                            processing: boolean;
                            errors?: {
                                confirmTwoFactorAuthentication?: {
                                    code?: string;
                                };
                            };
                        }) => (
                            <div className="space-y-1.5">
                                <div className="text-sm text-muted-foreground">
                                    <span>¿No recibiste el código? </span>
                                    <button
                                        type="submit"
                                        disabled={
                                            processing || remainingSeconds > 0
                                        }
                                        className="cursor-pointer font-medium text-foreground underline decoration-neutral-300 underline-offset-4 transition-colors duration-300 ease-out hover:decoration-current! disabled:cursor-not-allowed disabled:opacity-50 dark:decoration-neutral-500"
                                    >
                                        {remainingSeconds > 0
                                            ? `Reenviar en ${remainingSeconds}s`
                                            : 'Reenviar código'}
                                    </button>
                                </div>
                                <InputError
                                    message={
                                        errors?.confirmTwoFactorAuthentication
                                            ?.code
                                    }
                                />
                            </div>
                        )}
                    </Form>
                </div>
            </DialogContent>
        </Dialog>
    );
}
