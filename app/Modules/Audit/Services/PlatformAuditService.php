<?php

namespace App\Modules\Audit\Services;

use App\Modules\Audit\Models\CentralAuditLog;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class PlatformAuditService
{
    /**
     * Build a filtered central audit query with escaped LIKE wildcards and whitelisted filters.
     *
     * @param  array{
     *     search: string,
     *     category: string,
     *     severity: string,
     *     company_id: string,
     *     user_id: string,
     *     date_from: string,
     *     date_to: string
     * }  $filters
     * @return Builder<CentralAuditLog>
     */
    public function buildFilteredQuery(array $filters): Builder
    {
        $query = CentralAuditLog::query()
            ->with(['user:id,name,email', 'company:id,legal_name,slug'])
            ->orderByDesc('id');

        if ($filters['category'] !== 'all') {
            $query->where('action', 'like', $filters['category'].'.%');
        }

        if ($filters['severity'] === 'critical') {
            $query->where(fn (Builder $q) => $this->applyCriticalFilter($q));
        } elseif ($filters['severity'] === 'warning') {
            $query->where(fn (Builder $q) => $this->applyWarningOnlyFilter($q));
        } elseif ($filters['severity'] === 'info') {
            $query->whereNot(fn (Builder $q) => $this->applyCriticalFilter($q))
                ->whereNot(fn (Builder $q) => $this->applyWarningMatchFilter($q));
        }

        if ($filters['company_id'] === 'global') {
            $query->whereNull('company_id');
        } elseif (is_numeric($filters['company_id'])) {
            $query->where('company_id', (int) $filters['company_id']);
        }

        if ($filters['user_id'] === 'system') {
            $query->whereNull('user_id');
        } elseif (is_numeric($filters['user_id'])) {
            $query->where('user_id', (int) $filters['user_id']);
        }

        if ($filters['date_from'] !== '') {
            $query->where('created_at', '>=', Carbon::parse($filters['date_from'])->startOfDay());
        }

        if ($filters['date_to'] !== '') {
            $query->where('created_at', '<=', Carbon::parse($filters['date_to'])->endOfDay());
        }

        if ($filters['search'] !== '') {
            $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], strtolower($filters['search']));
            $like = '%'.$escaped.'%';

            $query->where(function (Builder $q) use ($like): void {
                $q->whereRaw("LOWER(action) LIKE ? ESCAPE '\\'", [$like])
                    ->orWhereRaw("LOWER(COALESCE(auditable_type, '')) LIKE ? ESCAPE '\\'", [$like])
                    ->orWhereRaw("LOWER(COALESCE(auditable_id, '')) LIKE ? ESCAPE '\\'", [$like])
                    ->orWhereRaw("LOWER(COALESCE(ip_address, '')) LIKE ? ESCAPE '\\'", [$like])
                    ->orWhereHas('user', function (Builder $uq) use ($like): void {
                        $uq->whereRaw("LOWER(name) LIKE ? ESCAPE '\\'", [$like])
                            ->orWhereRaw("LOWER(email) LIKE ? ESCAPE '\\'", [$like]);
                    })
                    ->orWhereHas('company', function (Builder $cq) use ($like): void {
                        $cq->whereRaw("LOWER(legal_name) LIKE ? ESCAPE '\\'", [$like])
                            ->orWhereRaw("LOWER(slug) LIKE ? ESCAPE '\\'", [$like]);
                    });
            });
        }

        return $query;
    }

    /**
     * Compute all dashboard KPI counts for central audit logs in a single SQL query.
     *
     * @return array{
     *     total_events: int,
     *     platform_events: int,
     *     tenant_events: int,
     *     company_events: int,
     *     auth_events: int,
     *     security_alerts_24h: int
     * }
     */
    public function calculateStats(): array
    {
        $placeholders = implode(', ', array_fill(0, count(CentralAuditLog::CRITICAL_ACTIONS), '?'));
        $cutoff24h = now()->subHours(24)->toDateTimeString();

        $criticalSql = "(action IN ({$placeholders})"
            ." OR action LIKE '%.failed%'"
            ." OR action LIKE '%.revoked%'"
            ." OR action LIKE '%.voided%'"
            ." OR action LIKE '%.deleted%'"
            ." OR action LIKE '%.disabled%'"
            ." OR action LIKE '%.lockout%')";

        $bindings = array_merge(CentralAuditLog::CRITICAL_ACTIONS, [$cutoff24h]);

        $row = DB::connection('central')
            ->table('central_audit_logs')
            ->selectRaw(
                "COUNT(*) AS total_events,
                COALESCE(SUM(CASE WHEN action LIKE 'platform.%' THEN 1 ELSE 0 END), 0) AS platform_events,
                COALESCE(SUM(CASE WHEN action LIKE 'tenant.%' THEN 1 ELSE 0 END), 0) AS tenant_events,
                COALESCE(SUM(CASE WHEN action LIKE 'company.%' THEN 1 ELSE 0 END), 0) AS company_events,
                COALESCE(SUM(CASE WHEN action LIKE 'auth.%' THEN 1 ELSE 0 END), 0) AS auth_events,
                COALESCE(SUM(CASE WHEN {$criticalSql} AND created_at >= ? THEN 1 ELSE 0 END), 0) AS security_alerts_24h",
                $bindings
            )
            ->first();

        return [
            'total_events' => (int) ($row->total_events ?? 0),
            'platform_events' => (int) ($row->platform_events ?? 0),
            'tenant_events' => (int) ($row->tenant_events ?? 0),
            'company_events' => (int) ($row->company_events ?? 0),
            'auth_events' => (int) ($row->auth_events ?? 0),
            'security_alerts_24h' => (int) ($row->security_alerts_24h ?? 0),
        ];
    }

    /**
     * Format a single CentralAuditLog entry for API/Inertia output.
     *
     * @return array<string, mixed>
     */
    public function formatEntry(CentralAuditLog $log): array
    {
        return [
            'id' => $log->id,
            'action' => $log->action,
            'severity' => CentralAuditLog::resolveSeverity($log->action),
            'user' => $log->user ? [
                'id' => $log->user->id,
                'name' => $log->user->name,
                'email' => $log->user->email,
            ] : null,
            'company' => $log->company ? [
                'id' => $log->company->id,
                'legal_name' => $log->company->legal_name,
                'slug' => $log->company->slug,
            ] : null,
            'auditable_type' => $log->auditable_type,
            'auditable_id' => $log->auditable_id,
            'ip_address' => $log->ip_address,
            'user_agent' => $log->user_agent,
            'old_values' => $log->old_values,
            'new_values' => $log->new_values,
            'created_at' => $log->created_at?->toIso8601String(),
        ];
    }

    /**
     * Neutralize spreadsheet CSV formula injection on exported free-text fields.
     */
    public function sanitizeCsvCell(string $value): string
    {
        if ($value === '') {
            return '';
        }

        if (in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$value;
        }

        return $value;
    }

    /**
     * Match critical actions in SQL aligned with CentralAuditLog::resolveSeverity().
     *
     * @param  Builder<CentralAuditLog>  $query
     */
    protected function applyCriticalFilter(Builder $query): void
    {
        $query->whereIn('action', CentralAuditLog::CRITICAL_ACTIONS)
            ->orWhere('action', 'like', '%.failed%')
            ->orWhere('action', 'like', '%.revoked%')
            ->orWhere('action', 'like', '%.voided%')
            ->orWhere('action', 'like', '%.deleted%')
            ->orWhere('action', 'like', '%.disabled%')
            ->orWhere('action', 'like', '%.lockout%');
    }

    /**
     * Match warning actions excluding critical matches.
     *
     * @param  Builder<CentralAuditLog>  $query
     */
    protected function applyWarningOnlyFilter(Builder $query): void
    {
        $query->whereNot(fn (Builder $q) => $this->applyCriticalFilter($q))
            ->where(fn (Builder $q) => $this->applyWarningMatchFilter($q));
    }

    /**
     * Match warning action markers in SQL.
     *
     * @param  Builder<CentralAuditLog>  $query
     */
    protected function applyWarningMatchFilter(Builder $query): void
    {
        $query->whereIn('action', CentralAuditLog::WARNING_ACTIONS)
            ->orWhere('action', 'like', '%.suspended%')
            ->orWhere('action', 'like', '%.terminated%')
            ->orWhere('action', 'like', '%.retried%')
            ->orWhere('action', 'like', '%.resent%')
            ->orWhere('action', 'like', '%.corrected%')
            ->orWhere('action', 'like', '%.status_changed%');
    }
}
