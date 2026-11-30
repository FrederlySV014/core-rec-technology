export interface PlatformPermissionItem {
    id: number;
    name: string;
    slug: string;
    description?: string | null;
}

export interface PlatformRoleItem {
    id: number;
    name: string;
    slug: string;
    description: string;
    is_system: boolean;
    is_immutable: boolean;
    users_count: number;
    permissions: PlatformPermissionItem[];
}

export interface OperatorRoleItem {
    id: number;
    name: string;
    slug: string;
    description: string;
    is_system: boolean;
    is_immutable: boolean;
    assigned_at: string | null;
    suspended_at: string | null;
    permissions: PlatformPermissionItem[];
}

export interface StaffOperatorItem {
    id: number;
    name: string;
    email: string;
    global_status: string;
    is_platform_suspended: boolean;
    is_super_admin: boolean;
    has_manage_capability: boolean;
    is_last_active_admin: boolean;
    is_current_user: boolean;
    email_verified_at: string | null;
    two_factor_enabled: boolean;
    two_factor_confirmed_at: string | null;
    active_sessions_count: number;
    last_activity_at: string | null;
    memberships_count: number;
    effective_permissions: PlatformPermissionItem[];
    roles: OperatorRoleItem[];
}

export interface StaffSummary {
    total_operators: number;
    active_operators: number;
    suspended_operators: number;
    pending_two_factor: number;
    unverified_email: number;
    active_admins: number;
    total_roles: number;
}

export interface StaffPagination {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
}

export interface StaffFilters {
    search: string;
    status: string;
    role: string;
}

export interface PlatformStaffPageProps {
    operators: StaffOperatorItem[];
    platformRoles: PlatformRoleItem[];
    platformPermissions: PlatformPermissionItem[];
    summary: StaffSummary;
    pagination: StaffPagination;
    filters: StaffFilters;
    canManage: boolean;
    canManageRoles: boolean;
    actorPermissionSlugs: string[];
}

export const SELECT_CLASS =
    'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50';

export const TEXTAREA_CLASS =
    'flex min-h-[84px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50';

export function formatDateTimeDisplay(iso: string | null): string {
    if (!iso) return 'Sin registro';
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
