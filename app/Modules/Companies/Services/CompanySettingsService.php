<?php

namespace App\Modules\Companies\Services;

use App\Models\User;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Models\CompanyLocation;
use App\Modules\Companies\Support\InputSanitizer;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Models\Membership;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

class CompanySettingsService
{
    public function __construct(
        protected CompanyMediaService $mediaService
    ) {}

    /**
     * Update commercial profile details and branding images inside central DB.
     * Protected legal/fiscal identity fields (legal_name, country_code, tax_id_type, tax_id, slug) are never modified here.
     *
     * @param  array<string, mixed>  $data
     */
    public function updateProfile(
        Company $company,
        array $data,
        User $actor,
        ?UploadedFile $logoFile = null,
        ?UploadedFile $coverFile = null
    ): Company {
        /** @var list<string> $newlyStoredPaths */
        $newlyStoredPaths = [];
        /** @var list<string> $pathsToDeleteAfterCommit */
        $pathsToDeleteAfterCommit = [];

        try {
            $updatedCompany = DB::connection('central')->transaction(function () use (
                $company,
                $data,
                $actor,
                $logoFile,
                $coverFile,
                &$newlyStoredPaths,
                &$pathsToDeleteAfterCommit
            ): Company {
                /** @var Company $lockedCompany */
                $lockedCompany = Company::whereKey($company->id)->lockForUpdate()->firstOrFail();

                $watchedFields = [
                    'trade_name',
                    'contact_email',
                    'contact_phone',
                    'website_url',
                    'economic_activity',
                    'fiscal_address',
                    'ubigeo',
                    'state_region',
                    'city_province',
                    'district',
                    'postal_code',
                    'logo_path',
                    'cover_image_path',
                ];

                $oldValues = [];
                foreach ($watchedFields as $field) {
                    $oldValues[$field] = $lockedCompany->getAttribute($field);
                }

                $attributes = [
                    'trade_name' => isset($data['trade_name']) && is_string($data['trade_name'])
                        ? InputSanitizer::cleanText($data['trade_name'])
                        : null,
                    'contact_email' => InputSanitizer::cleanEmail((string) ($data['contact_email'] ?? $lockedCompany->contact_email)) ?? $lockedCompany->contact_email,
                    'contact_phone' => isset($data['contact_phone']) && is_string($data['contact_phone'])
                        ? InputSanitizer::normalizeInternationalPhone($data['contact_phone'], $lockedCompany->country_code)
                        : null,
                    'website_url' => isset($data['website_url']) && is_string($data['website_url'])
                        ? InputSanitizer::cleanUrl($data['website_url'])
                        : null,
                    'economic_activity' => isset($data['economic_activity']) && is_string($data['economic_activity'])
                        ? InputSanitizer::cleanText($data['economic_activity'])
                        : null,
                    'fiscal_address' => isset($data['fiscal_address']) && is_string($data['fiscal_address'])
                        ? InputSanitizer::cleanText($data['fiscal_address'])
                        : null,
                    'ubigeo' => isset($data['ubigeo']) && is_string($data['ubigeo'])
                        ? InputSanitizer::cleanDigits($data['ubigeo'])
                        : null,
                    'state_region' => isset($data['state_region']) && is_string($data['state_region'])
                        ? InputSanitizer::cleanText($data['state_region'])
                        : null,
                    'city_province' => isset($data['city_province']) && is_string($data['city_province'])
                        ? InputSanitizer::cleanText($data['city_province'])
                        : null,
                    'district' => isset($data['district']) && is_string($data['district'])
                        ? InputSanitizer::cleanText($data['district'])
                        : null,
                    'postal_code' => isset($data['postal_code']) && is_string($data['postal_code'])
                        ? InputSanitizer::cleanText($data['postal_code'])
                        : null,
                ];

                if ($logoFile instanceof UploadedFile) {
                    $storedLogo = $this->mediaService->storeBrandingImage($lockedCompany, $logoFile, 'logo');
                    $newlyStoredPaths[] = $storedLogo;
                    if (is_string($lockedCompany->logo_path) && $lockedCompany->logo_path !== '') {
                        $pathsToDeleteAfterCommit[] = $lockedCompany->logo_path;
                    }
                    $attributes['logo_path'] = $storedLogo;
                } elseif (filter_var($data['remove_logo'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
                    if (is_string($lockedCompany->logo_path) && $lockedCompany->logo_path !== '') {
                        $pathsToDeleteAfterCommit[] = $lockedCompany->logo_path;
                    }
                    $attributes['logo_path'] = null;
                }

                if ($coverFile instanceof UploadedFile) {
                    $storedCover = $this->mediaService->storeBrandingImage($lockedCompany, $coverFile, 'cover_image');
                    $newlyStoredPaths[] = $storedCover;
                    if (is_string($lockedCompany->cover_image_path) && $lockedCompany->cover_image_path !== '') {
                        $pathsToDeleteAfterCommit[] = $lockedCompany->cover_image_path;
                    }
                    $attributes['cover_image_path'] = $storedCover;
                } elseif (filter_var($data['remove_cover_image'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
                    if (is_string($lockedCompany->cover_image_path) && $lockedCompany->cover_image_path !== '') {
                        $pathsToDeleteAfterCommit[] = $lockedCompany->cover_image_path;
                    }
                    $attributes['cover_image_path'] = null;
                }

                $lockedCompany->update($attributes);

                $newValues = [];
                foreach ($watchedFields as $field) {
                    $newValues[$field] = $lockedCompany->getAttribute($field);
                }

                $this->writeAuditLog(
                    actor: $actor,
                    company: $lockedCompany,
                    action: 'company.profile_updated',
                    auditableType: Company::class,
                    auditableId: (string) $lockedCompany->id,
                    oldValues: $oldValues,
                    newValues: $newValues
                );

                return $lockedCompany;
            });
        } catch (Throwable $e) {
            foreach ($newlyStoredPaths as $storedPath) {
                $this->mediaService->deleteIfExists($storedPath);
            }

            throw $e;
        }

        foreach ($pathsToDeleteAfterCommit as $oldPath) {
            $this->mediaService->deleteIfExists($oldPath);
        }

        return $updatedCompany;
    }

    /**
     * Create a new operational location (headquarters or branch) enforcing plan limits and unique primary constraint.
     *
     * @param  array<string, mixed>  $data
     */
    public function createLocation(
        Company $company,
        array $data,
        User $actor,
        ?int $maxBranches = null
    ): CompanyLocation {
        return DB::connection('central')->transaction(function () use ($company, $data, $actor, $maxBranches): CompanyLocation {
            /** @var Company $lockedCompany */
            $lockedCompany = Company::whereKey($company->id)->lockForUpdate()->firstOrFail();

            $totalCount = $lockedCompany->locations()->count();
            $isFirst = $totalCount === 0;
            $isPrimary = $isFirst || filter_var($data['is_primary'] ?? false, FILTER_VALIDATE_BOOLEAN);
            $isActive = $isPrimary || ! array_key_exists('is_active', $data)
                ? true
                : filter_var($data['is_active'], FILTER_VALIDATE_BOOLEAN);

            if ($isActive) {
                $this->assertWithinBranchLimit($lockedCompany, $maxBranches);
            }

            $managerUserId = isset($data['manager_user_id']) && is_numeric($data['manager_user_id'])
                ? (int) $data['manager_user_id']
                : null;
            $this->assertValidManager($lockedCompany, $managerUserId);

            if ($isPrimary) {
                $lockedCompany->locations()->where('is_primary', true)->update(['is_primary' => false]);
            }

            $attributes = $this->buildLocationAttributes($lockedCompany, $data, $isPrimary, $isActive, $managerUserId);
            if ($isPrimary && ($attributes['sunat_establishment_code'] === null || $attributes['sunat_establishment_code'] === '')) {
                $attributes['sunat_establishment_code'] = '0000';
            }

            $location = CompanyLocation::create($attributes);

            $this->writeAuditLog(
                actor: $actor,
                company: $lockedCompany,
                action: 'company.location_created',
                auditableType: CompanyLocation::class,
                auditableId: (string) $location->id,
                newValues: $location->only([
                    'name',
                    'code',
                    'sunat_establishment_code',
                    'is_primary',
                    'is_active',
                    'address',
                    'manager_user_id',
                    'manager_name',
                ])
            );

            return $location;
        });
    }

    /**
     * Update an existing location belonging to the company.
     *
     * @param  array<string, mixed>  $data
     */
    public function updateLocation(
        Company $company,
        CompanyLocation $location,
        array $data,
        User $actor,
        ?int $maxBranches = null
    ): CompanyLocation {
        $this->assertLocationOwnership($company, $location);

        return DB::connection('central')->transaction(function () use ($company, $location, $data, $actor, $maxBranches): CompanyLocation {
            /** @var Company $lockedCompany */
            $lockedCompany = Company::whereKey($company->id)->lockForUpdate()->firstOrFail();

            /** @var CompanyLocation $lockedLocation */
            $lockedLocation = CompanyLocation::whereKey($location->id)->lockForUpdate()->firstOrFail();
            $this->assertLocationOwnership($lockedCompany, $lockedLocation);

            $requestedPrimary = array_key_exists('is_primary', $data)
                ? filter_var($data['is_primary'], FILTER_VALIDATE_BOOLEAN)
                : $lockedLocation->is_primary;

            if ($lockedLocation->is_primary && ! $requestedPrimary) {
                $hasOtherLocations = $lockedCompany->locations()->where('id', '!=', $lockedLocation->id)->exists();
                if ($hasOtherLocations) {
                    throw ValidationException::withMessages([
                        'is_primary' => 'No puedes desmarcar la sede principal directamente. Marca otra sede activa como principal.',
                    ]);
                }
                $requestedPrimary = true;
            }

            $requestedActive = array_key_exists('is_active', $data)
                ? filter_var($data['is_active'], FILTER_VALIDATE_BOOLEAN)
                : $lockedLocation->is_active;

            if ($requestedPrimary) {
                if (array_key_exists('is_active', $data) && ! $requestedActive) {
                    throw ValidationException::withMessages([
                        'is_active' => 'No puedes desactivar la sede principal. Primero marca otra sede activa como principal.',
                    ]);
                }
                $requestedActive = true;
            }

            if ($requestedActive && ! $lockedLocation->is_active) {
                $this->assertWithinBranchLimit($lockedCompany, $maxBranches);
            }

            $managerUserId = isset($data['manager_user_id']) && is_numeric($data['manager_user_id'])
                ? (int) $data['manager_user_id']
                : null;
            $this->assertValidManager($lockedCompany, $managerUserId);

            $auditFields = [
                'name',
                'code',
                'sunat_establishment_code',
                'is_primary',
                'is_active',
                'address',
                'reference',
                'ubigeo',
                'state_region',
                'city_province',
                'district',
                'postal_code',
                'phone',
                'email',
                'manager_user_id',
                'manager_name',
                'opening_hours',
                'latitude',
                'longitude',
            ];
            $oldValues = $lockedLocation->only($auditFields);

            if ($requestedPrimary && ! $lockedLocation->is_primary) {
                $lockedCompany->locations()
                    ->where('id', '!=', $lockedLocation->id)
                    ->where('is_primary', true)
                    ->update(['is_primary' => false]);
            }

            $attributes = $this->buildLocationAttributes($lockedCompany, $data, $requestedPrimary, $requestedActive, $managerUserId);
            unset($attributes['company_id']);

            $lockedLocation->update($attributes);

            $this->writeAuditLog(
                actor: $actor,
                company: $lockedCompany,
                action: 'company.location_updated',
                auditableType: CompanyLocation::class,
                auditableId: (string) $lockedLocation->id,
                oldValues: $oldValues,
                newValues: $lockedLocation->only($auditFields)
            );

            return $lockedLocation;
        });
    }

    /**
     * Promote a location to be the sole primary headquarters of the company.
     */
    public function setPrimaryLocation(
        Company $company,
        CompanyLocation $location,
        User $actor,
        ?int $maxBranches = null
    ): CompanyLocation {
        $this->assertLocationOwnership($company, $location);

        return DB::connection('central')->transaction(function () use ($company, $location, $actor, $maxBranches): CompanyLocation {
            /** @var Company $lockedCompany */
            $lockedCompany = Company::whereKey($company->id)->lockForUpdate()->firstOrFail();

            /** @var CompanyLocation $lockedLocation */
            $lockedLocation = CompanyLocation::whereKey($location->id)->lockForUpdate()->firstOrFail();
            $this->assertLocationOwnership($lockedCompany, $lockedLocation);

            if (! $lockedLocation->is_active) {
                $this->assertWithinBranchLimit($lockedCompany, $maxBranches);
            }

            if ($lockedLocation->is_primary && $lockedLocation->is_active) {
                return $lockedLocation;
            }

            $previousPrimaryId = $lockedCompany->locations()
                ->where('is_primary', true)
                ->value('id');

            $lockedCompany->locations()
                ->where('id', '!=', $lockedLocation->id)
                ->where('is_primary', true)
                ->update(['is_primary' => false]);

            $lockedLocation->update([
                'is_primary' => true,
                'is_active' => true,
            ]);

            $this->writeAuditLog(
                actor: $actor,
                company: $lockedCompany,
                action: 'company.location_primary_changed',
                auditableType: CompanyLocation::class,
                auditableId: (string) $lockedLocation->id,
                oldValues: ['previous_primary_location_id' => $previousPrimaryId],
                newValues: ['primary_location_id' => $lockedLocation->id, 'name' => $lockedLocation->name]
            );

            return $lockedLocation;
        });
    }

    /**
     * Activate or deactivate a non-primary branch location.
     */
    public function toggleLocationStatus(
        Company $company,
        CompanyLocation $location,
        User $actor,
        ?int $maxBranches = null
    ): CompanyLocation {
        $this->assertLocationOwnership($company, $location);

        return DB::connection('central')->transaction(function () use ($company, $location, $actor, $maxBranches): CompanyLocation {
            /** @var Company $lockedCompany */
            $lockedCompany = Company::whereKey($company->id)->lockForUpdate()->firstOrFail();

            /** @var CompanyLocation $lockedLocation */
            $lockedLocation = CompanyLocation::whereKey($location->id)->lockForUpdate()->firstOrFail();
            $this->assertLocationOwnership($lockedCompany, $lockedLocation);

            $nextActive = ! $lockedLocation->is_active;

            if (! $nextActive && $lockedLocation->is_primary) {
                throw ValidationException::withMessages([
                    'is_active' => 'No puedes desactivar la sede principal. Primero marca otra sede activa como principal.',
                ]);
            }

            if ($nextActive) {
                $this->assertWithinBranchLimit($lockedCompany, $maxBranches);
            }

            $oldActive = $lockedLocation->is_active;
            $lockedLocation->update(['is_active' => $nextActive]);

            $this->writeAuditLog(
                actor: $actor,
                company: $lockedCompany,
                action: 'company.location_status_changed',
                auditableType: CompanyLocation::class,
                auditableId: (string) $lockedLocation->id,
                oldValues: ['is_active' => $oldActive],
                newValues: ['is_active' => $nextActive, 'name' => $lockedLocation->name]
            );

            return $lockedLocation;
        });
    }

    /**
     * Delete a company location (blocking deletion of primary if other locations exist).
     */
    public function deleteLocation(Company $company, CompanyLocation $location, User $actor): void
    {
        $this->assertLocationOwnership($company, $location);

        DB::connection('central')->transaction(function () use ($company, $location, $actor): void {
            /** @var Company $lockedCompany */
            $lockedCompany = Company::whereKey($company->id)->lockForUpdate()->firstOrFail();

            /** @var CompanyLocation $lockedLocation */
            $lockedLocation = CompanyLocation::whereKey($location->id)->lockForUpdate()->firstOrFail();
            $this->assertLocationOwnership($lockedCompany, $lockedLocation);

            if ($lockedLocation->is_primary) {
                $hasOthers = $lockedCompany->locations()->where('id', '!=', $lockedLocation->id)->exists();
                if ($hasOthers) {
                    throw ValidationException::withMessages([
                        'location' => 'No puedes eliminar la sede principal mientras existan otras sedes. Promueve otra sede como principal primero.',
                    ]);
                }
            }

            $snapshot = $lockedLocation->only(['id', 'name', 'code', 'is_primary', 'address']);
            $lockedLocationId = (string) $lockedLocation->id;
            $lockedLocation->delete();

            $this->writeAuditLog(
                actor: $actor,
                company: $lockedCompany,
                action: 'company.location_deleted',
                auditableType: CompanyLocation::class,
                auditableId: $lockedLocationId,
                oldValues: $snapshot
            );
        });
    }

    /**
     * Build sanitized persistence attributes for a location.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    protected function buildLocationAttributes(
        Company $company,
        array $data,
        bool $isPrimary,
        bool $isActive,
        ?int $managerUserId
    ): array {
        $rawCode = isset($data['code']) && is_string($data['code']) ? InputSanitizer::cleanText($data['code']) : null;
        $rawSunat = isset($data['sunat_establishment_code']) && is_string($data['sunat_establishment_code'])
            ? InputSanitizer::cleanText($data['sunat_establishment_code'])
            : null;
        $rawUbigeo = isset($data['ubigeo']) && is_string($data['ubigeo']) ? InputSanitizer::cleanDigits($data['ubigeo']) : null;

        return [
            'company_id' => $company->id,
            'name' => InputSanitizer::cleanText((string) ($data['name'] ?? '')) ?? 'Sede',
            'code' => $rawCode !== null ? strtoupper($rawCode) : null,
            'sunat_establishment_code' => $rawSunat !== null ? strtoupper($rawSunat) : null,
            'is_primary' => $isPrimary,
            'is_active' => $isActive,
            'address' => InputSanitizer::cleanText((string) ($data['address'] ?? '')) ?? '',
            'reference' => isset($data['reference']) && is_string($data['reference']) ? InputSanitizer::cleanText($data['reference']) : null,
            'ubigeo' => $rawUbigeo !== '' ? $rawUbigeo : null,
            'state_region' => isset($data['state_region']) && is_string($data['state_region']) ? InputSanitizer::cleanText($data['state_region']) : null,
            'city_province' => isset($data['city_province']) && is_string($data['city_province']) ? InputSanitizer::cleanText($data['city_province']) : null,
            'district' => isset($data['district']) && is_string($data['district']) ? InputSanitizer::cleanText($data['district']) : null,
            'postal_code' => isset($data['postal_code']) && is_string($data['postal_code']) ? InputSanitizer::cleanText($data['postal_code']) : null,
            'phone' => isset($data['phone']) && is_string($data['phone'])
                ? InputSanitizer::normalizeInternationalPhone($data['phone'], $company->country_code)
                : null,
            'email' => isset($data['email']) && is_string($data['email']) ? InputSanitizer::cleanEmail($data['email']) : null,
            'manager_user_id' => $managerUserId,
            'manager_name' => isset($data['manager_name']) && is_string($data['manager_name'])
                ? InputSanitizer::cleanText($data['manager_name'])
                : null,
            'opening_hours' => isset($data['opening_hours']) && is_string($data['opening_hours'])
                ? InputSanitizer::cleanText($data['opening_hours'])
                : null,
            'latitude' => isset($data['latitude']) && is_numeric($data['latitude']) ? round((float) $data['latitude'], 7) : null,
            'longitude' => isset($data['longitude']) && is_numeric($data['longitude']) ? round((float) $data['longitude'], 7) : null,
        ];
    }

    /**
     * Assert that the location belongs to the current company (IDOR defense).
     */
    protected function assertLocationOwnership(Company $company, CompanyLocation $location): void
    {
        if ((int) $location->company_id !== (int) $company->id) {
            abort(404);
        }
    }

    /**
     * Ensure activating/adding an active branch does not exceed the license limit.
     */
    protected function assertWithinBranchLimit(Company $company, ?int $maxBranches): void
    {
        if ($maxBranches === null || $maxBranches <= 0) {
            return;
        }

        $activeCount = $company->locations()->where('is_active', true)->count();

        if ($activeCount >= $maxBranches) {
            throw ValidationException::withMessages([
                'name' => "Tu plan permite hasta {$maxBranches} sede(s) activa(s). Desactiva una sede existente o amplía tu licencia.",
            ]);
        }
    }

    /**
     * Ensure an assigned manager_user_id corresponds to an active member of the same company.
     */
    protected function assertValidManager(Company $company, ?int $managerUserId): void
    {
        if ($managerUserId === null) {
            return;
        }

        $isMember = Membership::where('company_id', $company->id)
            ->where('user_id', $managerUserId)
            ->where('status', MembershipStatus::Active->value)
            ->exists();

        if (! $isMember) {
            throw ValidationException::withMessages([
                'manager_user_id' => 'El encargado seleccionado no es un miembro activo de esta empresa.',
            ]);
        }
    }

    /**
     * Persist an immutable central audit record.
     *
     * @param  array<string, mixed>|null  $oldValues
     * @param  array<string, mixed>|null  $newValues
     */
    protected function writeAuditLog(
        User $actor,
        Company $company,
        string $action,
        string $auditableType,
        string $auditableId,
        ?array $oldValues = null,
        ?array $newValues = null
    ): void {
        CentralAuditLog::create([
            'user_id' => $actor->id,
            'company_id' => $company->id,
            'action' => $action,
            'auditable_type' => $auditableType,
            'auditable_id' => $auditableId,
            'old_values' => $oldValues,
            'new_values' => $newValues,
        ]);
    }
}
