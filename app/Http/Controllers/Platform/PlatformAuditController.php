<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Audit\Http\Requests\AuditIndexRequest;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Audit\Services\PlatformAuditService;
use App\Modules\Companies\Models\Company;
use Illuminate\Http\JsonResponse;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PlatformAuditController extends Controller
{
    public function __construct(
        protected PlatformAuditService $auditService,
    ) {}

    /**
     * Display the central forensic audit trail with filtering and single-query KPI summary.
     */
    public function index(AuditIndexRequest $request): Response|JsonResponse
    {
        $filters = $request->normalizedFilters();

        $logs = $this->auditService
            ->buildFilteredQuery($filters)
            ->paginate(30)
            ->withQueryString()
            ->through(fn (CentralAuditLog $log): array => $this->auditService->formatEntry($log));

        if ($request->wantsJson()) {
            return response()->json($logs);
        }

        $companies = Company::query()
            ->orderBy('legal_name')
            ->get(['id', 'legal_name', 'slug'])
            ->map(fn (Company $company): array => [
                'id' => $company->id,
                'legal_name' => $company->legal_name,
                'slug' => $company->slug,
            ])
            ->values()
            ->all();

        $actors = User::query()
            ->where(function ($q): void {
                $q->whereHas('platformRoles')
                    ->orWhereIn('id', CentralAuditLog::query()->whereNotNull('user_id')->select('user_id'));
            })
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name', 'email'])
            ->map(fn (User $user): array => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ])
            ->values()
            ->all();

        return Inertia::render('platform/audit/index', [
            'logs' => $logs,
            'companies' => $companies,
            'actors' => $actors,
            'stats' => $this->auditService->calculateStats(),
            'filters' => $filters,
        ]);
    }

    /**
     * Stream a sanitized CSV export of matching central audit events and self-audit the export.
     */
    public function export(AuditIndexRequest $request): StreamedResponse
    {
        $filters = $request->normalizedFilters();
        $actor = $request->user();

        CentralAuditLog::create([
            'user_id' => $actor instanceof User ? $actor->id : null,
            'company_id' => is_numeric($filters['company_id']) ? (int) $filters['company_id'] : null,
            'action' => 'platform.audit.exported',
            'auditable_type' => CentralAuditLog::class,
            'auditable_id' => 'export',
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'new_values' => [
                'filters' => $filters,
            ],
            'created_at' => now(),
        ]);

        $query = $this->auditService->buildFilteredQuery($filters)->limit(10000);
        $filename = 'central-audit-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($query): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }

            fwrite($out, "\xEF\xBB\xBF");

            fputcsv($out, [
                'ID',
                'Fecha (ISO 8601)',
                'Acción',
                'Severidad',
                'Actor',
                'Correo Actor',
                'Empresa',
                'Entidad',
                'ID Entidad',
                'IP',
                'User-Agent',
                'Valores Anteriores',
                'Valores Nuevos',
            ]);

            foreach ($query->cursor() as $log) {
                $oldJson = $log->old_values !== null
                    ? (json_encode($log->old_values, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '')
                    : '';
                $newJson = $log->new_values !== null
                    ? (json_encode($log->new_values, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '')
                    : '';

                fputcsv($out, [
                    (string) $log->id,
                    $log->created_at?->toIso8601String() ?? '',
                    $this->auditService->sanitizeCsvCell($log->action),
                    CentralAuditLog::resolveSeverity($log->action),
                    $this->auditService->sanitizeCsvCell($log->user->name ?? 'Sistema / CLI'),
                    $this->auditService->sanitizeCsvCell($log->user->email ?? ''),
                    $this->auditService->sanitizeCsvCell($log->company !== null ? "{$log->company->legal_name} ({$log->company->slug})" : 'Global Plataforma'),
                    $this->auditService->sanitizeCsvCell($log->auditable_type ?? ''),
                    $this->auditService->sanitizeCsvCell($log->auditable_id ?? ''),
                    $this->auditService->sanitizeCsvCell($log->ip_address ?? ''),
                    $this->auditService->sanitizeCsvCell($log->user_agent ?? ''),
                    $this->auditService->sanitizeCsvCell($oldJson),
                    $this->auditService->sanitizeCsvCell($newJson),
                ]);
            }

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }
}
