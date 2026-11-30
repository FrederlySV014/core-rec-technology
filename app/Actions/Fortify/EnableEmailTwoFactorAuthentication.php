<?php

namespace App\Actions\Fortify;

use App\Models\User;
use App\Modules\Identity\Services\EmailTwoFactorCodeService;
use Laravel\Fortify\Actions\EnableTwoFactorAuthentication;
use Laravel\Fortify\Contracts\TwoFactorAuthenticationProvider;
use Laravel\Fortify\Events\TwoFactorAuthenticationEnabled;
use Laravel\Fortify\Fortify;

class EnableEmailTwoFactorAuthentication extends EnableTwoFactorAuthentication
{
    public function __construct(
        TwoFactorAuthenticationProvider $provider,
        protected EmailTwoFactorCodeService $codeService,
    ) {
        parent::__construct($provider);
    }

    /**
     * Enable email-based two-factor authentication for the user and send an 8-digit setup code.
     *
     * @param  mixed  $user
     * @param  bool  $force
     */
    public function __invoke($user, $force = false): void
    {
        if (! $user instanceof User) {
            return;
        }

        if (empty($user->two_factor_secret) || $force === true) {
            $secret = $this->provider->generateSecretKey();

            $user->forceFill([
                'two_factor_secret' => Fortify::currentEncrypter()->encrypt($secret),
                'two_factor_recovery_codes' => null,
                'two_factor_confirmed_at' => null,
            ])->save();

            TwoFactorAuthenticationEnabled::dispatch($user);
        }

        if ($user->two_factor_confirmed_at === null) {
            $this->codeService->issue($user, EmailTwoFactorCodeService::PURPOSE_SETUP);
        }
    }
}
