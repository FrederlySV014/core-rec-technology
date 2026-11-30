<?php

namespace App\Modules\Provisioning\Services;

use App\Models\User;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Licensing\Services\PlatformDunningService;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use Throwable;

class PlatformFleetOperationsService
{
    public function __construct(
        protected TenantProvisioningService $provisioningService,
    ) {}

    /**
     * Gather central database health, queue failures, automation pulse, and multi-tenant fleet overview.
     *
     * @return array<string, mixed>
     */
    public function getHealthOverview(): array
    {
        $dbHealthy = false;
        $latencyMs = 0.0;
        $pgVersion = 'Desconocida';

        try {
            $start = microtime(true);
            $versionRow = DB::connection('central')->selectOne('SELECT version() AS ver');
            $latencyMs = round((microtime(true) - $start) * 1000, 2);
            $dbHealthy = true;
            if ($versionRow !== null && isset($versionRow->ver) && is_string($versionRow->ver)) {
                $parts = explode(',', $versionRow->ver);
                $pgVersion = trim($parts[0]);
            }
        } catch (Throwable) {
            $dbHealthy = false;
        }

        $pendingJobsCount = Schema::connection('central')->hasTable('jobs')
            ? DB::connection('central')->table('jobs')->count()
            : 0;

        $failedJobsCount = 0;
        $failedJobs = [];
        if (Schema::connection('central')->hasTable('failed_jobs')) {
            $failedJobsCount = DB::connection('central')->table('failed_jobs')->count();
            $failedJobs = DB::connection('central')
                ->table('failed_jobs')
                ->orderByDesc('id')
                ->limit(15)
                ->get(['id', 'uuid', 'connection', 'queue', 'failed_at', 'exception'])
                ->map(function (object $row): array {
                    $rawException = is_string($row->exception ?? null) ? $row->exception : '';
                    $firstLine = trim(strtok($rawException, "\n") ?: $rawException);

                    return [
                        'id' => (int) ($row->id ?? 0),
                        'uuid' => (string) ($row->uuid ?? ''),
                        'connection' => (string) ($row->connection ?? ''),
                        'queue' => (string) ($row->queue ?? ''),
                        'failed_at' => (string) ($row->failed_at ?? ''),
                        'exception_excerpt' => mb_substr($firstLine, 0, 220),
                    ];
                })
                ->values()
                ->all();
        }

        $pulseRows = CentralAuditLog::query()
            ->select('action', DB::raw('MAX(created_at) as last_run_at'))
            ->whereIn('action', [
                'platform.billing.cycle_executed',
                'platform.billing.dunning_executed',
                'platform.fleet.migrations_executed',
            ])
            ->groupBy('action')
            ->get()
            ->keyBy('action');

        $automationPulse = [
            'billing_cycle_last_run' => $pulseRows['platform.billing.cycle_executed']->last_run_at ?? null,
            'dunning_last_run' => $pulseRows['platform.billing.dunning_executed']->last_run_at ?? null,
            'fleet_migrations_last_run' => $pulseRows['platform.fleet.migrations_executed']->last_run_at ?? null,
        ];

        $tenantMigrationFiles = glob(database_path('migrations/tenant/*.php'));
        $tenantMigrationsCount = is_array($tenantMigrationFiles) ? count($tenantMigrationFiles) : 0;

        $companies = Company::query()
            ->with([
                'databaseConnection',
                'provisioningLogs' => fn ($q) => $q->latest('id')->limit(1),
            ])
            ->orderBy('legal_name')
            ->get();

        $summary = [
            'total' => $companies->count(),
            'ready' => 0,
            'pending' => 0,
            'provisioning' => 0,
            'failed' => 0,
            'suspended_dunning' => 0,
        ];

        $tenants = $companies->map(function (Company $company) use (&$summary): array {
            $provStatus = $company->technical_provisioning_status->value;
            if (array_key_exists($provStatus, $summary)) {
                $summary[$provStatus]++;
            }

            if (
                $company->administrative_status === CompanyStatus::Suspended
                && str_starts_with((string) $company->status_reason, PlatformDunningService::DUNNING_REASON_PREFIX)
            ) {
                $summary['suspended_dunning']++;
            }

            $conn = $company->databaseConnection;
            $lastLog = $company->provisioningLogs->first();

            return [
                'id' => $company->id,
                'legal_name' => $company->legal_name,
                'slug' => $company->slug,
                'administrative_status' => $company->administrative_status->value,
                'status_reason' => $company->status_reason,
                'provisioning_status' => $provStatus,
                'database' => $conn?->database,
                'host' => $conn?->host,
                'last_stage' => $lastLog?->stage?->value,
                'last_log_status' => $lastLog?->status?->value,
                'last_log_at' => $lastLog?->finished_at?->toIso8601String() ?? $lastLog?->started_at?->toIso8601String(),
                'last_error' => $lastLog?->error_message,
            ];
        })->values()->all();

        return [
            'central_health' => [
                'healthy' => $dbHealthy,
                'latency_ms' => $latencyMs,
                'pg_version' => $pgVersion,
                'tenant_migration_files' => $tenantMigrationsCount,
                'pending_jobs_count' => $pendingJobsCount,
                'failed_jobs_count' => $failedJobsCount,
            ],
            'automation_pulse' => $automationPulse,
            'fleet_summary' => $summary,
            'tenants' => $tenants,
            'failed_jobs' => $failedJobs,
        ];
    }

