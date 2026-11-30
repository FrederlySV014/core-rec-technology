<?php

namespace App\Http\Controllers\Company;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Companies\Http\Requests\SaveCompanyLocationRequest;
use App\Modules\Companies\Http\Requests\UpdateCompanyProfileRequest;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Models\CompanyLocation;
use App\Modules\Companies\Services\CompanySettingsService;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Models\Membership;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CompanySettingsController extends Controller
{
    public function __construct(
        protected CompanySettingsService $settingsService
    ) {}

    /**
     * Display company operational profile and branch locations management page.
     */
    public function index(Request $request, Company $company): Response|JsonResponse
    {
        /** @var CompanyContext $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context->company;

        $locations = $effectiveCompany->locations()
            ->orderByDesc('is_primary')
            ->orderByDesc('is_active')
            ->orderBy('id')
            ->with('manager:id,name,email')
            ->get()
            ->map(fn (CompanyLocation $loc): array => $this->serializeLocation($loc))
            ->values()
            ->all();

        $eligibleManagers = Membership::where('company_id', $effectiveCompany->id)
            ->where('status', MembershipStatus::Active->value)
            ->with('user:id,name,email')
            ->get()
            ->sortBy(fn (Membership $m): string => mb_strtolower($m->user->name))
            ->map(fn (Membership $m): array => [
                'user_id' => $m->user->id,
                'name' => $m->user->name,
                'email' => $m->user->email,
                'is_owner' => (bool) $m->is_owner,
            ])
            ->values()
            ->all();

        $maxBranches = $context->effectiveLicense->license?->max_branches;
        $activeLocationsCount = collect($locations)->where('is_active', true)->count();

        $countries = CountryFiscalRegistry::countries();
        $countryMeta = $countries[$effectiveCompany->country_code] ?? $countries['PE'];

        $props = [
            'company' => [
                'id' => $effectiveCompany->id,
                'legal_name' => $effectiveCompany->legal_name,
                'trade_name' => $effectiveCompany->trade_name,
                'slug' => $effectiveCompany->slug,
                'country_code' => $effectiveCompany->country_code,
                'tax_id_type' => $effectiveCompany->tax_id_type,
                'tax_id' => $effectiveCompany->tax_id,
                'legal_entity_type' => $effectiveCompany->legal_entity_type,
                'tax_regime' => $effectiveCompany->tax_regime,
                'contact_email' => $effectiveCompany->contact_email,
                'contact_phone' => $effectiveCompany->contact_phone,
                'website_url' => $effectiveCompany->website_url,
                'economic_activity' => $effectiveCompany->economic_activity,
                'fiscal_address' => $effectiveCompany->fiscal_address,
                'ubigeo' => $effectiveCompany->ubigeo,
                'state_region' => $effectiveCompany->state_region,
                'city_province' => $effectiveCompany->city_province,
                'district' => $effectiveCompany->district,
                'postal_code' => $effectiveCompany->postal_code,
                'logo_url' => $effectiveCompany->logoUrl(),
                'cover_image_url' => $effectiveCompany->coverImageUrl(),
            ],
            'locations' => $locations,
            'eligible_managers' => $eligibleManagers,
            'limits' => [
                'active_locations_count' => $activeLocationsCount,
                'total_locations_count' => count($locations),
                'max_branches' => $maxBranches,
                'can_add_active_location' => $maxBranches === null || $maxBranches <= 0 || $activeLocationsCount < $maxBranches,
            ],
            'country_meta' => $countryMeta,
            'permissions' => [
                'can_update' => $context->hasPermission('commercial.company.update') && ! $context->isReadOnly,
                'is_read_only' => $context->isReadOnly,
            ],
        ];

        if ($request->wantsJson()) {
            return response()->json($props);
        }

        return Inertia::render('company/settings/index', $props);
    }

    /**
     * Update the company's operational commercial profile and branding media.
     */
    public function updateProfile(UpdateCompanyProfileRequest $request, Company $company): RedirectResponse|JsonResponse
    {
        /** @var CompanyContext $context */
        $context = $request->attributes->get('company_context');
        /** @var User $actor */
        $actor = $request->user();

        $updated = $this->settingsService->updateProfile(
            company: $context->company,
            data: $request->validated(),
            actor: $actor,
            logoFile: $request->file('logo'),
            coverFile: $request->file('cover_image'),
        );

        if ($request->wantsJson()) {
            return response()->json([
                'message' => 'Perfil comercial actualizado correctamente.',
                'logo_url' => $updated->logoUrl(),
                'cover_image_url' => $updated->coverImageUrl(),
            ]);
        }

        return back()->with('success', 'Perfil comercial actualizado correctamente.');
    }

    /**
     * Create a new branch or headquarters location for the company.
     */
    public function storeLocation(SaveCompanyLocationRequest $request, Company $company): RedirectResponse|JsonResponse
    {
        /** @var CompanyContext $context */
        $context = $request->attributes->get('company_context');
        /** @var User $actor */
        $actor = $request->user();
        $maxBranches = $context->effectiveLicense->license?->max_branches;

        $location = $this->settingsService->createLocation(
            company: $context->company,
            data: $request->validated(),
            actor: $actor,
            maxBranches: $maxBranches,
        );

        if ($request->wantsJson()) {
            return response()->json([
                'message' => 'Sede registrada correctamente.',
                'location' => $this->serializeLocation($location->load('manager:id,name,email')),
            ], 201);
        }

        return back()->with('success', 'Sede registrada correctamente.');
    }

    /**
     * Update an existing branch or headquarters location.
     */
    public function updateLocation(
        SaveCompanyLocationRequest $request,
        Company $company,
        CompanyLocation $location
    ): RedirectResponse|JsonResponse {
        /** @var CompanyContext $context */
        $context = $request->attributes->get('company_context');
        /** @var User $actor */
        $actor = $request->user();
        $maxBranches = $context->effectiveLicense->license?->max_branches;

        $updated = $this->settingsService->updateLocation(
            company: $context->company,
            location: $location,
            data: $request->validated(),
            actor: $actor,
            maxBranches: $maxBranches,
        );

        if ($request->wantsJson()) {
            return response()->json([
                'message' => 'Sede actualizada correctamente.',
                'location' => $this->serializeLocation($updated->load('manager:id,name,email')),
            ]);
        }

        return back()->with('success', 'Sede actualizada correctamente.');
    }

    /**
     * Promote a branch location to be the primary headquarters.
     */
    public function setPrimaryLocation(
        Request $request,
        Company $company,
        CompanyLocation $location
    ): RedirectResponse|JsonResponse {
        /** @var CompanyContext $context */
        $context = $request->attributes->get('company_context');
        /** @var User $actor */
        $actor = $request->user();
        $maxBranches = $context->effectiveLicense->license?->max_branches;

        $updated = $this->settingsService->setPrimaryLocation(
            company: $context->company,
            location: $location,
            actor: $actor,
            maxBranches: $maxBranches,
        );

        if ($request->wantsJson()) {
            return response()->json([
                'message' => 'Sede principal actualizada.',
                'location' => $this->serializeLocation($updated->load('manager:id,name,email')),
            ]);
        }

        return back()->with('success', 'Sede principal actualizada.');
    }

    /**
     * Toggle active/inactive status of a non-primary branch location.
     */
    public function toggleLocationStatus(
        Request $request,
        Company $company,
        CompanyLocation $location
    ): RedirectResponse|JsonResponse {
        /** @var CompanyContext $context */
        $context = $request->attributes->get('company_context');
        /** @var User $actor */
        $actor = $request->user();
        $maxBranches = $context->effectiveLicense->license?->max_branches;

        $updated = $this->settingsService->toggleLocationStatus(
            company: $context->company,
            location: $location,
            actor: $actor,
            maxBranches: $maxBranches,
        );

        $msg = $updated->is_active ? 'Sede activada correctamente.' : 'Sede desactivada correctamente.';

        if ($request->wantsJson()) {
            return response()->json([
                'message' => $msg,
                'location' => $this->serializeLocation($updated->load('manager:id,name,email')),
            ]);
        }

        return back()->with('success', $msg);
    }

    /**
     * Delete a company location.
     */
    public function destroyLocation(
        Request $request,
        Company $company,
        CompanyLocation $location
    ): RedirectResponse|JsonResponse {
        /** @var CompanyContext $context */
        $context = $request->attributes->get('company_context');
        /** @var User $actor */
        $actor = $request->user();

        $this->settingsService->deleteLocation(
            company: $context->company,
            location: $location,
            actor: $actor,
        );

        if ($request->wantsJson()) {
            return response()->json([
                'message' => 'Sede eliminada correctamente.',
            ]);
        }

        return back()->with('success', 'Sede eliminada correctamente.');
    }

    /**
     * Serialize a CompanyLocation model for frontend responses.
     *
     * @return array<string, mixed>
     */
    protected function serializeLocation(CompanyLocation $loc): array
    {
        return [
            'id' => $loc->id,
            'name' => $loc->name,
            'code' => $loc->code,
            'sunat_establishment_code' => $loc->sunat_establishment_code,
            'is_primary' => (bool) $loc->is_primary,
            'is_active' => (bool) $loc->is_active,
            'address' => $loc->address,
            'reference' => $loc->reference,
            'ubigeo' => $loc->ubigeo,
            'state_region' => $loc->state_region,
            'city_province' => $loc->city_province,
            'district' => $loc->district,
            'postal_code' => $loc->postal_code,
            'phone' => $loc->phone,
            'email' => $loc->email,
            'manager_user_id' => $loc->manager_user_id,
            'manager_name' => $loc->manager_name,
            'manager_user' => $loc->manager ? [
                'id' => $loc->manager->id,
                'name' => $loc->manager->name,
                'email' => $loc->manager->email,
            ] : null,
            'opening_hours' => $loc->opening_hours,
            'latitude' => $loc->latitude,
            'longitude' => $loc->longitude,
        ];
    }
}
