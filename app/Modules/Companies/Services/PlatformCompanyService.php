<?php

namespace App\Modules\Companies\Services;

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Models\RoleTemplate;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Enums\UserStatus;
use App\Modules\Identity\Models\Membership;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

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
     * Create a new company in the central database, materialize default role templates,
     * and optionally assign the initial owner membership.
     *
     * @param  array{
     *     legal_name: string,
     *     trade_name?: string|null,
     *     country_code: string,
     *     tax_id_type: string,
     *     tax_id: string,
     *     slug?: string|null,
     *     contact_email: string,
     *     contact_phone?: string|null,
     *     administrative_status?: string|null,
     *     owner_email?: string|null,
     *     owner_name?: string|null
     * }  $data
     */
    public function createCompany(array $data, ?User $actor = null): Company
    {
        return DB::connection('central')->transaction(function () use ($data, $actor): Company {
            $slug = ! empty($data['slug'])
                ? Str::slug($data['slug'])
                : $this->generateUniqueSlug($data['trade_name'] ?? $data['legal_name']);

            $adminStatus = isset($data['administrative_status'])
                ? CompanyStatus::from($data['administrative_status'])
                : CompanyStatus::Active;

            $company = Company::create([
                'legal_name' => trim($data['legal_name']),
                'trade_name' => ! empty($data['trade_name']) ? trim($data['trade_name']) : null,
                'country_code' => strtoupper(trim($data['country_code'])),
                'tax_id_type' => strtoupper(trim($data['tax_id_type'])),
                'tax_id' => trim($data['tax_id']),
                'slug' => $slug,
                'contact_email' => strtolower(trim($data['contact_email'])),
                'contact_phone' => ! empty($data['contact_phone']) ? trim($data['contact_phone']) : null,
                'administrative_status' => $adminStatus,
                'technical_provisioning_status' => ProvisioningStatus::Pending,
            ]);

            $this->materializeDefaultRoles($company);

            $ownerEmail = ! empty($data['owner_email']) ? strtolower(trim($data['owner_email'])) : null;
            $ownerName = ! empty($data['owner_name']) ? trim($data['owner_name']) : null;

            if ($ownerEmail !== null) {
                $this->assignInitialOwner($company, $ownerEmail, $ownerName);
            }

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => $company->id,
                'action' => 'platform.company.created',
                'auditable_type' => $company->getMorphClass(),
                'auditable_id' => (string) $company->id,
                'new_values' => [
                    'legal_name' => $company->legal_name,
                    'trade_name' => $company->trade_name,
                    'country_code' => $company->country_code,
                    'tax_id_type' => $company->tax_id_type,
                    'tax_id' => $company->tax_id,
                    'slug' => $company->slug,
                    'administrative_status' => $company->administrative_status->value,
                    'owner_email' => $ownerEmail,
                ],
                'created_at' => now(),
            ]);

            return $company;
        });
    }

    /**
     * Update an existing company's general and fiscal information.
     *
     * @param  array{
     *     legal_name: string,
     *     trade_name?: string|null,
     *     country_code: string,
     *     tax_id_type: string,
     *     tax_id: string,
     *     slug: string,
     *     contact_email: string,
     *     contact_phone?: string|null,
     *     owner_email?: string|null,
     *     owner_name?: string|null
     * }  $data
     */
    public function updateCompany(Company $company, array $data, ?User $actor = null): Company
    {
        return DB::connection('central')->transaction(function () use ($company, $data, $actor): Company {
            $oldValues = [
                'legal_name' => $company->legal_name,
                'trade_name' => $company->trade_name,
                'country_code' => $company->country_code,
                'tax_id_type' => $company->tax_id_type,
                'tax_id' => $company->tax_id,
                'slug' => $company->slug,
                'contact_email' => $company->contact_email,
                'contact_phone' => $company->contact_phone,
            ];

            $company->update([
                'legal_name' => trim($data['legal_name']),
                'trade_name' => ! empty($data['trade_name']) ? trim($data['trade_name']) : null,
                'country_code' => strtoupper(trim($data['country_code'])),
                'tax_id_type' => strtoupper(trim($data['tax_id_type'])),
                'tax_id' => trim($data['tax_id']),
                'slug' => Str::slug($data['slug']),
                'contact_email' => strtolower(trim($data['contact_email'])),
                'contact_phone' => ! empty($data['contact_phone']) ? trim($data['contact_phone']) : null,
            ]);

            if (! empty($data['owner_email'])) {
                $hasActiveOwner = $company->memberships()
                    ->where('is_owner', true)
                    ->where('status', MembershipStatus::Active)
                    ->exists();

                if (! $hasActiveOwner) {
                    $this->assignInitialOwner(
                        $company,
                        strtolower(trim($data['owner_email'])),
                        ! empty($data['owner_name']) ? trim($data['owner_name']) : null
                    );
                }
            }

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => $company->id,
                'action' => 'platform.company.updated',
                'auditable_type' => $company->getMorphClass(),
                'auditable_id' => (string) $company->id,
                'old_values' => $oldValues,
                'new_values' => [
                    'legal_name' => $company->legal_name,
                    'trade_name' => $company->trade_name,
                    'country_code' => $company->country_code,
                    'tax_id_type' => $company->tax_id_type,
                    'tax_id' => $company->tax_id,
                    'slug' => $company->slug,
                    'contact_email' => $company->contact_email,
                    'contact_phone' => $company->contact_phone,
                ],
                'created_at' => now(),
            ]);

            return $company;
        });
    }

    /**
     * Update a company's administrative status (Active, Suspended, Cancelled, Pending).
     */
    public function changeStatus(Company $company, CompanyStatus $status, ?User $actor = null): Company
    {
        return DB::connection('central')->transaction(function () use ($company, $status, $actor): Company {
            $previousStatus = $company->administrative_status->value;

            $company->update([
                'administrative_status' => $status,
            ]);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => $company->id,
                'action' => 'platform.company.status_changed',
                'auditable_type' => $company->getMorphClass(),
                'auditable_id' => (string) $company->id,
                'old_values' => [
                    'administrative_status' => $previousStatus,
                ],
                'new_values' => [
                    'administrative_status' => $status->value,
                ],
                'created_at' => now(),
            ]);

            return $company;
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

        // Ensure company_owner always exists even if role_templates table was not seeded yet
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
     */
    protected function assignInitialOwner(Company $company, string $ownerEmail, ?string $ownerName = null): Membership
    {
        $user = User::whereRaw('LOWER(email) = ?', [strtolower($ownerEmail)])->first();

        if (! $user) {
            $resolvedName = $ownerName ?: explode('@', $ownerEmail)[0];
            $user = User::create([
                'name' => $resolvedName,
                'email' => strtolower($ownerEmail),
                'password' => bcrypt(Str::random(32)),
                'status' => UserStatus::Active,
                'email_verified_at' => now(),
            ]);
        }

        // Clear any previous owner flag in case one existed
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
                'joined_at' => now(),
            ]
        );

        $ownerRole = CompanyRole::where('company_id', $company->id)
            ->where('slug', 'company_owner')
            ->first();

        if ($ownerRole) {
            $membership->syncRoles([$ownerRole->id]);
        }

        return $membership;
    }

    /**
     * Generate a unique slug for a company based on its name.
     */
    protected function generateUniqueSlug(string $baseName): string
    {
        $baseSlug = Str::slug($baseName);
        if ($baseSlug === '') {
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
