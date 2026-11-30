<?php

namespace App\Modules\Audit\Listeners;

use App\Models\User;
use App\Modules\Audit\Models\CentralAuditLog;
use Illuminate\Auth\Events\Failed;
use Illuminate\Auth\Events\Lockout;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Events\Logout;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Auth\Events\Verified;
use Illuminate\Events\Dispatcher;
use Laravel\Fortify\Events\RecoveryCodeReplaced;
use Laravel\Fortify\Events\TwoFactorAuthenticationConfirmed;
use Laravel\Fortify\Events\TwoFactorAuthenticationDisabled;
use Laravel\Fortify\Events\TwoFactorAuthenticationFailed;

class AuthenticationAuditSubscriber
{
    /**
     * Handle user login.
     */
    public function handleLogin(Login $event): void
    {
        $user = $event->user;

        CentralAuditLog::create([
            'user_id' => $user instanceof User ? $user->id : null,
            'action' => 'auth.login',
            'auditable_type' => $user instanceof User ? $user->getMorphClass() : null,
            'auditable_id' => $user instanceof User ? (string) $user->id : null,
            'ip_address' => request()->ip(),
            'user_agent' => request()->userAgent(),
            'new_values' => [
                'guard' => $event->guard,
            ],
            'created_at' => now(),
        ]);
    }

    /**
     * Handle user logout.
     */
    public function handleLogout(Logout $event): void
    {
        $user = $event->user;

        CentralAuditLog::create([
            'user_id' => $user instanceof User ? $user->id : null,
            'action' => 'auth.logout',
            'auditable_type' => $user instanceof User ? $user->getMorphClass() : null,
            'auditable_id' => $user instanceof User ? (string) $user->id : null,
            'ip_address' => request()->ip(),
            'user_agent' => request()->userAgent(),
            'new_values' => [
                'guard' => $event->guard,
            ],
            'created_at' => now(),
        ]);
    }

    /**
     * Handle failed login attempt.
     */
    public function handleFailed(Failed $event): void
    {
        $user = $event->user;
        $email = isset($event->credentials['email']) ? (string) $event->credentials['email'] : null;

        if ($user === null && $email !== null) {
            $user = User::whereRaw('LOWER(email) = ?', [strtolower($email)])->first();
        }

        CentralAuditLog::create([
            'user_id' => $user instanceof User ? $user->id : null,
            'action' => 'auth.failed_login',
            'auditable_type' => $user instanceof User ? $user->getMorphClass() : null,
            'auditable_id' => $user instanceof User ? (string) $user->id : null,
            'ip_address' => request()->ip(),
            'user_agent' => request()->userAgent(),
            'old_values' => [
                'attempted_email' => $email,
            ],
            'created_at' => now(),
        ]);
    }

    /**
     * Handle password reset.
     */
    public function handlePasswordReset(PasswordReset $event): void
    {
        $user = $event->user;

        CentralAuditLog::create([
            'user_id' => $user instanceof User ? $user->id : null,
            'action' => 'auth.password_reset',
            'auditable_type' => $user instanceof User ? $user->getMorphClass() : null,
            'auditable_id' => $user instanceof User ? (string) $user->id : null,
            'ip_address' => request()->ip(),
            'user_agent' => request()->userAgent(),
            'created_at' => now(),
        ]);
    }

    /**
     * Handle 2FA confirmed.
     */
    public function handleTwoFactorConfirmed(TwoFactorAuthenticationConfirmed $event): void
    {
        $user = $event->user;

        CentralAuditLog::create([
            'user_id' => $user->id,
            'action' => 'auth.2fa_confirmed',
            'auditable_type' => $user->getMorphClass(),
            'auditable_id' => (string) $user->id,
            'ip_address' => request()->ip(),
            'user_agent' => request()->userAgent(),
            'created_at' => now(),
        ]);
    }

