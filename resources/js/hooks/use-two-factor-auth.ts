import { useCallback, useEffect, useState } from 'react';

export const OTP_MAX_LENGTH = 8;

export const OTP_RESEND_COOLDOWN_SECONDS = 60;

export function useResendCooldown(initialSeconds = 0): {
    remainingSeconds: number;
    resetCooldown: (seconds?: number) => void;
} {
    const [remainingSeconds, setRemainingSeconds] = useState<number>(
        Math.max(0, initialSeconds),
    );
    const [prevInitial, setPrevInitial] = useState<number>(initialSeconds);

    if (prevInitial !== initialSeconds) {
        setPrevInitial(initialSeconds);
        setRemainingSeconds(Math.max(0, initialSeconds));
    }

    useEffect(() => {
        if (remainingSeconds <= 0) {
            return;
        }

        const timer = window.setInterval(() => {
            setRemainingSeconds((current) => (current > 1 ? current - 1 : 0));
        }, 1000);

        return () => window.clearInterval(timer);
    }, [remainingSeconds]);

    const resetCooldown = useCallback(
        (seconds = OTP_RESEND_COOLDOWN_SECONDS): void => {
            setRemainingSeconds(Math.max(0, seconds));
        },
        [],
    );

    return {
        remainingSeconds,
        resetCooldown,
    };
}
