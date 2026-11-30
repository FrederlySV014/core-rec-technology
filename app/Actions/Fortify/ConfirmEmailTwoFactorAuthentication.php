<?php

namespace App\Actions\Fortify;

use App\Models\User;
use App\Modules\Identity\Services\EmailTwoFactorCodeService;
use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Actions\ConfirmTwoFactorAuthentication;
use Laravel\Fortify\Contracts\TwoFactorAuthenticationProvider;
use Laravel\Fortify\Events\TwoFactorAuthenticationConfirmed;

class ConfirmEmailTwoFactorAuthentication extends ConfirmTwoFactorAuthentication
{
    public function __construct(
        TwoFactorAuthenticationProvider $provider,
        protected EmailTwoFactorCodeService $codeService,
    ) {
        parent::__construct($provider);
    }

    /**
     * Confirm email-based two-factor authentication using the 8-digit setup code.
     *
     * @param  mixed  $user
     * @param  string  $code
     *
     * @throws ValidationException
     */
    public function __invoke($user, $code): void
    {
        if (
            ! $user instanceof User
            || empty($user->two_factor_secret)
            || $code === ''
            || ! $this->codeService->verifyForUser($user, $code, EmailTwoFactorCodeService::PURPOSE_SETUP)
        ) {
            throw ValidationException::withMessages([
                'code' => ['El código de verificación de 8 dígitos es inválido o ha expirado.'],
            ])->errorBag('confirmTwoFactorAuthentication');
        }

        $user->forceFill([
            'two_factor_confirmed_at' => now(),
            'two_factor_recovery_codes' => null,
        ])->save();

        TwoFactorAuthenticationConfirmed::dispatch($user);
    }
}
