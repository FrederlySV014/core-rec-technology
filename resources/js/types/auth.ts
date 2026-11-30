export type User = {
    id: number;
    name: string;
    email: string;
    avatar?: string;
    email_verified_at: string | null;
    two_factor_enabled?: boolean;
    created_at: string;
    updated_at: string;
    [key: string]: unknown;
};

export type PlatformAuthContext = {
    is_operator: boolean;
    permissions: string[];
};

export type CurrentCompanyAuthContext = {
    id: number;
    legal_name: string;
    trade_name: string | null;
    slug: string;
    logo_url?: string | null;
    is_owner: boolean;
    is_read_only: boolean;
    validity_status: string;
    enabled_modules: string[];
    effective_permissions: string[];
};

export type AuthorizedCompanyItem = {
    id: number;
    legal_name: string;
    trade_name: string | null;
    slug: string;
    tax_id_type: string;
    tax_id: string;
    logo_url: string | null;
    is_owner: boolean;
    provisioning_status: string;
};

export type Auth = {
    user: User;
    platform?: PlatformAuthContext;
    currentCompany?: CurrentCompanyAuthContext | null;
    authorizedCompanies?: AuthorizedCompanyItem[];
};

export type TwoFactorSetupData = {
    svg: string;
    url: string;
};

export type TwoFactorSecretKey = {
    secretKey: string;
};
