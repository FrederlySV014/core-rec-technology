<?php

namespace App\Modules\Identity\Services;

use Laravel\Fortify\Contracts\TwoFactorAuthenticationProvider;

class EmailTwoFactorProvider implements TwoFactorAuthenticationProvider
{
    public function __construct(
        protected EmailTwoFactorCodeService $codeService,
    ) {}

    /**
     * Generate a random per-user token used to anchor email two-factor state.
     */
    public function generateSecretKey(int $secretLength = 32): string
    {
        return bin2hex(random_bytes(max(16, $secretLength)));
    }

    /**
     * Return an empty QR code URL since email 2FA does not use TOTP QR provisioning.
     *
     * @param  string  $companyName
     * @param  string  $companyEmail
     * @param  string  $secret
     */
    public function qrCodeUrl($companyName, $companyEmail, $secret): string
    {
        return '';
    }

    /**
     * Verify an 8-digit email verification code associated with the decrypted secret.
     *
     * @param  string  $secret
     * @param  string  $code
     */
    public function verify($secret, $code): bool
    {
        return $this->codeService->verifyBySecret((string) $secret, (string) $code);
    }
}
