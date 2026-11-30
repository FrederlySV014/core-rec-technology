export interface CentralHealth {
    healthy: boolean;
    latency_ms: number;
    pg_version: string;
    tenant_migration_files: number;
    pending_jobs_count: number;
    failed_jobs_count: number;
}

export interface AutomationPulse {
    billing_cycle_last_run: string | null;
    dunning_last_run: string | null;
    fleet_migrations_last_run: string | null;
}

export interface FleetSummary {
    total: number;
    ready: number;
    pending: number;
    provisioning: number;
    failed: number;
    suspended_dunning: number;
}

export interface FleetTenantItem {
    id: number;
    legal_name: string;
    slug: string;
    administrative_status: string;
    status_reason: string | null;
    provisioning_status: string;
    database: string | null;
    host: string | null;
    last_stage: string | null;
    last_log_status: string | null;
    last_log_at: string | null;
    last_error: string | null;
}

export interface FailedJobItem {
    id: number;
    uuid: string;
    connection: string;
    queue: string;
    failed_at: string;
    exception_excerpt: string;
}

export interface PlatformOperationsPermissions {
    manage_provisioning: boolean;
    retry_provisioning: boolean;
    manage_billing: boolean;
}

export interface PlatformOperationsPageProps {
    central_health: CentralHealth;
    automation_pulse: AutomationPulse;
    fleet_summary: FleetSummary;
    tenants: FleetTenantItem[];
    failed_jobs: FailedJobItem[];
    can: PlatformOperationsPermissions;
}

export function formatDateTime(iso: string | null): string {
    if (!iso) return 'Sin ejecución';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('es-PE', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });
}