    /**
     * Execute pending tenant migrations sequentially across all Ready tenant databases.
     *
     * @return array{
     *     total: int,
     *     succeeded: int,
     *     failed: int,
     *     errors: list<array{company_id: int, legal_name: string, message: string}>
     * }
     */
    public function migrateAllReadyTenants(?User $actor = null): array
    {
        $readyCompanies = Company::query()
            ->with('databaseConnection')
            ->where('technical_provisioning_status', ProvisioningStatus::Ready->value)
            ->orderBy('id')
            ->get();

        $total = 0;
        $succeeded = 0;
        $failed = 0;
        /** @var list<array{company_id: int, legal_name: string, message: string}> $errors */
        $errors = [];

        foreach ($readyCompanies as $company) {
            if ($company->databaseConnection === null) {
                continue;
            }

            $total++;

            try {
                $this->provisioningService->migrateTenantDatabase($company, $actor);
                $succeeded++;
            } catch (Throwable $e) {
                $failed++;
                $errors[] = [
                    'company_id' => $company->id,
                    'legal_name' => $company->legal_name,
                    'message' => mb_substr($e->getMessage(), 0, 220),
                ];
            }
        }

        CentralAuditLog::create([
            'user_id' => $actor?->id,
            'company_id' => null,
            'action' => 'platform.fleet.migrations_executed',
            'auditable_type' => Company::class,
            'auditable_id' => 'fleet',
            'new_values' => [
                'total' => $total,
                'succeeded' => $succeeded,
                'failed' => $failed,
                'errors' => $errors,
            ],
            'created_at' => now(),
        ]);

        return [
            'total' => $total,
            'succeeded' => $succeeded,
            'failed' => $failed,
            'errors' => $errors,
        ];
    }

    /**
     * Retry a failed queued job by UUID and record a central audit entry.
     *
     * @throws ValidationException
     */
    public function retryFailedJob(string $uuid, ?User $actor = null): void
    {
        $row = Schema::connection('central')->hasTable('failed_jobs')
            ? DB::connection('central')->table('failed_jobs')->where('uuid', $uuid)->first()
            : null;

        if ($row === null) {
            throw ValidationException::withMessages([
                'job' => "No se encontró el job fallido con UUID [{$uuid}].",
            ]);
        }

        Artisan::call('queue:retry', ['id' => [$uuid]]);

        CentralAuditLog::create([
            'user_id' => $actor?->id,
            'company_id' => null,
            'action' => 'platform.fleet.job_retried',
            'auditable_type' => 'failed_jobs',
            'auditable_id' => $uuid,
            'new_values' => [
                'uuid' => $uuid,
                'queue' => $row->queue ?? null,
            ],
            'created_at' => now(),
        ]);
    }

    /**
     * Permanently discard a failed queued job by UUID and record a central audit entry.
     *
     * @throws ValidationException
     */
    public function forgetFailedJob(string $uuid, ?User $actor = null): void
    {
        $row = Schema::connection('central')->hasTable('failed_jobs')
            ? DB::connection('central')->table('failed_jobs')->where('uuid', $uuid)->first()
            : null;

        if ($row === null) {
            throw ValidationException::withMessages([
                'job' => "No se encontró el job fallido con UUID [{$uuid}].",
            ]);
        }

        Artisan::call('queue:forget', ['id' => $uuid]);

        CentralAuditLog::create([
            'user_id' => $actor?->id,
            'company_id' => null,
            'action' => 'platform.fleet.job_forgotten',
            'auditable_type' => 'failed_jobs',
            'auditable_id' => $uuid,
            'new_values' => [
                'uuid' => $uuid,
                'queue' => $row->queue ?? null,
            ],
            'created_at' => now(),
        ]);
    }
}
