<?php

use App\Models\User;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Identity\Models\TwoFactorEmailCode;
use App\Modules\Identity\Notifications\TwoFactorVerificationCodeNotification;
use App\Modules\Identity\Services\EmailTwoFactorCodeService;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Fortify\Features;

beforeEach(function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

    Features::twoFactorAuthentication([
        'confirm' => true,
        'confirmPassword' => true,
    ]);
});

test('two factor challenge redirects to login when not authenticated', function () {
    $response = $this->get(route('two-factor.login'));

    $response->assertRedirect(route('login'));
});

test('two factor challenge can be rendered with masked email', function () {
    Notification::fake();

    $user = User::factory()->withTwoFactor()->create([
        'email' => 'juan.perez@rec-technology.com',
    ]);

    $this->post(route('login'), [
        'email' => $user->email,
        'password' => 'password',
    ]);

    $this->get(route('two-factor.login'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('auth/two-factor-challenge')
            ->where('email', 'ju***@rec-technology.com')
            ->where('cooldownSeconds', fn (int $seconds) => $seconds > 0 && $seconds <= 60),
        );
});

test('login sends an 8-digit email verification code and valid code authenticates user', function () {
    Notification::fake();

    $user = User::factory()->withTwoFactor()->create();

    $this->post(route('login'), [
        'email' => $user->email,
        'password' => 'password',
    ])->assertRedirect(route('two-factor.login'));

    $this->assertGuest();

    $sentCode = null;
    Notification::assertSentTo(
        $user,
        TwoFactorVerificationCodeNotification::class,
        function (TwoFactorVerificationCodeNotification $notification) use (&$sentCode): bool {
            $sentCode = $notification->code;

            return $notification->purpose === EmailTwoFactorCodeService::PURPOSE_CHALLENGE
                && preg_match('/^\d{8}$/', $notification->code) === 1;
        }
    );

    expect($sentCode)->not->toBeNull();

    $response = $this->post(route('two-factor.login.store'), [
        'code' => $sentCode,
    ]);

    $response->assertRedirect(route('dashboard', absolute: false));
    $this->assertAuthenticatedAs($user);
    expect(session('auth.2fa_passed'))->toBeTrue();
    expect(TwoFactorEmailCode::where('user_id', $user->id)->exists())->toBeFalse();
});

test('consumed 8-digit challenge code cannot be reused', function () {
    Notification::fake();

    $user = User::factory()->withTwoFactor()->create();

    $this->post(route('login'), [
        'email' => $user->email,
        'password' => 'password',
    ]);

    $firstCode = null;
    Notification::assertSentTo(
        $user,
        TwoFactorVerificationCodeNotification::class,
        function (TwoFactorVerificationCodeNotification $notification) use (&$firstCode): bool {
            $firstCode = $notification->code;

            return true;
        }
    );

    $this->post(route('two-factor.login.store'), ['code' => $firstCode])
        ->assertRedirect(route('dashboard', absolute: false));

    $this->post(route('logout'));
    $this->assertGuest();

    Notification::fake();

    $this->post(route('login'), [
        'email' => $user->email,
        'password' => 'password',
    ])->assertRedirect(route('two-factor.login'));

    $this->post(route('two-factor.login.store'), [
        'code' => $firstCode,
    ])->assertSessionHasErrors('code');

    $this->assertGuest();
});

test('expired 8-digit challenge code is rejected', function () {
    Notification::fake();

    $user = User::factory()->withTwoFactor()->create();

    $this->post(route('login'), [
        'email' => $user->email,
        'password' => 'password',
    ]);

    $sentCode = null;
    Notification::assertSentTo(
        $user,
        TwoFactorVerificationCodeNotification::class,
        function (TwoFactorVerificationCodeNotification $notification) use (&$sentCode): bool {
            $sentCode = $notification->code;

            return true;
        }
    );

    $this->travel(EmailTwoFactorCodeService::EXPIRATION_MINUTES + 1)->minutes();

    $this->post(route('two-factor.login.store'), [
        'code' => $sentCode,
    ])
        ->assertRedirect(route('two-factor.login'))
        ->assertSessionHasErrors('code');

    $this->assertGuest();
});

test('invalid or 6-digit code is rejected and logged in audit trail', function () {
    Notification::fake();

    $user = User::factory()->withTwoFactor()->create();

    $this->post(route('login'), [
        'email' => $user->email,
        'password' => 'password',
    ]);

    $this->post(route('two-factor.login.store'), [
        'code' => '123456',
    ])
        ->assertRedirect(route('two-factor.login'))
        ->assertSessionHasErrors('code');

    $this->assertGuest();

    $auditLog = CentralAuditLog::query()
        ->where('user_id', $user->id)
        ->where('action', 'auth.2fa_failed')
        ->latest('id')
        ->first();

    expect($auditLog)->not->toBeNull();
});

test('recovery codes are rejected during two factor challenge', function () {
    Notification::fake();

    $user = User::factory()->create([
        'two_factor_secret' => encrypt(bin2hex(random_bytes(32))),
        'two_factor_recovery_codes' => encrypt(json_encode(['legacy-recovery-code'])),
        'two_factor_confirmed_at' => now(),
    ]);

    $this->post(route('login'), [
        'email' => $user->email,
        'password' => 'password',
    ]);

    $this->post(route('two-factor.login.store'), [
        'recovery_code' => 'legacy-recovery-code',
    ])
        ->assertRedirect(route('two-factor.login'))
        ->assertSessionHasErrors('code');

    $this->assertGuest();
});

test('challenge code resend enforces cooldown and invalidates previous code', function () {
    Notification::fake();

    $user = User::factory()->withTwoFactor()->create();

    $this->post(route('login'), [
        'email' => $user->email,
        'password' => 'password',
    ]);

    $firstCode = null;
    Notification::assertSentTo(
        $user,
        TwoFactorVerificationCodeNotification::class,
        function (TwoFactorVerificationCodeNotification $notification) use (&$firstCode): bool {
            $firstCode = $notification->code;

            return true;
        }
    );

    // Cooldown should reject immediate resend
    $this->from(route('two-factor.login'))
        ->post(route('two-factor.login.resend'))
        ->assertRedirect(route('two-factor.login'))
        ->assertSessionHasErrors('code');

    $this->travel(EmailTwoFactorCodeService::RESEND_COOLDOWN_SECONDS + 1)->seconds();

    Notification::fake();

    $this->from(route('two-factor.login'))
        ->post(route('two-factor.login.resend'))
        ->assertRedirect(route('two-factor.login'))
        ->assertSessionHasNoErrors()
        ->assertSessionHas('status');

    $secondCode = null;
    Notification::assertSentTo(
        $user,
        TwoFactorVerificationCodeNotification::class,
        function (TwoFactorVerificationCodeNotification $notification) use (&$secondCode): bool {
            $secondCode = $notification->code;

            return $notification->purpose === EmailTwoFactorCodeService::PURPOSE_CHALLENGE
                && preg_match('/^\d{8}$/', $notification->code) === 1;
        }
    );

    expect($secondCode)->not->toBeNull();

    // Previous code must no longer work
    $this->post(route('two-factor.login.store'), ['code' => $firstCode])
        ->assertSessionHasErrors('code');
    $this->assertGuest();

    // Newly issued 8-digit code must authenticate
    $this->post(route('two-factor.login.store'), ['code' => $secondCode])
        ->assertRedirect(route('dashboard', absolute: false));
    $this->assertAuthenticatedAs($user);
});
