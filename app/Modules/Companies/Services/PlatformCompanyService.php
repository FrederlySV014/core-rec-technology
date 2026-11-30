<?php

namespace App\Modules\Companies\Services;

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Models\RoleTemplate;
use App\Modules\Access\Services\PlatformAuthorizationService;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Models\CompanyLocation;
use App\Modules\Companies\Notifications\OwnerAccountSetupNotification;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Companies\Support\InputSanitizer;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Enums\UserStatus;
use App\Modules\Identity\Models\Membership;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Services\TenantProvisioningService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Throwable;

class PlatformCompanyService
{
    /**
     * Reserved system role slugs that should be marked as is_system = true when materialized.
     *
     * @var list<string>
     */
    protected const SYSTEM_ROLE_SLUGS = [
        'company_owner',
        'company_admin',
    ];

    /**
     * Legal and fiscal optional fields managed on the company record.
     *
     * @var list<string>
     */
    protected const OPTIONAL_LEGAL_FIELDS = [
        'legal_entity_type',
        'tax_regime',
        'tax_status',
        'tax_condition',
        'fiscal_address',
        'ubigeo',
        'state_region',
        'city_province',
        'district',
        'postal_code',
        'legal_rep_doc_type',
        'legal_rep_doc_number',
        'legal_rep_name',
        'legal_rep_position',
        'economic_activity',
        'website_url',
        'notes',
    ];

    /**
     * Result of the last owner setup notification dispatch.
     *
     * @var array{attempted: bool, sent: bool, error: string|null, owner_email: string|null}
     */
    protected array $lastOwnerSetupResult = [
        'attempted' => false,
        'sent' => false,
        'error' => null,
        'owner_email' => null,
    ];

    public function __construct(
        protected PlatformAuthorizationService $platformAuth,
        protected TenantProvisioningService $provisioningService,
        protected CompanyMediaService $mediaService
    ) {}

    /**
     * Consume and reset the result of the most recent owner account setup email dispatch.
     *
     * @return array{attempted: bool, sent: bool, error: string|null, owner_email: string|null}
     */
    public function consumeLastOwnerSetupResult(): array
    {
        $result = $this->lastOwnerSetupResult;
        $this->lastOwnerSetupResult = [
            'attempted' => false,
            'sent' => false,
            'error' => null,
            'owner_email' => null,
        ];

        return $result;
    }