    /**
     * Handle 2FA disabled.
     */
    public function handleTwoFactorDisabled(TwoFactorAuthenticationDisabled $event): void
    {
        $user = $event->user;

        CentralAuditLog::create([
            'user_id' => $user->id,
            'action' => 'auth.2fa_disabled',
            'auditable_type' => $user->getMorphClass(),
            'auditable_id' => (string) $user->id,
            'ip_address' => request()->ip(),
            'user_agent' => request()->userAgent(),
            'new_values' => [
                'two_factor_enabled' => false,
            ],
            'created_at' => now(),
        ]);
    }

    /**
     * Handle failed 2FA challenge verification.
     */
    public function handleTwoFactorFailed(TwoFactorAuthenticationFailed $event): void
    {
        $user = $event->user;

        CentralAuditLog::create([
            'user_id' => $user->id,
            'action' => 'auth.2fa_failed',
            'auditable_type' => $user->getMorphClass(),
            'auditable_id' => (string) $user->id,
            'ip_address' => request()->ip(),
            'user_agent' => request()->userAgent(),
            'new_values' => [
                'reason' => 'invalid_two_factor_challenge',
            ],
            'created_at' => now(),
        ]);
    }

    /**
     * Handle consumption of a one-time 2FA recovery code without logging the secret code.
     */
    public function handleRecoveryCodeReplaced(RecoveryCodeReplaced $event): void
    {
        $user = $event->user;

        CentralAuditLog::create([
            'user_id' => $user instanceof User ? $user->id : null,
            'action' => 'auth.2fa_recovery_code_used',
            'auditable_type' => $user instanceof User ? $user->getMorphClass() : null,
            'auditable_id' => $user instanceof User ? (string) $user->id : null,
            'ip_address' => request()->ip(),
            'user_agent' => request()->userAgent(),
            'new_values' => [
                'used_backup_code' => true,
            ],
            'created_at' => now(),
        ]);
    }

    /**
     * Handle brute-force authentication lockout events.
     */
    public function handleLockout(Lockout $event): void
    {
        $rawEmail = $event->request->input('email');
        $email = is_string($rawEmail) && trim($rawEmail) !== '' ? strtolower(trim($rawEmail)) : null;

        $user = $email !== null
            ? User::whereRaw('LOWER(email) = ?', [$email])->first()
            : null;

        CentralAuditLog::create([
            'user_id' => $user instanceof User ? $user->id : null,
            'action' => 'auth.lockout',
            'auditable_type' => $user instanceof User ? $user->getMorphClass() : null,
            'auditable_id' => $user instanceof User ? (string) $user->id : null,
            'ip_address' => $event->request->ip(),
            'user_agent' => $event->request->userAgent(),
            'new_values' => [
                'attempted_email' => $email,
            ],
            'created_at' => now(),
        ]);
    }

    /**
     * Handle email verification completion.
     */
    public function handleVerified(Verified $event): void
    {
        $user = $event->user;

        CentralAuditLog::create([
            'user_id' => $user instanceof User ? $user->id : null,
            'action' => 'auth.email_verified',
            'auditable_type' => $user instanceof User ? $user->getMorphClass() : null,
            'auditable_id' => $user instanceof User ? (string) $user->id : null,
            'ip_address' => request()->ip(),
            'user_agent' => request()->userAgent(),
            'new_values' => [
                'verified' => true,
            ],
            'created_at' => now(),
        ]);
    }

    /**
     * Register the listeners for the subscriber.
     *
     * @return array<class-string, string>
     */
    public function subscribe(Dispatcher $events): array
    {
        return [
            Login::class => 'handleLogin',
            Logout::class => 'handleLogout',
            Failed::class => 'handleFailed',
            PasswordReset::class => 'handlePasswordReset',
            TwoFactorAuthenticationConfirmed::class => 'handleTwoFactorConfirmed',
            TwoFactorAuthenticationDisabled::class => 'handleTwoFactorDisabled',
            TwoFactorAuthenticationFailed::class => 'handleTwoFactorFailed',
            RecoveryCodeReplaced::class => 'handleRecoveryCodeReplaced',
            Lockout::class => 'handleLockout',
            Verified::class => 'handleVerified',
        ];
    }
}
