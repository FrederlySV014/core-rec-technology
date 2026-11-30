<?php

namespace App\Http\Requests\Auth;

use App\Models\User;
use App\Modules\Identity\Services\EmailTwoFactorCodeService;
use Illuminate\Contracts\Validation\ValidationRule;
use Laravel\Fortify\Http\Requests\TwoFactorLoginRequest;

class EmailTwoFactorLoginRequest extends TwoFactorLoginRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'code' => ['nullable', 'string'],
        ];
    }

    /**
     * Determine if the request has a valid 8-digit email verification code.
     */
    public function hasValidCode(): bool
    {
        $user = $this->challengedUser();

        if (! $user instanceof User || ! is_string($this->code) || $this->code === '') {
            return false;
        }

        $verified = app(EmailTwoFactorCodeService::class)->verifyForUser(
            $user,
            $this->code,
            EmailTwoFactorCodeService::PURPOSE_CHALLENGE,
        );

        if ($verified) {
            $this->session()->forget('login.id');
        }

        return $verified;
    }

    /**
     * Disable emergency recovery codes because 2FA uses email verification codes exclusively.
     */
    public function validRecoveryCode(): ?string
    {
        return null;
    }
}
