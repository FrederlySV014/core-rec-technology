<?php

namespace App\Console\Commands;

use App\Modules\Companies\Models\Company;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Services\DatabaseBackupService;
use Illuminate\Console\Command;

class BackupSystemCommand extends Command
{
    protected $signature = 'db:backup-system
        {--company= : Respaldar únicamente el tenant indicado por slug}
        {--all-tenants : Respaldar base central y todos los tenants en estado Ready}';

    protected $description = 'Genera respaldos PostgreSQL con manifiesto SHA-256 para la base central y/o bases comerciales tenant.';

    public function handle(DatabaseBackupService $backupService): int
    {
        $slug = $this->option('company');

        if (is_string($slug) && trim($slug) !== '') {
            $company = Company::where('slug', trim($slug))->first();
            if (! $company) {
                $this->error("Empresa '{$slug}' no encontrada.");

                return self::FAILURE;
            }

            $res = $backupService->backupTenant($company);
            $this->info("Respaldo tenant [{$company->slug}] generado: {$res['path']} (SHA-256: {$res['sha256']})");

            return self::SUCCESS;
        }

        $centralRes = $backupService->backupCentral();
        $this->info("Respaldo central generado: {$centralRes['path']} (SHA-256: {$centralRes['sha256']})");

        if ($this->option('all-tenants')) {
            $companies = Company::where('technical_provisioning_status', ProvisioningStatus::Ready)->get();
            foreach ($companies as $company) {
                $res = $backupService->backupTenant($company);
                $this->info("Respaldo tenant [{$company->slug}] generado: {$res['path']}");
            }
        }

        return self::SUCCESS;
    }
}
