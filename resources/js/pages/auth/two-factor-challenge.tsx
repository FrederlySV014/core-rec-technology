import { Form, Head, setLayoutProps } from '@inertiajs/react';
import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import {
    InputOTP,
    InputOTPGroup,
    InputOTPSeparator,
    InputOTPSlot,
} from '@/components/ui/input-otp';
import { OTP_MAX_LENGTH, useResendCooldown } from '@/hooks/use-two-factor-auth';
import { resend, store } from '@/routes/two-factor/login';

type Props = {
    email?: string | null;
    status?: string | null;
    cooldownSeconds?: number;
};

export default function TwoFactorChallenge({
    email,
    status,
    cooldownSeconds = 0,
}: Props) {
    const [code, setCode] = useState<string>('');
    const { remainingSeconds, resetCooldown } =
        useResendCooldown(cooldownSeconds);

    setLayoutProps({
        title: 'Código de verificación',
        description: email
            ? `Ingresa el código de 8 dígitos enviado a ${email}.`
            : 'Ingresa el código de 8 dígitos enviado a tu correo electrónico.',
    });

    return (
        <>
            <Head title="Verificación en dos pasos" />

            <div className="space-y-6">
                {status && (
                    <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-center text-sm font-medium text-emerald-700 dark:text-emerald-300">
                        {status}
                    </div>
                )}

                <Form
                    {...store.form()}
                    className="space-y-4"
                    resetOnError
                    resetOnSuccess
                    onError={() => setCode('')}
                >
                    {({ errors, processing }) => (
                        <>
                            <div className="flex flex-col items-center justify-center space-y-3 text-center">
                                <div className="flex w-full items-center justify-center">
                                    <InputOTP
                                        name="code"
                                        maxLength={OTP_MAX_LENGTH}
                                        value={code}
                                        onChange={(value) => setCode(value)}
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
                                </div>
                                <InputError message={errors.code} />
                            </div>

                            <Button
                                type="submit"
                                className="w-full"
                                disabled={
                                    processing || code.length < OTP_MAX_LENGTH
                                }
                            >
                                Verificar y continuar
                            </Button>
                        </>
                    )}
                </Form>

                <Form
                    {...resend.form()}
                    onSuccess={() => resetCooldown()}
                    className="space-y-2 text-center"
                >
                    {({ errors, processing }) => (
                        <>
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
                            <InputError message={errors.code} />
                        </>
                    )}
                </Form>
            </div>
        </>
    );
}
