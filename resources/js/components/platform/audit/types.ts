export type AuditSeverity = 'critical' | 'warning' | 'info';

export interface AuditActor {
    id: number;
    name: string;
    email: string;
}

export interface AuditCompany {
    id: number;
    legal_name: string;
    slug: string;
}

export interface AuditLogEntry {
    id: number;
    action: string;
    severity: AuditSeverity;
    user: AuditActor | null;
    company: AuditCompany | null;
    auditable_type: string | null;
    auditable_id: string | null;
    ip_address: string | null;
    user_agent: string | null;
    old_values: Record<string, unknown> | null;
    new_values: Record<string, unknown> | null;
    created_at: string | null;
}

export interface PaginatedAuditLogs {
    data: AuditLogEntry[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
}

export interface AuditStats {
    total_events: number;
    platform_events: number;
    tenant_events: number;
    company_events: number;
    auth_events: number;
    security_alerts_24h: number;
}

export interface AuditFilters {
    search: string;
    category: string;
    severity: string;
    company_id: string;
    user_id: string;
    date_from: string;
    date_to: string;
}

export interface AuditCompanyOption {
    id: number;
    legal_name: string;
    slug: string;
}

export interface AuditActorOption {
    id: number;
    name: string;
    email: string;
}

export interface PlatformAuditPageProps {
    logs: PaginatedAuditLogs;
    companies?: AuditCompanyOption[];
    actors?: AuditActorOption[];
    stats?: AuditStats;
    filters?: AuditFilters;
}

export interface FieldDiffRow {
    key: string;
    kind: 'added' | 'removed' | 'changed' | 'unchanged';
    before: unknown;
    after: unknown;
}

export const SELECT_CLASS =
    'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50';

export function formatDateTime(iso: string | null): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('es-PE', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });
}

export function shortModelName(fqcn: string | null | undefined): string {
    if (!fqcn) return 'Sistema';
    const parts = fqcn.split('\\');
    return parts[parts.length - 1] || fqcn;
}

export function formatJsonValue(value: unknown): string {
    if (value === undefined) return '—';
    if (value === null) return 'null';
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') {
        return String(value);
    }
    return JSON.stringify(value, null, 2);
}

export function computeFieldDiffs(
    oldValues: Record<string, unknown> | null,
    newValues: Record<string, unknown> | null,
): FieldDiffRow[] {
    const oldObj = oldValues ?? {};
    const newObj = newValues ?? {};
    const keys = Array.from(
        new Set([...Object.keys(oldObj), ...Object.keys(newObj)]),
    ).sort();

    return keys.map((key) => {
        const hasOld = Object.prototype.hasOwnProperty.call(oldObj, key);
        const hasNew = Object.prototype.hasOwnProperty.call(newObj, key);
        const before = hasOld ? oldObj[key] : undefined;
        const after = hasNew ? newObj[key] : undefined;

        if (!hasOld && hasNew) {
            return { key, kind: 'added', before, after };
        }
        if (hasOld && !hasNew) {
            return { key, kind: 'removed', before, after };
        }
        if (JSON.stringify(before) !== JSON.stringify(after)) {
            return { key, kind: 'changed', before, after };
        }
        return { key, kind: 'unchanged', before, after };
    });
}
