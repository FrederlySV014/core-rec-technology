<?php

use App\Models\User;
use App\Modules\Access\Models\PlatformRole;
use App\Modules\Identity\Models\TwoFactorEmailCode;
use App\Modules\Identity\Notifications\TwoFactorVerificationCodeNotification;
use App\Modules\Identity\Services\EmailTwoFactorCodeService;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Fortify\Features;

test('security page is displayed', function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

    Features::twoFactorAuthentication([
        'confirm' => true,
        'confirmPassword' => true,
    ]);

    $user = User::factory()->create();

    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->get(route('security.edit'))
        ->assertInertia(fn (Assert $page) => $page
            ->component('settings/security')
            ->where('canManageTwoFactor', true)
            ->where('twoFactorEnabled', false)
            ->where('twoFactorPendingConfirmation', false),
        );
});

test('security page requires password confirmation when enabled', function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

    $user = User::factory()->create();

    Features::twoFactorAuthentication([
        'confirm' => true,
        'confirmPassword' => true,
    ]);

    $response = $this->actingAs($user)
        ->get(route('security.edit'));

    $response->assertRedirect(route('password.confirm'));
});

test('security page renders without two factor when feature is disabled', function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

    config(['fortify.features' => []]);

    $user = User::factory()->create();

    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->get(route('security.edit'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('settings/security')
            ->where('canManageTwoFactor', false)
            ->missing('twoFactorEnabled')
            ->missing('requiresConfirmation'),
        );
});

test('password can be updated', function () {
    $user = User::factory()->create();

    $response = $this
        ->actingAs($user)
        ->from(route('security.edit'))
        ->put(route('user-password.update'), [
            'current_password' => 'password',
            'password' => 'new-password',
            'password_confirmation' => 'new-password',
        ]);

    $response
        ->assertSessionHasNoErrors()
        ->assertRedirect(route('security.edit'));

    expect(Hash::check('new-password', $user->refresh()->password))->toBeTrue();
});

test('correct password must be provided to update password', function () {
    $user = User::factory()->create();

    $response = $this
        ->actingAs($user)
        ->from(route('security.edit'))
        ->put(route('user-password.update'), [
            'current_password' => 'wrong-password',
            'password' => 'new-password',
            'password_confirmation' => 'new-password',
        ]);

    $response
        ->assertSessionHasErrors('current_password')
        ->assertRedirect(route('security.edit'));
});

test('enabling two factor sends an 8-digit email code and confirmation activates 2fa', function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

    Features::twoFactorAuthentication([
        'confirm' => true,
        'confirmPassword' => true,
    ]);

    Notification::fake();

    $user = User::factory()->create();

    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->from(route('security.edit'))
        ->post(route('two-factor.enable'))
        ->assertSessionHasNoErrors();

    $user->refresh();
    expect($user->two_factor_secret)->not->toBeNull();
    expect($user->two_factor_recovery_codes)->toBeNull();
    expect($user->two_factor_confirmed_at)->toBeNull();

    $setupCode = null;
    Notification::assertSentTo(
        $user,
        TwoFactorVerificationCodeNotification::class,
        function (TwoFactorVerificationCodeNotification $notification) use (&$setupCode): bool {
            $setupCode = $notification->code;

            return $notification->purpose === EmailTwoFactorCodeService::PURPOSE_SETUP
                && preg_match('/^\d{8}$/', $notification->code) === 1;
        }
    );

    expect($setupCode)->not->toBeNull();

    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->from(route('security.edit'))
        ->post(route('two-factor.confirm'), [
            'code' => $setupCode,
        ])
        ->assertSessionHasNoErrors();

    $user->refresh();
    expect($user->two_factor_confirmed_at)->not->toBeNull();
    expect(session('auth.2fa_passed'))->toBeTrue();
    expect(TwoFactorEmailCode::where('user_id', $user->id)->exists())->toBeFalse();
});

test('confirming two factor setup fails with invalid or 6-digit code', function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

    Features::twoFactorAuthentication([
        'confirm' => true,
        'confirmPassword' => true,
    ]);

    Notification::fake();

    $user = User::factory()->create();

    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->post(route('two-factor.enable'));

    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->from(route('security.edit'))
        ->post(route('two-factor.confirm'), [
            'code' => '123456',
        ])
        ->assertSessionHasErrors('code', null, 'confirmTwoFactorAuthentication');

    expect($user->refresh()->two_factor_confirmed_at)->toBeNull();
});

