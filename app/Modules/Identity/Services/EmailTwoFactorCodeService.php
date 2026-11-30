<?php

namespace App\Modules\Identity\Services;

use App\Models\User;
use App\Modules\Identity\Models\TwoFactorEmailCode;
use App\Modules\Identity\Notifications\TwoFactorVerificationCodeNotification;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Fortify\Fortify;

class EmailTwoFactorCodeService
{
    public const int CODE_LENGTH = 8;

    public const int EXPIRATION_MINUTES = 10;

    public const int RESEND_COOLDOWN_SECONDS = 60;

    public const string PURPOSE_SETUP = 'setup';

    public const string PURPOSE_CHALLENGE = 'challenge';

    /**
     * Generate a cryptographically random 8-digit numeric verification code.
     */
    public function generateCode(): string
    {
        return str_pad((string) random_int(0, 99_999_999), self::CODE_LENGTH, '0', STR_PAD_LEFT);
    }

    /**
     * Issue a new single-use 8-digit verification code and send it via email.
     */
    public function issue(User $user, string $purpose = self::PURPOSE_CHALLENGE): string
    {
        $decryptedSecret = $this->resolveDecryptedSecret($user);
        $code = $this->generateCode();
        $now = now();
        $expiresAt = $now->copy()->addMinutes(self::EXPIRATION_MINUTES);

        TwoFactorEmailCode::updateOrCreate(
            ['user_id' => $user->id],
            [
                'secret_hash' => $this->hash($decryptedSecret),
                'purpose' => $purpose,
                'code_hash' => $this->hash($code),
                'expires_at' => $expiresAt,
                'sent_at' => $now,
            ]
        );

        $user->notify(new TwoFactorVerificationCodeNotification(
            code: $code,
            purpose: $purpose,
            expiresAt: $expiresAt,
            expirationMinutes: self::EXPIRATION_MINUTES,
        ));

        return $code;
    }

    /**
     * Issue a fresh verification code only if the user has no active unexpired code for the given purpose.
     */
    public function issueIfMissingOrExpired(User $user, string $purpose = self::PURPOSE_CHALLENGE): void
    {
        if (! $this->hasActiveCode($user, $purpose)) {
            $this->issue($user, $purpose);
        }
    }

    /**
     * Determine whether the user has an active unexpired email verification code.
     */
    public function hasActiveCode(User $user, ?string $purpose = null): bool
    {
        $query = TwoFactorEmailCode::query()
            ->where('user_id', $user->id)
            ->where('expires_at', '>', now());

        if ($purpose !== null) {
            $query->where('purpose', $purpose);
        }

        return $query->exists();
    }

    /**
     * Return remaining cooldown seconds before a new verification code may be sent.
     */
    public function secondsUntilCanResend(User $user): int
    {
        $record = TwoFactorEmailCode::query()
            ->where('user_id', $user->id)
            ->first(['sent_at']);

        if ($record === null) {
            return 0;
        }

        $unlockAt = $record->sent_at->copy()->addSeconds(self::RESEND_COOLDOWN_SECONDS);

        if (! $unlockAt->isFuture()) {
            return 0;
        }

        return max(0, (int) ceil(now()->diffInSeconds($unlockAt, false)));
    }

    /**
     * Verify and atomically consume an 8-digit verification code for a specific user.
     */
    public function verifyForUser(User $user, string $code, ?string $expectedPurpose = null): bool
    {
        $normalized = trim($code);

        if (preg_match('/^\d{8}$/', $normalized) !== 1) {
            return false;
        }

        $codeHash = $this->hash($normalized);

        return DB::connection('central')->transaction(function () use ($user, $expectedPurpose, $codeHash): bool {
            $record = TwoFactorEmailCode::query()
                ->where('user_id', $user->id)
                ->lockForUpdate()
                ->first();

            if ($record === null) {
                return false;
            }

            if ($record->isExpired()) {
                $record->delete();

                return false;
            }

            if ($expectedPurpose !== null && $record->purpose !== $expectedPurpose) {
                return false;
            }

            if (! hash_equals($record->code_hash, $codeHash)) {
                return false;
            }

            $record->delete();

            return true;
        });
    }

    /**
     * Verify and atomically consume an 8-digit verification code matching a decrypted 2FA token.
     */
    public function verifyBySecret(string $decryptedSecret, string $code): bool
    {
        $normalized = trim($code);

        if (preg_match('/^\d{8}$/', $normalized) !== 1) {
            return false;
        }

        $secretHash = $this->hash($decryptedSecret);
        $codeHash = $this->hash($normalized);

        return DB::connection('central')->transaction(function () use ($secretHash, $codeHash): bool {
            $records = TwoFactorEmailCode::query()
                ->where('secret_hash', $secretHash)
                ->lockForUpdate()
                ->get();

            foreach ($records as $record) {
                if ($record->isExpired()) {
                    $record->delete();

                    continue;
                }

                if (hash_equals($record->code_hash, $codeHash)) {
                    $record->delete();

                    return true;
                }
            }

            return false;
        });
    }

    /**
     * Remove any pending verification codes associated with the user.
     */
    public function clearForUser(User $user): void
    {
        TwoFactorEmailCode::query()
            ->where('user_id', $user->id)
            ->delete();
    }

    /**
     * Mask an email address for safe UI display (e.g. ju***@rec.com).
     */
    public function maskEmail(string $email): string
    {
        $parts = explode('@', $email, 2);

        if (count($parts) !== 2) {
            return $email;
        }

        [$local, $domain] = $parts;
        $length = Str::length($local);

        if ($length <= 1) {
            return $local.'***@'.$domain;
        }

        $visibleLength = $length <= 3 ? 1 : 2;

        return Str::substr($local, 0, $visibleLength).'***@'.$domain;
    }

    /**
     * Decrypt the user's two-factor token or generate and persist one if absent.
     */
    private function resolveDecryptedSecret(User $user): string
    {
        if (! empty($user->two_factor_secret)) {
            return (string) Fortify::currentEncrypter()->decrypt($user->two_factor_secret);
        }

        $secret = bin2hex(random_bytes(32));

        $user->forceFill([
            'two_factor_secret' => Fortify::currentEncrypter()->encrypt($secret),
            'two_factor_recovery_codes' => null,
        ])->save();

        return $secret;
    }

    /**
     * Compute a keyed HMAC-SHA256 digest using the application key.
     */
    private function hash(string $value): string
    {
        return hash_hmac('sha256', $value, (string) config('app.key'));
    }
}
