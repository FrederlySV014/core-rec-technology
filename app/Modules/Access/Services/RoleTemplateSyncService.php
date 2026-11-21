<?php

namespace App\Modules\Access\Services;

use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\RoleTemplate;
use App\Modules\Companies\Models\Company;

class RoleTemplateSyncService
{
    /**
     * Propagate missing permissions from central role_templates to materialized company_roles
     * without removing any custom permissions already granted to existing companies.
     *
     * @return array{companies_checked: int, roles_synced: int, permissions_attached: int}
     */
    public function sync(?Company $onlyCompany = null): array
    {
        $templates = RoleTemplate::with('permissions')->get()->keyBy('slug');
        $companiesQuery = Company::query();

        if ($onlyCompany !== null) {
            $companiesQuery->where('id', $onlyCompany->id);
        }

        $companiesChecked = 0;
        $rolesSynced = 0;
        $permissionsAttached = 0;

        foreach ($companiesQuery->get() as $company) {
            $companiesChecked++;

            $roles = CompanyRole::with('permissions')
                ->where('company_id', $company->id)
                ->get();

            foreach ($roles as $role) {
                /** @var RoleTemplate|null $template */
                $template = $templates->get($role->slug);
                if (! $template) {
                    continue;
                }

                $templatePermIds = $template->permissions->pluck('id')->all();
                $result = $role->permissions()->syncWithoutDetaching($templatePermIds);
                $attachedCount = count($result['attached']);

                if ($attachedCount > 0) {
                    $rolesSynced++;
                    $permissionsAttached += $attachedCount;
                }
            }
        }

        return [
            'companies_checked' => $companiesChecked,
            'roles_synced' => $rolesSynced,
            'permissions_attached' => $permissionsAttached,
        ];
    }
}
