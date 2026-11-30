<?php

namespace App\Http\Requests\Settings;

use App\Models\User;
use App\Modules\Identity\Services\EmailTwoFactorCodeService;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Laravel\Fortify\InteractsWithTwoFactorState;

class TwoFactorAuthenticationRequest extends FormRequest
{
    use InteractsWithTwoFactorState;

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [];
    }

    /**
     * Keep unconfirmed 2FA setup intact while an active email verification code exists.
     */
    protected function neverFinishedConfirmingTwoFactorAuthentication(int $currentTime): bool
    {
        $user = $this->user();

        if (
            $user instanceof User
            && (
                $this->session()->pull('two_factor_setup_resent', false)
                || app(EmailTwoFactorCodeService::class)->hasActiveCode($user, EmailTwoFactorCodeService::PURPOSE_SETUP)
            )
        ) {
            return false;
        }

        return ! $this->session()->hasOldInput('code')
            && is_null($user?->two_factor_confirmed_at)
            && $this->session()->get('two_factor_confirming_at', 0) != $currentTime;
    }
}
