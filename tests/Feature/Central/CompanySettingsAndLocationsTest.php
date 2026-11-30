<?php

use App\Models\User;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\Permission;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Models\CompanyLocation;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Enums\UserStatus;
use App\Modules\Identity\Models\Membership;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use Database\Seeders\CentralDatabaseSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

beforeEach(function () {
    $this->seed(CentralDatabaseSeeder::class);
});

function createSettingsTestUser(array $attributes = []): User
{
    return User::factory()->create(array_merge([
        'status' => UserStatus::Active,
        'email_verified_at' => now(),
        'two_factor_secret' => encrypt('secret'),
        'two_factor_confirmed_at' => now(),
    ], $attributes));
}

function setupCompanyForSettings(
    string $slug,
    int $maxBranches = 2,
    bool $inGracePeriod = false
): array {
    $company = Company::create([
        'legal_name' => "Empresa {$slug} S.A.C.",
        'trade_name' => "Comercial {$slug}",
        'country_code' => 'PE',
        'tax_id_type' => 'RUC',
        'tax_id' => '20'.str_pad((string) rand(10000000, 99999999), 9, '0', STR_PAD_LEFT),
        'slug' => $slug,
        'contact_email' => "contacto@{$slug}.test",
        'administrative_status' => CompanyStatus::Active,
    ]);

    $license = License::create([
        'company_id' => $company->id,
        'license_key' => 'LIC-'.Str::upper(Str::random(10)),
        'plan_name' => 'Plan Empresarial',
        'administrative_status' => LicenseAdministrativeStatus::Active,
        'starts_at' => now()->subDays(20),
        'expires_at' => $inGracePeriod ? now()->subDays(2) : now()->addDays(60),
        'grace_period_days' => 10,
        'max_users' => 10,
        'max_branches' => $maxBranches,
    ]);

    $coreModule = Module::firstOrCreate(['slug' => 'core_commercial'], ['name' => 'Núcleo Comercial', 'is_core' => true]);
    $license->modules()->sync([$coreModule->id]);

    $adminRole = CompanyRole::create([
        'company_id' => $company->id,
        'name' => 'Administrador',
        'slug' => 'admin_'.Str::random(4),
        'is_system' => true,
    ]);

    $viewerRole = CompanyRole::create([
        'company_id' => $company->id,
        'name' => 'Solo Vista',
        'slug' => 'viewer_'.Str::random(4),
        'is_system' => false,
    ]);

    $viewPerm = Permission::where('slug', 'commercial.company.view')->firstOrFail();
    $updatePerm = Permission::where('slug', 'commercial.company.update')->firstOrFail();

    $adminRole->permissions()->sync([$viewPerm->id, $updatePerm->id]);
    $viewerRole->permissions()->sync([$viewPerm->id]);

    $adminUser = createSettingsTestUser();
    $adminMembership = Membership::create([
        'user_id' => $adminUser->id,
        'company_id' => $company->id,
        'status' => MembershipStatus::Active,
        'is_owner' => true,
    ]);
    $adminMembership->assignRole($adminRole);

    $viewerUser = createSettingsTestUser();
    $viewerMembership = Membership::create([
        'user_id' => $viewerUser->id,
        'company_id' => $company->id,
        'status' => MembershipStatus::Active,
        'is_owner' => false,
    ]);
    $viewerMembership->assignRole($viewerRole);

    return [
        'company' => $company,
        'license' => $license,
        'admin' => $adminUser,
        'viewer' => $viewerUser,
    ];
}

function twoFactorSession(): array
{
    return [
        'auth.2fa_passed' => true,
        'company_2fa_verified_at' => now()->timestamp,
    ];
}

