<?php

namespace App\Console\Commands;

use App\Modules\Companies\Models\Company;
use App\Modules\Provisioning\Services\DatabaseBackupService;
use Illuminate\Console\Command;

class RestoreTenantCommand extends Command
{
    protected $signature = 'db:restore-tenant {slug : Slug de la empresa destino} {path : Ruta absoluta del respaldo .sql} {--force : Omitir confirmación interactiva}';

    protected $description = 'Restaura un respaldo verificado en la base comercial de una empresa, validando integridad SHA-256 y aislamiento.';

    public function handle(DatabaseBackupService $backupService): int
    {
        $slug = (string) $this->argument('slug');
        $path = (string) $this->argument('path');

        $company = Company::where('slug', $slug)->first();
        if (! $company) {
            $this->error("Empresa '{$slug}' no encontrada.");

            return self::FAILURE;
        }

        if (! $this->option('force') && ! $this->confirm("¿Restaurar la base comercial de '{$company->legal_name}' desde {$path}?")) {
            $this->warn('Restauración cancelada.');

            return self::SUCCESS;
        }

        $result = $backupService->restoreTenant($company, $path);
        $this->info("Restauración completada en [{$result['database']}] (empresa ID {$result['company_id']}, SHA-256 verificado).");

        return self::SUCCESS;
    }
}