test('setup verification code can be resent after cooldown while preserving pending setup', function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

    Features::twoFactorAuthentication([
        'confirm' => true,
        'confirmPassword' => true,
    ]);

    Notification::fake();

    $user = User::factory()->create();

    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->post(route('two-factor.enable'));

    $firstCode = null;
    Notification::assertSentTo(
        $user,
        TwoFactorVerificationCodeNotification::class,
        function (TwoFactorVerificationCodeNotification $notification) use (&$firstCode): bool {
            $firstCode = $notification->code;

            return true;
        }
    );

    // Reloading settings keeps pending confirmation active
    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->get(route('security.edit'))
        ->assertInertia(fn (Assert $page) => $page
            ->where('twoFactorEnabled', false)
            ->where('twoFactorPendingConfirmation', true),
        );

    // Immediate resend hits 60s cooldown
    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->from(route('security.edit'))
        ->post(route('two-factor.resend'))
        ->assertSessionHasErrors('code', null, 'confirmTwoFactorAuthentication');

    $this->travel(EmailTwoFactorCodeService::RESEND_COOLDOWN_SECONDS + 1)->seconds();

    Notification::fake();

    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->from(route('security.edit'))
        ->post(route('two-factor.resend'))
        ->assertSessionHasNoErrors();

    $secondCode = null;
    Notification::assertSentTo(
        $user,
        TwoFactorVerificationCodeNotification::class,
        function (TwoFactorVerificationCodeNotification $notification) use (&$secondCode): bool {
            $secondCode = $notification->code;

            return $notification->purpose === EmailTwoFactorCodeService::PURPOSE_SETUP
                && preg_match('/^\d{8}$/', $notification->code) === 1;
        }
    );

    expect($secondCode)->not->toBeNull();

    // First setup code is invalidated by resend
    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->post(route('two-factor.confirm'), ['code' => $firstCode])
        ->assertSessionHasErrors('code', null, 'confirmTwoFactorAuthentication');

    // Second setup code confirms 2FA
    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->post(route('two-factor.confirm'), ['code' => $secondCode])
        ->assertSessionHasNoErrors();

    expect($user->refresh()->two_factor_confirmed_at)->not->toBeNull();
});

test('disabling two factor clears email codes for standard users and blocks privileged users', function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

    Features::twoFactorAuthentication([
        'confirm' => true,
        'confirmPassword' => true,
    ]);

    Notification::fake();

    $standardUser = User::factory()->withTwoFactor()->create();
    app(EmailTwoFactorCodeService::class)->issue($standardUser, EmailTwoFactorCodeService::PURPOSE_CHALLENGE);

    expect(TwoFactorEmailCode::where('user_id', $standardUser->id)->exists())->toBeTrue();

    $this->actingAs($standardUser)
        ->withSession(['auth.password_confirmed_at' => time(), 'auth.2fa_passed' => true])
        ->from(route('security.edit'))
        ->delete(route('two-factor.disable'))
        ->assertSessionHasNoErrors();

    $standardUser->refresh();
    expect($standardUser->two_factor_secret)->toBeNull();
    expect($standardUser->two_factor_confirmed_at)->toBeNull();
    expect(TwoFactorEmailCode::where('user_id', $standardUser->id)->exists())->toBeFalse();

    // Privileged platform user must not be allowed to disable 2FA
    $platformRole = PlatformRole::firstOrCreate(
        ['slug' => 'security_test_admin'],
        ['name' => 'Security Test Admin', 'is_system' => false]
    );
    $privilegedUser = User::factory()->withTwoFactor()->create();
    $privilegedUser->platformRoles()->attach($platformRole->id, ['assigned_at' => now()]);

    $this->actingAs($privilegedUser)
        ->withSession(['auth.password_confirmed_at' => time(), 'auth.2fa_passed' => true])
        ->from(route('security.edit'))
        ->delete(route('two-factor.disable'))
        ->assertSessionHasErrors('two_factor');

    expect($privilegedUser->refresh()->two_factor_confirmed_at)->not->toBeNull();
});

test('obsolete totp and recovery code endpoints return not found', function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

    $user = User::factory()->withTwoFactor()->create();

    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->get(route('two-factor.qr-code'))
        ->assertNotFound();

    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->get(route('two-factor.secret-key'))
        ->assertNotFound();

    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->get(route('two-factor.recovery-codes'))
        ->assertNotFound();

    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->post(route('two-factor.regenerate-recovery-codes'))
        ->assertNotFound();
});
