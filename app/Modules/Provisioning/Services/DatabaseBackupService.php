<?php

namespace App\Modules\Provisioning\Services;

use App\Modules\Companies\Models\Company;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Exceptions\ProvisioningException;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use RuntimeException;

class DatabaseBackupService
{
    public function __construct(
        protected TenantProvisioningService $provisioningService
    ) {}

    /**
     * Create a PostgreSQL backup of the central database with SHA-256 manifest.
     *
     * @return array{database: string, path: string, manifest_path: string, sha256: string, size_bytes: int}
     */
    public function backupCentral(?string $directory = null): array
    {
        $targetDir = $directory ?: storage_path('app/backups/central');
        File::ensureDirectoryExists($targetDir);

        $dbName = (string) config('database.connections.central.database');
        $host = (string) config('database.connections.central.host', '127.0.0.1');
        $port = (int) config('database.connections.central.port', 5432);
        $username = (string) config('database.connections.central.username', 'postgres');
        $password = (string) config('database.connections.central.password', '');

        $timestamp = now()->format('Ymd_His');
        $backupPath = rtrim($targetDir, DIRECTORY_SEPARATOR).DIRECTORY_SEPARATOR."central_{$dbName}_{$timestamp}.sql";

        $this->executePgDump($host, $port, $dbName, $username, $password, $backupPath);

        return $this->writeManifest($backupPath, [
            'scope' => 'central',
            'company_id' => null,
            'tax_id' => null,
            'database' => $dbName,
            'created_at' => now()->toIso8601String(),
        ]);
    }

    /**
     * Create a PostgreSQL backup of a provisioned tenant database with SHA-256 manifest.
     *
     * @return array{database: string, path: string, manifest_path: string, sha256: string, size_bytes: int}
     *
     * @throws ProvisioningException
     */
    public function backupTenant(Company $company, ?string $directory = null): array
    {
        if ($company->technical_provisioning_status !== ProvisioningStatus::Ready || ! $company->databaseConnection) {
            throw new ProvisioningException("La empresa [{$company->legal_name}] no cuenta con una base comercial aprovisionada en estado Ready.");
        }

        $targetDir = $directory ?: storage_path("app/backups/tenants/{$company->id}");
        File::ensureDirectoryExists($targetDir);

        $conn = $company->databaseConnection;
        $adminUser = (string) config('tenancy.provisioner.username', 'postgres');
        $adminPass = (string) config('tenancy.provisioner.password', '');

        $timestamp = now()->format('Ymd_His');
        $backupPath = rtrim($targetDir, DIRECTORY_SEPARATOR).DIRECTORY_SEPARATOR."tenant_{$company->id}_{$conn->database}_{$timestamp}.sql";

        $this->executePgDump($conn->host, (int) $conn->port, $conn->database, $adminUser, $adminPass, $backupPath);

        return $this->writeManifest($backupPath, [
            'scope' => 'tenant',
            'company_id' => $company->id,
            'company_slug' => $company->slug,
            'tax_id' => $company->tax_id,
            'database' => $conn->database,
            'created_at' => now()->toIso8601String(),
        ]);
    }

    /**
     * Verify backup file existence and SHA-256 checksum against its JSON manifest.
     *
     * @return array{valid: bool, sha256: string, expected_sha256: string|null, manifest: array<string, mixed>|null}
     */
    public function verifyBackupIntegrity(string $backupPath): array
    {
        if (! File::exists($backupPath)) {
            throw new RuntimeException("El archivo de respaldo no existe: {$backupPath}");
        }

        $actualHash = (string) hash_file('sha256', $backupPath);
        $manifestPath = $backupPath.'.manifest.json';

        if (! File::exists($manifestPath)) {
            return [
                'valid' => false,
                'sha256' => $actualHash,
                'expected_sha256' => null,
                'manifest' => null,
            ];
        }

        /** @var array<string, mixed>|null $manifest */
        $manifest = json_decode((string) File::get($manifestPath), true);
        $expectedHash = is_array($manifest) && isset($manifest['sha256']) && is_string($manifest['sha256'])
            ? $manifest['sha256']
            : null;

        return [
            'valid' => $expectedHash !== null && hash_equals($expectedHash, $actualHash),
            'sha256' => $actualHash,
            'expected_sha256' => $expectedHash,
            'manifest' => is_array($manifest) ? $manifest : null,
        ];
    }