describe('Company Operational Profile & Branches Management (ERP Module 1)', function () {
    test('authorized user can view settings page with locations and limits, while viewer cannot mutate', function () {
        $env = setupCompanyForSettings('acme-settings-1', 2);

        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->get("/app/{$env['company']->slug}/settings")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('company/settings/index')
                ->where('company.slug', $env['company']->slug)
                ->where('limits.max_branches', 2)
                ->where('limits.active_locations_count', 0)
                ->where('permissions.can_update', true)
            );

        $this->actingAs($env['viewer'])
            ->withSession(twoFactorSession())
            ->get("/app/{$env['company']->slug}/settings")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('permissions.can_update', false)
            );

        $this->actingAs($env['viewer'])
            ->withSession(twoFactorSession())
            ->post("/app/{$env['company']->slug}/settings/locations", [
                'name' => 'Sucursal No Autorizada',
                'address' => 'Av. Test 123',
            ])
            ->assertForbidden();
    });

    test('grace period enforces read-only mode blocking profile and location mutations while allowing view', function () {
        $env = setupCompanyForSettings('acme-grace-1', 2, inGracePeriod: true);

        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->get("/app/{$env['company']->slug}/settings")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('permissions.is_read_only', true)
                ->where('permissions.can_update', false)
            );

        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->post("/app/{$env['company']->slug}/settings/profile", [
                'trade_name' => 'Intento Bloqueado',
                'contact_email' => 'nuevo@acme.test',
            ])
            ->assertForbidden();

        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->post("/app/{$env['company']->slug}/settings/locations", [
                'name' => 'Sede Bloqueada',
                'address' => 'Av. Principal 100',
            ])
            ->assertForbidden();
    });

    test('authorized user can update commercial profile with logo and cover image without altering protected fiscal identity', function () {
        Storage::fake('public');
        $env = setupCompanyForSettings('acme-profile-1', 2);
        /** @var Company $company */
        $company = $env['company'];
        $originalTaxId = $company->tax_id;
        $originalLegalName = $company->legal_name;
        $originalSlug = $company->slug;

        $tinyPng = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', true) ?: '';

        $logo = UploadedFile::fake()->createWithContent('logo.png', $tinyPng);
        $cover = UploadedFile::fake()->createWithContent('cover.png', $tinyPng);

        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->post("/app/{$company->slug}/settings/profile", [
                'trade_name' => 'Andina Marca Comercial',
                'contact_email' => 'ventas@andina.pe',
                'contact_phone' => '+51 987 654 321',
                'website_url' => 'https://andina.pe',
                'economic_activity' => 'Comercio minorista especializado',
                'fiscal_address' => 'Av. Javier Prado 2000',
                'ubigeo' => '150131',
                'state_region' => 'Lima',
                'city_province' => 'Lima',
                'district' => 'San Isidro',
                'postal_code' => '15036',
                'logo' => $logo,
                'cover_image' => $cover,
                // Attempted tampering of immutable fiscal fields
                'legal_name' => 'Otra Razón Social Hack',
                'tax_id' => '20111111111',
                'slug' => 'hacked-slug',
            ])
            ->assertRedirect();

        $company->refresh();
        expect($company->trade_name)->toBe('Andina Marca Comercial');
        expect($company->contact_email)->toBe('ventas@andina.pe');
        expect($company->contact_phone)->toBe('+51 987 654 321');
        expect($company->website_url)->toBe('https://andina.pe');
        expect($company->legal_name)->toBe($originalLegalName);
        expect($company->tax_id)->toBe($originalTaxId);
        expect($company->slug)->toBe($originalSlug);
        expect($company->logo_path)->not->toBeNull();
        expect($company->cover_image_path)->not->toBeNull();

        Storage::disk('public')->assertExists($company->logo_path);
        Storage::disk('public')->assertExists($company->cover_image_path);

        $oldLogoPath = $company->logo_path;

        // Remove logo while preserving cover
        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->post("/app/{$company->slug}/settings/profile", [
                'trade_name' => 'Andina Marca Comercial',
                'contact_email' => 'ventas@andina.pe',
                'remove_logo' => true,
            ])
            ->assertRedirect();

        $company->refresh();
        expect($company->logo_path)->toBeNull();
        expect($company->cover_image_path)->not->toBeNull();
        Storage::disk('public')->assertMissing($oldLogoPath);

        expect(CentralAuditLog::where('company_id', $company->id)->where('action', 'company.profile_updated')->count())->toBe(2);
    });

    test('creates primary location automatically on first branch, enforces max_branches limit, and validates same-company manager', function () {
        $env = setupCompanyForSettings('acme-branches-1', maxBranches: 2);
        $otherEnv = setupCompanyForSettings('other-company-1', maxBranches: 2);
        /** @var Company $company */
        $company = $env['company'];

        // 1. Cross-company manager_user_id must fail validation
        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->post("/app/{$company->slug}/settings/locations", [
                'name' => 'Sede Norte',
                'address' => 'Av. Túpac Amaru 500',
                'manager_user_id' => $otherEnv['admin']->id,
            ])
            ->assertSessionHasErrors('manager_user_id');

        // 2. First location becomes primary + active + SUNAT 0000 automatically
        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->post("/app/{$company->slug}/settings/locations", [
                'name' => 'Casa Matriz Lima',
                'code' => 'MAT-01',
                'address' => 'Av. Larco 450',
                'district' => 'Miraflores',
                'city_province' => 'Lima',
                'state_region' => 'Lima',
                'phone' => '999888777',
                'email' => 'matriz@acme.pe',
                'manager_user_id' => $env['viewer']->id,
                'opening_hours' => 'Lun-Sáb 09:00 - 19:00',
                'latitude' => -12.1195,
                'longitude' => -77.0291,
                'is_primary' => false,
                'is_active' => false,
            ])
            ->assertRedirect();

        $first = CompanyLocation::where('company_id', $company->id)->firstOrFail();
        expect($first->is_primary)->toBeTrue();
        expect($first->is_active)->toBeTrue();
        expect($first->sunat_establishment_code)->toBe('0000');
        expect($first->phone)->toBe('+51 999 888 777');
        expect($first->manager_user_id)->toBe($env['viewer']->id);

        // 3. Second active branch succeeds (2 of 2)
        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->post("/app/{$company->slug}/settings/locations", [
                'name' => 'Sucursal Arequipa',
                'code' => 'AQP-01',
                'sunat_establishment_code' => '0001',
                'address' => 'Calle Mercaderes 220',
                'is_active' => true,
            ])
            ->assertRedirect();

        expect(CompanyLocation::where('company_id', $company->id)->where('is_active', true)->count())->toBe(2);

        // 4. Third active branch exceeds max_branches=2
        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->post("/app/{$company->slug}/settings/locations", [
                'name' => 'Sucursal Cusco',
                'address' => 'Av. El Sol 300',
                'is_active' => true,
            ])
            ->assertSessionHasErrors('name');

        // 5. Third branch created as inactive succeeds cleanly, and cannot be activated while limit is full
        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->post("/app/{$company->slug}/settings/locations", [
                'name' => 'Sucursal Cusco',
                'address' => 'Av. El Sol 300',
                'is_active' => false,
            ])
            ->assertRedirect();

        $cusco = CompanyLocation::where('company_id', $company->id)->where('name', 'Sucursal Cusco')->firstOrFail();
        expect($cusco->is_active)->toBeFalse();

        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->patch("/app/{$company->slug}/settings/locations/{$cusco->id}/toggle-status")
            ->assertSessionHasErrors('name');
    });

    test('supports promoting another branch as primary, prevents deactivating or deleting primary with siblings, and blocks cross-company IDOR', function () {
        $env = setupCompanyForSettings('acme-primary-1', maxBranches: 3);
        $otherEnv = setupCompanyForSettings('acme-other-idor', maxBranches: 2);
        /** @var Company $company */
        $company = $env['company'];

        $locA = CompanyLocation::create([
            'company_id' => $company->id,
            'name' => 'Sede A',
            'is_primary' => true,
            'is_active' => true,
            'address' => 'Dir A 100',
        ]);

        $locB = CompanyLocation::create([
            'company_id' => $company->id,
            'name' => 'Sede B',
            'is_primary' => false,
            'is_active' => true,
            'address' => 'Dir B 200',
        ]);

        $otherLoc = CompanyLocation::create([
            'company_id' => $otherEnv['company']->id,
            'name' => 'Sede Ajena',
            'is_primary' => true,
            'is_active' => true,
            'address' => 'Dir Ajena 999',
        ]);

        // Cannot deactivate primary location
        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->patch("/app/{$company->slug}/settings/locations/{$locA->id}/toggle-status")
            ->assertSessionHasErrors('is_active');

        // Cannot delete primary location while another branch exists
        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->delete("/app/{$company->slug}/settings/locations/{$locA->id}")
            ->assertSessionHasErrors('location');

        // Promote Sede B as primary
        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->post("/app/{$company->slug}/settings/locations/{$locB->id}/primary")
            ->assertRedirect();

        $locA->refresh();
        $locB->refresh();
        expect($locA->is_primary)->toBeFalse();
        expect($locB->is_primary)->toBeTrue();

        // Update Sede A details
        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->put("/app/{$company->slug}/settings/locations/{$locA->id}", [
                'name' => 'Sede A Renovada',
                'address' => 'Av. Renovada 555',
                'is_active' => true,
            ])
            ->assertRedirect();

        expect($locA->fresh()->name)->toBe('Sede A Renovada');

        // Now Sede A (non-primary) can be deactivated and deleted
        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->patch("/app/{$company->slug}/settings/locations/{$locA->id}/toggle-status")
            ->assertRedirect();
        expect($locA->fresh()->is_active)->toBeFalse();

        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->delete("/app/{$company->slug}/settings/locations/{$locA->id}")
            ->assertRedirect();
        expect(CompanyLocation::find($locA->id))->toBeNull();

        // Cross-company IDOR returns 404
        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->put("/app/{$company->slug}/settings/locations/{$otherLoc->id}", [
                'name' => 'Intento IDOR',
                'address' => 'Av. IDOR',
            ])
            ->assertNotFound();

        $this->actingAs($env['admin'])
            ->withSession(twoFactorSession())
            ->delete("/app/{$company->slug}/settings/locations/{$otherLoc->id}")
            ->assertNotFound();

        expect(CentralAuditLog::where('company_id', $company->id)->where('action', 'company.location_primary_changed')->exists())->toBeTrue();
        expect(CentralAuditLog::where('company_id', $company->id)->where('action', 'company.location_deleted')->exists())->toBeTrue();
    });

    test('company geocoding proxy endpoints return formatted suggestions for authorized company users', function () {
        $env = setupCompanyForSettings('acme-geo-1', maxBranches: 2);

        Http::fake([
            'nominatim.openstreetmap.org/search*' => Http::response([
                [
                    'display_name' => 'Avenida Larco 450, Miraflores, Lima, Perú',
                    'lat' => '-12.1195',
                    'lon' => '-77.0291',
                    'address' => [
                        'road' => 'Avenida Larco',
                        'house_number' => '450',
                        'suburb' => 'Miraflores',
                        'city' => 'Lima',
                        'state' => 'Lima',
                        'postcode' => '15074',
                        'country_code' => 'pe',
                    ],
                ],
            ], 200),
            'nominatim.openstreetmap.org/reverse*' => Http::response([
                'display_name' => 'Avenida Larco 450, Miraflores, Lima, Perú',
                'lat' => '-12.1195',
                'lon' => '-77.0291',
                'address' => [
                    'road' => 'Avenida Larco',
                    'house_number' => '450',
                    'suburb' => 'Miraflores',
                    'city' => 'Lima',
                    'state' => 'Lima',
                    'postcode' => '15074',
                    'country_code' => 'pe',
                ],
            ], 200),
        ]);

        $this->actingAs($env['viewer'])
            ->withSession(twoFactorSession())
            ->getJson("/app/{$env['company']->slug}/geocoding/search?q=Larco+450&country_code=PE")
            ->assertOk()
            ->assertJsonPath('results.0.address', 'Avenida Larco 450');

        $this->actingAs($env['viewer'])
            ->withSession(twoFactorSession())
            ->getJson("/app/{$env['company']->slug}/geocoding/reverse?lat=-12.1195&lng=-77.0291")
            ->assertOk()
            ->assertJsonPath('result.address', 'Avenida Larco 450');
    });
});
