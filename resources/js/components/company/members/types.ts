export interface CompanyRoleOption {
    id: number;
    name: string;
    slug: string;
    is_system: boolean;
    description?: string | null;
}

export interface CompanyLocationOption {
    id: number;
    name: string;
    code: string | null;
    is_primary: boolean;
}

export interface CompanyMemberItem {
    id: number;
    is_owner: boolean;
    is_current_user: boolean;
    default_location_id: number | null;
    default_location: CompanyLocationOption | null;
    user: {
        id: number;
        name: string;
        email: string;
        email_verified?: boolean;
        two_factor_enabled?: boolean;
    };
    status: 'active' | 'suspended' | 'revoked' | string;
    joined_at: string | null;
    roles: CompanyRoleOption[];
}

export interface CompanyInvitationItem {
    id: number;
    email: string;
    status: 'pending' | 'accepted' | 'expired' | 'cancelled' | string;
    expires_at: string;
    role_ids: number[] | null;
    default_location_id: number | null;
    default_location_name: string | null;
    invited_by: string | null;
}

export interface MemberLimits {
    active_members_count: number;
    suspended_members_count: number;
    revoked_members_count: number;
    pending_invitations_count: number;
    occupied_seats: number;
    max_users: number | null;
    can_invite_more: boolean;
}

export interface MemberPermissions {
    can_invite: boolean;
    can_assign_roles: boolean;
    can_suspend: boolean;
    can_reactivate: boolean;
    can_revoke: boolean;
    can_transfer_ownership: boolean;
    is_expired: boolean;
}

export interface PendingOwnershipTransfer {
    id: number;
    target_user: {
        id: number;
        name: string;
        email: string;
    };
    current_owner: {
        id: number;
        name: string;
    };
    expires_at: string;
}