    /**
     * Restore a verified tenant backup into its target company database,
     * preventing cross-company restores and re-enforcing least-privilege DML rules.
     *
     * @return array{restored: bool, database: string, company_id: int, sha256: string}
     *
     * @throws ProvisioningException
     */
    public function restoreTenant(Company $company, string $backupPath): array
    {
        if ($company->technical_provisioning_status !== ProvisioningStatus::Ready || ! $company->databaseConnection) {
            throw new ProvisioningException("La empresa [{$company->legal_name}] debe estar en estado Ready para restaurar su base comercial.");
        }

        $verification = $this->verifyBackupIntegrity($backupPath);
        if (! $verification['valid']) {
            throw new ProvisioningException('Fallo de integridad: el archivo de respaldo no coincide con su checksum SHA-256 o carece de manifiesto válido.');
        }

        $manifest = $verification['manifest'];
        $manifestCompanyId = is_array($manifest) && isset($manifest['company_id']) ? (int) $manifest['company_id'] : null;

        if ($manifestCompanyId !== null && $manifestCompanyId !== (int) $company->id) {
            throw new ProvisioningException(
                "Violación de aislamiento: el respaldo pertenece a la empresa ID [{$manifestCompanyId}] y no puede restaurarse en la empresa ID [{$company->id}]."
            );
        }

        $conn = $company->databaseConnection;
        $adminUser = (string) config('tenancy.provisioner.username', 'postgres');
        $adminPass = (string) config('tenancy.provisioner.password', '');

        $result = Process::env(['PGPASSWORD' => $adminPass])
            ->timeout(300)
            ->run([
                'psql',
                '-h', $conn->host,
                '-p', (string) $conn->port,
                '-U', $adminUser,
                '-d', $conn->database,
                '-v', 'ON_ERROR_STOP=1',
                '-f', $backupPath,
            ]);

        if (! $result->successful()) {
            throw new ProvisioningException('Error ejecutando restauración PostgreSQL: '.trim($result->errorOutput()));
        }

        // Re-enforce least-privilege DML permissions and tenant_identity immutability
        $dbPdo = $this->provisioningService->getDatabaseAdminPdo($conn->database);
        $this->provisioningService->grantErpPrivileges($dbPdo, $conn->app_username);

        return [
            'restored' => true,
            'database' => $conn->database,
            'company_id' => $company->id,
            'sha256' => $verification['sha256'],
        ];
    }

    /**
     * Write JSON integrity manifest alongside backup file.
     *
     * @param  array<string, mixed>  $metadata
     * @return array{database: string, path: string, manifest_path: string, sha256: string, size_bytes: int}
     */
    public function writeManifest(string $backupPath, array $metadata): array
    {
        $sha256 = (string) hash_file('sha256', $backupPath);
        $sizeBytes = (int) File::size($backupPath);
        $manifestPath = $backupPath.'.manifest.json';

        $payload = array_merge($metadata, [
            'sha256' => $sha256,
            'size_bytes' => $sizeBytes,
        ]);

        File::put($manifestPath, (string) json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));

        return [
            'database' => (string) ($metadata['database'] ?? ''),
            'path' => $backupPath,
            'manifest_path' => $manifestPath,
            'sha256' => $sha256,
            'size_bytes' => $sizeBytes,
        ];
    }

    protected function executePgDump(
        string $host,
        int $port,
        string $dbName,
        string $username,
        string $password,
        string $outputPath
    ): void {
        $result = Process::env(['PGPASSWORD' => $password])
            ->timeout(300)
            ->run([
                'pg_dump',
                '-h', $host,
                '-p', (string) $port,
                '-U', $username,
                '--clean',
                '--if-exists',
                '--no-owner',
                '--no-privileges',
                '-f', $outputPath,
                $dbName,
            ]);

        if (! $result->successful()) {
            throw new RuntimeException('Error ejecutando pg_dump: '.trim($result->errorOutput()));
        }
    }
}
