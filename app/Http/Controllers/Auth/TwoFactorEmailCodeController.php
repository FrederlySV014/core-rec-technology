<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Identity\Services\EmailTwoFactorCodeService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;

class TwoFactorEmailCodeController extends Controller
{
    /**
     * Re-send an 8-digit login verification code to the user undergoing a 2FA challenge.
     */
    public function resendChallenge(Request $request, EmailTwoFactorCodeService $codeService): RedirectResponse
    {
        $challengedId = $request->session()->get('login.id');
        $user = $challengedId !== null ? User::find($challengedId) : null;

        if (! $user instanceof User || ! $user->hasEnabledTwoFactorAuthentication() || $user->two_factor_confirmed_at === null) {
            return redirect()->route('login');
        }

        $remainingSeconds = $codeService->secondsUntilCanResend($user);

        if ($remainingSeconds > 0) {
            return back()->withErrors([
                'code' => "Espera {$remainingSeconds} segundos antes de solicitar un nuevo código.",
            ]);
        }

        $codeService->issue($user, EmailTwoFactorCodeService::PURPOSE_CHALLENGE);

        return back()->with('status', 'Hemos enviado un nuevo código de 8 dígitos a tu correo electrónico.');
    }

    /**
     * Re-send an 8-digit setup confirmation code for the authenticated user.
     */
    public function resendSetup(Request $request, EmailTwoFactorCodeService $codeService): RedirectResponse
    {
        $user = $request->user();

        if (! $user instanceof User || $user->two_factor_secret === null || $user->two_factor_confirmed_at !== null) {
            return back()->withErrors([
                'code' => 'No hay una activación de verificación en dos pasos pendiente de confirmar.',
            ], 'confirmTwoFactorAuthentication');
        }

        $remainingSeconds = $codeService->secondsUntilCanResend($user);

        if ($remainingSeconds > 0) {
            return back()->withErrors([
                'code' => "Espera {$remainingSeconds} segundos antes de solicitar un nuevo código.",
            ], 'confirmTwoFactorAuthentication');
        }

        $codeService->issue($user, EmailTwoFactorCodeService::PURPOSE_SETUP);
        $request->session()->flash('two_factor_setup_resent', true);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Hemos enviado un nuevo código de 8 dígitos a tu correo electrónico.',
        ]);

        return back();
    }
}
