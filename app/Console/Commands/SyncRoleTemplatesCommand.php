<?php

namespace App\Console\Commands;

use App\Modules\Access\Services\RoleTemplateSyncService;
use App\Modules\Companies\Models\Company;
use Illuminate\Console\Command;

class SyncRoleTemplatesCommand extends Command
{
    protected $signature = 'iam:sync-role-templates {--company= : Optional company slug to scope sync}';

    protected $description = 'Propagate newly added permissions from central role_templates to existing company roles idempotently.';

    public function handle(RoleTemplateSyncService $syncService): int
    {
        $slug = $this->option('company');
        $company = null;

        if (is_string($slug) && trim($slug) !== '') {
            $company = Company::where('slug', trim($slug))->first();
            if (! $company) {
                $this->error("Empresa '{$slug}' no encontrada.");

                return self::FAILURE;
            }
        }

        $summary = $syncService->sync($company);

        $this->info(sprintf(
            'Sincronización completada: %d empresa(s) revisadas, %d rol(es) actualizados, %d permiso(s) añadidos.',
            $summary['companies_checked'],
            $summary['roles_synced'],
            $summary['permissions_attached']
        ));

        return self::SUCCESS;
    }
}