    /**
     * Create a new company in the central database, materialize default role templates,
     * and optionally assign the initial owner membership.
     *
     * @param  array<string, mixed>  $data
     */
    public function createCompany(array $data, ?User $actor = null): Company
    {
        $this->lastOwnerSetupResult = [
            'attempted' => false,
            'sent' => false,
            'error' => null,
            'owner_email' => null,
        ];

        $newOwnerUser = null;
        /** @var list<string> $newlyStoredPaths */
        $newlyStoredPaths = [];

        try {
            $company = DB::connection('central')->transaction(function () use ($data, $actor, &$newOwnerUser, &$newlyStoredPaths): Company {
                $slug = ! empty($data['slug']) && is_string($data['slug'])
                    ? Str::slug($data['slug'])
                    : $this->generateUniqueSlug((string) ($data['trade_name'] ?? $data['legal_name']));

                $adminStatus = isset($data['administrative_status']) && is_string($data['administrative_status'])
                    ? CompanyStatus::from($data['administrative_status'])
                    : CompanyStatus::Active;

                $countryCode = strtoupper(trim((string) $data['country_code']));
                $taxIdType = strtoupper(trim((string) $data['tax_id_type']));
                $taxId = InputSanitizer::cleanTaxId((string) $data['tax_id']);
                $taxpayerType = Company::inferTaxpayerType($countryCode, $taxIdType, $taxId);

                $attributes = array_merge([
                    'legal_name' => InputSanitizer::cleanText((string) $data['legal_name']) ?? '',
                    'trade_name' => isset($data['trade_name']) && is_string($data['trade_name']) ? InputSanitizer::cleanText($data['trade_name']) : null,
                    'country_code' => $countryCode,
                    'tax_id_type' => $taxIdType,
                    'tax_id' => $taxId,
                    'taxpayer_type' => $taxpayerType,
                    'slug' => $slug,
                    'contact_email' => InputSanitizer::cleanEmail((string) $data['contact_email']) ?? '',
                    'contact_phone' => isset($data['contact_phone']) && is_string($data['contact_phone'])
                        ? InputSanitizer::normalizeInternationalPhone($data['contact_phone'], $countryCode)
                        : null,
                    'administrative_status' => $adminStatus,
                    'technical_provisioning_status' => ProvisioningStatus::Pending,
                    'fiscal_metadata' => is_array($data['fiscal_metadata'] ?? null) ? $data['fiscal_metadata'] : null,
                ], $this->extractLegalAttributes($data, $countryCode));

                $company = Company::create($attributes);

                $pathsToDelete = [];
                $this->applyCompanyMedia($company, $data, $newlyStoredPaths, $pathsToDelete);

                if (array_key_exists('locations', $data) && is_array($data['locations']) && $data['locations'] !== []) {
                    $this->syncLocations($company, $data['locations'], $countryCode);
                }

                $this->materializeDefaultRoles($company);

                $ownerEmail = isset($data['owner_email']) && is_string($data['owner_email'])
                    ? InputSanitizer::cleanEmail($data['owner_email'])
                    : null;
                $ownerName = isset($data['owner_name']) && is_string($data['owner_name'])
                    ? InputSanitizer::cleanText($data['owner_name'])
                    : null;

                if ($ownerEmail !== null) {
                    $ownerAssignment = $this->assignInitialOwner($company, $ownerEmail, $ownerName);
                    if ($ownerAssignment['created_new_user']) {
                        $newOwnerUser = $ownerAssignment['user'];
                    }
                }

                $this->writeAuditLog(
                    actor: $actor,
                    company: $company,
                    action: 'platform.company.created',
                    newValues: [
                        'legal_name' => $company->legal_name,
                        'trade_name' => $company->trade_name,
                        'country_code' => $company->country_code,
                        'tax_id_type' => $company->tax_id_type,
                        'tax_id' => $company->tax_id,
                        'taxpayer_type' => $company->taxpayer_type,
                        'tax_regime' => $company->tax_regime,
                        'slug' => $company->slug,
                        'administrative_status' => $company->administrative_status->value,
                        'owner_email' => $ownerEmail,
                        'logo_path' => $company->logo_path,
                        'cover_image_path' => $company->cover_image_path,
                        'legal_rep_photo_path' => $company->legal_rep_photo_path,
                        'locations_count' => $company->locations()->count(),
                    ]
                );

                return $company;
            });
        } catch (Throwable $e) {
            foreach ($newlyStoredPaths as $storedPath) {
                $this->mediaService->deleteIfExists($storedPath);
            }

            throw $e;
        }

        if ($newOwnerUser instanceof User) {
            $this->lastOwnerSetupResult = $this->dispatchOwnerSetupNotifications($company, $newOwnerUser, $actor);
        }

        return $company;
    }

