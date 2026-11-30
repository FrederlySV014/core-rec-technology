import { Link, usePage } from '@inertiajs/react';
import { Building2, Check, ChevronsUpDown, LayoutGrid } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import { dashboard } from '@/routes';
import type { Auth } from '@/types';

export const LAST_COMPANY_STORAGE_KEY = 'rec_last_company_slug';

function saveLastCompanySlug(slug: string): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(LAST_COMPANY_STORAGE_KEY, slug);
    } catch {
        // Ignore storage restrictions in private browsing
    }
}

export function CompanySwitcher() {
    const { auth } = usePage<{ auth: Auth }>().props;
    const companies = auth?.authorizedCompanies ?? [];
    const currentCompany = auth?.currentCompany ?? null;

    if (companies.length === 0) {
        return null;
    }

    const activeLabel = currentCompany
        ? currentCompany.trade_name || currentCompany.legal_name
        : companies.length === 1
          ? companies[0].trade_name || companies[0].legal_name
          : `Cambiar empresa (${companies.length})`;

    const activeSublabel = currentCompany
        ? currentCompany.legal_name
        : companies.length === 1
          ? `${companies[0].tax_id_type}: ${companies[0].tax_id}`
          : 'Empresas autorizadas';

    const activeLogo = currentCompany?.logo_url ?? null;

    return (
        <SidebarMenu>
            <SidebarMenuItem>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <SidebarMenuButton
                            size="lg"
                            className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                        >
                            {activeLogo ? (
                                <img
                                    src={activeLogo}
                                    alt={activeLabel}
                                    className="size-8 shrink-0 rounded-md border object-cover"
                                />
                            ) : (
                                <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
                                    <Building2 className="size-4" />
                                </div>
                            )}
                            <div className="grid flex-1 text-left text-sm leading-tight">
                                <span className="truncate font-semibold">
                                    {activeLabel}
                                </span>
                                <span className="truncate text-xs text-muted-foreground">
                                    {activeSublabel}
                                </span>
                            </div>
                            <ChevronsUpDown className="ml-auto size-4" />
                        </SidebarMenuButton>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                        className="w-[--radix-dropdown-menu-trigger-width] min-w-64 rounded-lg"
                        align="start"
                        sideOffset={4}
                    >
                        <DropdownMenuLabel className="text-xs text-muted-foreground">
                            Empresas Comerciales ({companies.length})
                        </DropdownMenuLabel>
                        {companies.map((company) => {
                            const isCurrent =
                                currentCompany?.slug === company.slug;
                            const displayName =
                                company.trade_name || company.legal_name;

                            return (
                                <DropdownMenuItem
                                    key={company.id}
                                    asChild
                                    className="cursor-pointer gap-2 p-2"
                                >
                                    <Link
                                        href={`/app/${company.slug}`}
                                        onClick={() =>
                                            saveLastCompanySlug(company.slug)
                                        }
                                    >
                                        {company.logo_url ? (
                                            <img
                                                src={company.logo_url}
                                                alt={displayName}
                                                className="size-6 shrink-0 rounded border object-cover"
                                            />
                                        ) : (
                                            <div className="flex size-6 shrink-0 items-center justify-center rounded border bg-muted text-muted-foreground">
                                                <Building2 className="size-3.5" />
                                            </div>
                                        )}
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-1.5">
                                                <span className="truncate text-xs font-medium">
                                                    {displayName}
                                                </span>
                                                {company.is_owner && (
                                                    <Badge
                                                        variant="secondary"
                                                        className="px-1 py-0 text-[10px]"
                                                    >
                                                        Titular
                                                    </Badge>
                                                )}
                                            </div>
                                            <div className="truncate text-[11px] text-muted-foreground">
                                                {company.tax_id_type}:{' '}
                                                {company.tax_id}
                                            </div>
                                        </div>
                                        {isCurrent && (
                                            <Check className="size-4 shrink-0 text-primary" />
                                        )}
                                    </Link>
                                </DropdownMenuItem>
                            );
                        })}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            asChild
                            className="cursor-pointer gap-2 p-2"
                        >
                            <Link href={dashboard()}>
                                <LayoutGrid className="size-4 text-muted-foreground" />
                                <span className="text-xs font-medium">
                                    Ver todas mis empresas
                                </span>
                            </Link>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </SidebarMenuItem>
        </SidebarMenu>
    );
}