    /**
     * Update an existing company's general, contact, media, locations, and legal/fiscal details.
     * Note: slug is strictly immutable and fiscal identity is protected once active/provisioned/invoiced.
     *
     * @param  array<string, mixed>  $data
     */
    public function updateCompany(Company $company, array $data, ?User $actor = null): Company
    {
        $this->lastOwnerSetupResult = [
            'attempted' => false,
            'sent' => false,
            'error' => null,
            'owner_email' => null,
        ];

        $newOwnerUser = null;
        /** @var list<string> $newlyStoredPaths */
        $newlyStoredPaths = [];
        /** @var list<string> $pathsToDeleteAfterCommit */
        $pathsToDeleteAfterCommit = [];

        try {
            $updatedCompany = DB::connection('central')->transaction(function () use (
                $company,
                $data,
                $actor,
                &$newOwnerUser,
                &$newlyStoredPaths,
                &$pathsToDeleteAfterCommit
            ): Company {
                $lockedCompany = Company::whereKey($company->id)->lockForUpdate()->firstOrFail();

                $watchedAuditFields = array_merge([
                    'legal_name',
                    'trade_name',
                    'country_code',
                    'tax_id_type',
                    'tax_id',
                    'taxpayer_type',
                    'contact_email',
                    'contact_phone',
                    'logo_path',
                    'cover_image_path',
                    'legal_rep_photo_path',
                ], self::OPTIONAL_LEGAL_FIELDS);

                $oldValues = [];
                foreach ($watchedAuditFields as $field) {
                    $oldValues[$field] = $lockedCompany->getAttribute($field);
                }

                $effectiveCountryCode = $lockedCompany->canEditFiscalIdentity()
                    ? strtoupper(trim((string) ($data['country_code'] ?? $lockedCompany->country_code)))
                    : $lockedCompany->country_code;

                $updateAttributes = array_merge([
                    'legal_name' => InputSanitizer::cleanText((string) $data['legal_name']) ?? '',
                    'trade_name' => isset($data['trade_name']) && is_string($data['trade_name']) ? InputSanitizer::cleanText($data['trade_name']) : null,
                    'contact_email' => InputSanitizer::cleanEmail((string) $data['contact_email']) ?? '',
                    'contact_phone' => isset($data['contact_phone']) && is_string($data['contact_phone'])
                        ? InputSanitizer::normalizeInternationalPhone($data['contact_phone'], $effectiveCountryCode)
                        : null,
                ], $this->extractLegalAttributes($data, $effectiveCountryCode));

                if (array_key_exists('fiscal_metadata', $data)) {
                    $updateAttributes['fiscal_metadata'] = is_array($data['fiscal_metadata']) ? $data['fiscal_metadata'] : null;
                }

                if ($lockedCompany->canEditFiscalIdentity()) {
                    $countryCode = strtoupper(trim((string) ($data['country_code'] ?? $lockedCompany->country_code)));
                    $taxIdType = strtoupper(trim((string) ($data['tax_id_type'] ?? $lockedCompany->tax_id_type)));
                    $taxId = InputSanitizer::cleanTaxId((string) ($data['tax_id'] ?? $lockedCompany->tax_id));

                    $updateAttributes['country_code'] = $countryCode;
                    $updateAttributes['tax_id_type'] = $taxIdType;
                    $updateAttributes['tax_id'] = $taxId;
                    $updateAttributes['taxpayer_type'] = Company::inferTaxpayerType($countryCode, $taxIdType, $taxId);
                }

                $lockedCompany->update($updateAttributes);

                $this->applyCompanyMedia($lockedCompany, $data, $newlyStoredPaths, $pathsToDeleteAfterCommit);

                $shouldSyncLocations = array_key_exists('locations', $data)
                    || filter_var($data['locations_present'] ?? false, FILTER_VALIDATE_BOOLEAN);

                if ($shouldSyncLocations) {
                    $locationsPayload = is_array($data['locations'] ?? null) ? $data['locations'] : [];
                    $this->syncLocations($lockedCompany, $locationsPayload, $effectiveCountryCode);
                }

                $ownerEmail = isset($data['owner_email']) && is_string($data['owner_email'])
                    ? InputSanitizer::cleanEmail($data['owner_email'])
                    : null;

                if ($ownerEmail !== null) {
                    $hasActiveOwner = $lockedCompany->memberships()
                        ->where('is_owner', true)
                        ->where('status', MembershipStatus::Active)
                        ->exists();

                    if (! $hasActiveOwner) {
                        $ownerName = isset($data['owner_name']) && is_string($data['owner_name'])
                            ? InputSanitizer::cleanText($data['owner_name'])
                            : null;

                        $ownerAssignment = $this->assignInitialOwner($lockedCompany, $ownerEmail, $ownerName);
                        if ($ownerAssignment['created_new_user']) {
                            $newOwnerUser = $ownerAssignment['user'];
                        }
                    }
                }

                $newValues = [];
                foreach ($watchedAuditFields as $field) {
                    $newValues[$field] = $lockedCompany->getAttribute($field);
                }
                if ($shouldSyncLocations) {
                    $newValues['locations_count'] = $lockedCompany->locations()->count();
                }

                $this->writeAuditLog(
                    actor: $actor,
                    company: $lockedCompany,
                    action: 'platform.company.updated',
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

        if ($newOwnerUser instanceof User) {
            $this->lastOwnerSetupResult = $this->dispatchOwnerSetupNotifications($updatedCompany, $newOwnerUser, $actor);
        }

        return $updatedCompany;
    }

    /**
     * Store or remove uploaded branding/representative images on the company record.
     *
     * @param  array<string, mixed>  $data
     * @param  list<string>  $newlyStoredPaths
     * @param  list<string>  $pathsToDeleteAfterCommit
     */
    protected function applyCompanyMedia(
        Company $company,
        array $data,
        array &$newlyStoredPaths,
        array &$pathsToDeleteAfterCommit
    ): void {
        $slots = [
            'logo' => ['column' => 'logo_path', 'remove_key' => 'remove_logo'],
            'cover_image' => ['column' => 'cover_image_path', 'remove_key' => 'remove_cover_image'],
            'legal_rep_photo' => ['column' => 'legal_rep_photo_path', 'remove_key' => 'remove_legal_rep_photo'],
        ];

        $changed = false;

        foreach ($slots as $inputKey => $config) {
            $column = $config['column'];
            $removeKey = $config['remove_key'];
            $currentPath = $company->getAttribute($column);
            $uploaded = $data[$inputKey] ?? null;

            if ($uploaded instanceof UploadedFile) {
                $storedPath = $this->mediaService->storeBrandingImage($company, $uploaded, $inputKey);
                $newlyStoredPaths[] = $storedPath;

                if (is_string($currentPath) && $currentPath !== '') {
                    $pathsToDeleteAfterCommit[] = $currentPath;
                }

                $company->setAttribute($column, $storedPath);
                $changed = true;
            } elseif (filter_var($data[$removeKey] ?? false, FILTER_VALIDATE_BOOLEAN)) {
                if (is_string($currentPath) && $currentPath !== '') {
                    $pathsToDeleteAfterCommit[] = $currentPath;
                }

                $company->setAttribute($column, null);
                $changed = true;
            }
        }

        if ($changed) {
            $company->save();
        }
    }

    /**
     * Synchronize company locations (primary headquarters and branches) within the active transaction.
     *
     * @param  array<int|string, mixed>  $locationsData
     */
    protected function syncLocations(Company $company, array $locationsData, string $countryCode): void
    {
        $rows = [];
        foreach ($locationsData as $raw) {
            if (! is_array($raw)) {
                continue;
            }

            $rows[] = $raw;
        }

        // Clear any existing primary flag before reordering/promoting to respect PostgreSQL's partial unique index.
        $company->locations()->update(['is_primary' => false]);

        if ($rows === []) {
            $company->locations()->delete();

            return;
        }

        $primaryIndex = null;
        foreach ($rows as $idx => $row) {
            if (filter_var($row['is_primary'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
                $primaryIndex = $idx;
                break;
            }
        }
        if ($primaryIndex === null) {
            $primaryIndex = 0;
        }

        $existingById = $company->locations()->get()->keyBy('id');
        /** @var list<int> $keptIds */
        $keptIds = [];
        $primaryLocation = null;

        foreach ($rows as $idx => $row) {
            $rowId = isset($row['id']) && is_numeric($row['id']) ? (int) $row['id'] : null;
            $rawCode = isset($row['code']) && is_string($row['code']) ? InputSanitizer::cleanText($row['code']) : null;
            $rawUbigeo = isset($row['ubigeo']) && is_string($row['ubigeo']) ? InputSanitizer::cleanDigits($row['ubigeo']) : null;

            $attributes = [
                'company_id' => $company->id,
                'name' => InputSanitizer::cleanText((string) ($row['name'] ?? '')) ?? 'Sede',
                'code' => $rawCode !== null ? strtoupper($rawCode) : null,
                'is_primary' => $idx === $primaryIndex,
                'address' => InputSanitizer::cleanText((string) ($row['address'] ?? '')) ?? '',
                'reference' => isset($row['reference']) && is_string($row['reference']) ? InputSanitizer::cleanText($row['reference']) : null,
                'ubigeo' => $rawUbigeo !== '' ? $rawUbigeo : null,
                'state_region' => isset($row['state_region']) && is_string($row['state_region']) ? InputSanitizer::cleanText($row['state_region']) : null,
                'city_province' => isset($row['city_province']) && is_string($row['city_province']) ? InputSanitizer::cleanText($row['city_province']) : null,
                'district' => isset($row['district']) && is_string($row['district']) ? InputSanitizer::cleanText($row['district']) : null,
                'postal_code' => isset($row['postal_code']) && is_string($row['postal_code']) ? InputSanitizer::cleanText($row['postal_code']) : null,
                'phone' => isset($row['phone']) && is_string($row['phone'])
                    ? InputSanitizer::normalizeInternationalPhone($row['phone'], $countryCode)
                    : null,
                'latitude' => isset($row['latitude']) && is_numeric($row['latitude']) ? round((float) $row['latitude'], 7) : null,
                'longitude' => isset($row['longitude']) && is_numeric($row['longitude']) ? round((float) $row['longitude'], 7) : null,
                'is_active' => array_key_exists('is_active', $row)
                    ? filter_var($row['is_active'], FILTER_VALIDATE_BOOLEAN)
                    : true,
            ];

            /** @var CompanyLocation|null $existing */
            $existing = $rowId !== null ? $existingById->get($rowId) : null;

            if ($existing instanceof CompanyLocation) {
                $existing->update($attributes);
                $location = $existing;
            } else {
                $location = CompanyLocation::create($attributes);
            }

            $keptIds[] = $location->id;

            if ($location->is_primary) {
                $primaryLocation = $location;
            }
        }

        $company->locations()
            ->whereNotIn('id', $keptIds)
            ->delete();

        if ($primaryLocation instanceof CompanyLocation) {
            $backfill = [];
            foreach (['fiscal_address' => 'address', 'ubigeo' => 'ubigeo', 'state_region' => 'state_region', 'city_province' => 'city_province', 'district' => 'district', 'postal_code' => 'postal_code'] as $companyField => $locField) {
                $currentVal = $company->getAttribute($companyField);
                $locVal = $primaryLocation->getAttribute($locField);
                if ((! is_string($currentVal) || trim($currentVal) === '') && is_string($locVal) && trim($locVal) !== '') {
                    $backfill[$companyField] = $locVal;
                }
            }

            if ($backfill !== []) {
                $company->update($backfill);
            }
        }
    }

    /**
     * Extraordinary, Superadmin-only atomic correction of fiscal identity across central and tenant databases.
     *
     * @param  array{country_code: string, tax_id_type: string, tax_id: string, reason: string}  $data
     * @return array{company: Company, tenant_synced: bool}
     *
     * @throws AuthorizationException
     */
    public function correctFiscalIdentity(Company $company, array $data, User $actor): array
    {
        if (! $this->platformAuth->isSuperAdmin($actor) || ! $this->platformAuth->can($actor, 'platform.companies.manage')) {
            throw new AuthorizationException('Solo un Superadministrador de Plataforma activo puede ejecutar una corrección fiscal extraordinaria.');
        }

        return DB::connection('central')->transaction(function () use ($company, $data, $actor): array {
            $lockedCompany = Company::whereKey($company->id)->lockForUpdate()->firstOrFail();

            $oldValues = [
                'country_code' => $lockedCompany->country_code,
                'tax_id_type' => $lockedCompany->tax_id_type,
                'tax_id' => $lockedCompany->tax_id,
                'taxpayer_type' => $lockedCompany->taxpayer_type,
            ];

            $countryCode = strtoupper(trim($data['country_code']));
            $taxIdType = strtoupper(trim($data['tax_id_type']));
            $taxId = InputSanitizer::cleanTaxId($data['tax_id']);
            $taxpayerType = Company::inferTaxpayerType($countryCode, $taxIdType, $taxId);
            $reason = InputSanitizer::cleanText($data['reason']) ?? '';

            $lockedCompany->update([
                'country_code' => $countryCode,
                'tax_id_type' => $taxIdType,
                'tax_id' => $taxId,
                'taxpayer_type' => $taxpayerType,
            ]);

            $tenantSynced = false;
            if ($lockedCompany->technical_provisioning_status === ProvisioningStatus::Ready) {
                $tenantSynced = $this->provisioningService->syncTenantIdentityTaxId($lockedCompany, $taxId);
            }

            $this->writeAuditLog(
                actor: $actor,
                company: $lockedCompany,
                action: 'platform.company.fiscal_identity_corrected',
                oldValues: $oldValues,
                newValues: [
                    'country_code' => $lockedCompany->country_code,
                    'tax_id_type' => $lockedCompany->tax_id_type,
                    'tax_id' => $lockedCompany->tax_id,
                    'taxpayer_type' => $lockedCompany->taxpayer_type,
                    'reason' => $reason,
                    'tenant_synced' => $tenantSynced,
                ]
            );

            return [
                'company' => $lockedCompany,
                'tenant_synced' => $tenantSynced,
            ];
        });
    }

    /**
     * Resend native Laravel password setup and email verification notifications to the company's active owner.
     *
     * @return array{attempted: bool, sent: bool, error: string|null, owner_email: string|null}
     */
    public function resendOwnerSetup(Company $company, ?User $actor = null): array
    {
        /** @var Membership|null $ownerMembership */
        $ownerMembership = $company->memberships()
            ->where('is_owner', true)
            ->where('status', MembershipStatus::Active)
            ->with('user')
            ->first();

        $owner = $ownerMembership?->user;
        if (! $owner instanceof User || $owner->status !== UserStatus::Active) {
            return [
                'attempted' => false,
                'sent' => false,
                'error' => 'La empresa no cuenta con un titular activo habilitado para recibir la configuración de acceso.',
                'owner_email' => null,
            ];
        }

        $result = $this->dispatchOwnerSetupNotifications($company, $owner, $actor, isResend: true);

        return $result;
    }

    /**
     * Update a company's administrative status (Active, Suspended, Cancelled, Pending) with auditable reason.
     */
    public function changeStatus(Company $company, CompanyStatus $status, ?User $actor = null, ?string $reason = null): Company
    {
        return DB::connection('central')->transaction(function () use ($company, $status, $actor, $reason): Company {
            $lockedCompany = Company::whereKey($company->id)->lockForUpdate()->firstOrFail();
            $previousStatus = $lockedCompany->administrative_status->value;
            $previousReason = $lockedCompany->status_reason;
            $cleanReason = InputSanitizer::cleanText($reason);

            $lockedCompany->update([
                'administrative_status' => $status,
                'status_reason' => $status === CompanyStatus::Active ? null : $cleanReason,
            ]);

            $this->writeAuditLog(
                actor: $actor,
                company: $lockedCompany,
                action: 'platform.company.status_changed',
                oldValues: [
                    'administrative_status' => $previousStatus,
                    'status_reason' => $previousReason,
                ],
                newValues: [
                    'administrative_status' => $status->value,
                    'status_reason' => $lockedCompany->status_reason,
                ]
            );

            return $lockedCompany;
        });
    }

    /**
     * Materialize standard role templates into company-scoped roles for a newly created company.
     */
    public function materializeDefaultRoles(Company $company): void
    {
        $templates = RoleTemplate::with('permissions')->get();

        foreach ($templates as $template) {
            $role = CompanyRole::updateOrCreate(
                [
                    'company_id' => $company->id,
                    'slug' => $template->slug,
                ],
                [
                    'name' => $template->name,
                    'description' => $template->description,
                    'is_system' => in_array($template->slug, self::SYSTEM_ROLE_SLUGS, true),
                ]
            );

            $permissionIds = $template->permissions->pluck('id')->map(fn ($id): int => (int) $id)->all();
            $role->permissions()->sync($permissionIds);
        }

        $ownerRole = CompanyRole::where('company_id', $company->id)
            ->where('slug', 'company_owner')
            ->first();

        if (! $ownerRole) {
            $ownerRole = CompanyRole::create([
                'company_id' => $company->id,
                'name' => 'Propietario de Empresa',
                'slug' => 'company_owner',
                'description' => 'Control total sobre la empresa, miembros y módulos comerciales.',
                'is_system' => true,
            ]);

            $allCompanyPermIds = Permission::where('scope', PermissionScope::Company)
                ->pluck('id')
                ->map(fn ($id): int => (int) $id)
                ->all();

            $ownerRole->permissions()->sync($allCompanyPermIds);
        }
    }

    /**
     * Assign the initial owner membership and company_owner role for a company.
     * Newly created user accounts remain unverified (email_verified_at = null) until confirmed via email.
     *
     * @return array{membership: Membership, user: User, created_new_user: bool}
     */
    protected function assignInitialOwner(Company $company, string $ownerEmail, ?string $ownerName = null): array
    {
        $user = User::whereRaw('LOWER(email) = ?', [strtolower($ownerEmail)])->first();
        $createdNewUser = false;

        if (! $user) {
            $resolvedName = $ownerName ?: explode('@', $ownerEmail)[0];
            $user = User::create([
                'name' => $resolvedName,
                'email' => strtolower($ownerEmail),
                'password' => Hash::make(Str::password(32)),
                'status' => UserStatus::Active,
                'email_verified_at' => null,
            ]);
            $createdNewUser = true;
        }

        Membership::where('company_id', $company->id)
            ->where('is_owner', true)
            ->update(['is_owner' => false]);

        $membership = Membership::updateOrCreate(
            [
                'company_id' => $company->id,
                'user_id' => $user->id,
            ],
            [
                'status' => MembershipStatus::Active,
                'is_owner' => true,
            ]
        );

        $ownerRole = CompanyRole::where('company_id', $company->id)
            ->where('slug', 'company_owner')
            ->first();

        if ($ownerRole) {
            $membership->syncRoles([$ownerRole->id]);
        }

        return [
            'membership' => $membership,
            'user' => $user,
            'created_new_user' => $createdNewUser,
        ];
    }

    /**
     * Dispatch native Laravel password setup and email verification notifications to the owner.
     *
     * @return array{attempted: bool, sent: bool, error: string|null, owner_email: string}
     */
    protected function dispatchOwnerSetupNotifications(
        Company $company,
        User $owner,
        ?User $actor = null,
        bool $isResend = false
    ): array {
        try {
            $resetToken = Password::broker()->createToken($owner);
            $owner->notify(new OwnerAccountSetupNotification($company, $resetToken));

            if (! $owner->hasVerifiedEmail()) {
                $owner->sendEmailVerificationNotification();
            }

            $this->writeAuditLog(
                actor: $actor,
                company: $company,
                action: $isResend ? 'platform.company.owner_setup_resent' : 'platform.company.owner_setup_sent',
                newValues: [
                    'owner_user_id' => $owner->id,
                    'owner_email' => $owner->email,
                    'email_verified' => $owner->hasVerifiedEmail(),
                ]
            );

            return [
                'attempted' => true,
                'sent' => true,
                'error' => null,
                'owner_email' => $owner->email,
            ];
        } catch (Throwable $e) {
            $sanitizedError = Str::limit($e->getMessage(), 300);

            $this->writeAuditLog(
                actor: $actor,
                company: $company,
                action: 'platform.company.owner_setup_failed',
                newValues: [
                    'owner_user_id' => $owner->id,
                    'owner_email' => $owner->email,
                    'error' => $sanitizedError,
                ]
            );

            return [
                'attempted' => true,
                'sent' => false,
                'error' => 'No se pudo enviar el correo de configuración al titular. Puede reintentarlo desde la ficha de la empresa.',
                'owner_email' => $owner->email,
            ];
        }
    }

    /**
     * Extract and sanitize optional legal/fiscal attributes from validated request data.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    protected function extractLegalAttributes(array $data, string $countryCode = 'PE'): array
    {
        $result = [];
        $supportsSunatFields = (bool) (CountryFiscalRegistry::countries()[strtoupper($countryCode)]['supports_sunat_fields'] ?? false);

        foreach (self::OPTIONAL_LEGAL_FIELDS as $field) {
            if (! array_key_exists($field, $data)) {
                continue;
            }

            if (! $supportsSunatFields && in_array($field, ['tax_status', 'tax_condition'], true)) {
                $result[$field] = null;

                continue;
            }

            $raw = $data[$field];
            if (! is_string($raw)) {
                $result[$field] = null;

                continue;
            }

            $result[$field] = match ($field) {
                'notes' => InputSanitizer::cleanMultiline($raw),
                'website_url' => InputSanitizer::cleanUrl($raw),
                'ubigeo' => InputSanitizer::cleanDigits($raw),
                'legal_rep_doc_number' => ($clean = InputSanitizer::cleanTaxId($raw)) !== '' ? $clean : null,
                'legal_entity_type', 'tax_regime', 'tax_status', 'tax_condition', 'legal_rep_doc_type' => ($clean = InputSanitizer::cleanText($raw)) !== null ? strtoupper($clean) : null,
                default => InputSanitizer::cleanText($raw),
            };
        }

        return $result;
    }

    /**
     * Write a central audit log entry capturing actor, company, and request metadata.
     *
     * @param  array<string, mixed>|null  $oldValues
     * @param  array<string, mixed>|null  $newValues
     */
    protected function writeAuditLog(
        ?User $actor,
        Company $company,
        string $action,
        ?array $oldValues = null,
        ?array $newValues = null
    ): void {
        $req = request();

        CentralAuditLog::create([
            'user_id' => $actor?->id,
            'company_id' => $company->id,
            'action' => $action,
            'auditable_type' => $company->getMorphClass(),
            'auditable_id' => (string) $company->id,
            'ip_address' => $req->ip(),
            'user_agent' => $req->userAgent(),
            'old_values' => $oldValues,
            'new_values' => $newValues,
            'created_at' => now(),
        ]);
    }

    /**
     * Generate a unique non-reserved slug for a company based on its name.
     */
    protected function generateUniqueSlug(string $baseName): string
    {
        $baseSlug = Str::slug($baseName);
        if ($baseSlug === '' || in_array($baseSlug, CountryFiscalRegistry::RESERVED_SLUGS, true)) {
            $baseSlug = 'empresa';
        }

        $slug = $baseSlug;
        $counter = 1;

        while (Company::withTrashed()->where('slug', $slug)->exists()) {
            $slug = "{$baseSlug}-{$counter}";
            $counter++;
        }

        return $slug;
    }
}
