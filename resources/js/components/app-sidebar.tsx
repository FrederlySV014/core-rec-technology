import { Link, usePage } from '@inertiajs/react';
import {
    Banknote,
    Building2,
    FileCheck2,
    Globe,
    KeyRound,
    LayoutGrid,
    Package,
    ScrollText,
    ShieldCheck,
    ShoppingCart,
    Truck,
    UserCheck,
    UserCog,
    Users,
    Warehouse,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { NavMain } from '@/components/nav-main';
import { NavUser } from '@/components/nav-user';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import { dashboard } from '@/routes';
import type { Auth, NavItem } from '@/types';

export function AppSidebar() {
    const { auth } = usePage<{ auth: Auth }>().props;
    const platformPerms = auth?.platform?.permissions ?? [];
    const currentCompany = auth?.currentCompany ?? null;

    const isPlatformOperator = Boolean(auth?.platform?.is_operator);

    const generalNavItems: NavItem[] = [
        {
            title: isPlatformOperator
                ? 'Panel de Control Core'
                : 'Selección de Empresa',
            href: dashboard(),
            icon: LayoutGrid,
        },
    ];

    const platformNavItems: NavItem[] = [];

    if (auth?.platform?.is_operator) {
        if (platformPerms.includes('platform.companies.view')) {
            platformNavItems.push({
                title: 'Empresas y Bases',
                href: '/platform/companies',
                icon: Building2,
            });
        }
        if (platformPerms.includes('platform.licenses.view')) {
            platformNavItems.push({
                title: 'Licencias y Módulos',
                href: '/platform/licenses',
                icon: KeyRound,
            });
        }
        if (platformPerms.includes('platform.billing.view')) {
            platformNavItems.push({
                title: 'Finanzas y Planes',
                href: '/platform/billing',
                icon: Banknote,
            });
        }
        if (platformPerms.includes('platform.staff.view')) {
            platformNavItems.push({
                title: 'Personal del Core',
                href: '/platform/staff',
                icon: UserCog,
            });
        }
        if (platformPerms.includes('platform.audit.view')) {
            platformNavItems.push({
                title: 'Auditoría Central',
                href: '/platform/audit',
                icon: ScrollText,
            });
        }
    }

    const companyNavItems: NavItem[] = [];

    if (currentCompany) {
        const companyPerms = currentCompany.effective_permissions ?? [];
        const enabledModules = currentCompany.enabled_modules ?? [];

        companyNavItems.push({
            title: 'Espacio Comercial',
            href: `/app/${currentCompany.slug}`,
            icon: Building2,
        });

        if (
            enabledModules.includes('inventory') &&
            companyPerms.includes('inventory.products.view')
        ) {
            companyNavItems.push({
                title: 'Catálogo de Productos',
                href: `/app/${currentCompany.slug}/catalog`,
                icon: Package,
            });
        }

        if (
            enabledModules.includes('inventory') &&
            companyPerms.includes('inventory.stock.view')
        ) {
            companyNavItems.push({
                title: 'Inventario & Kardex',
                href: `/app/${currentCompany.slug}/inventory`,
                icon: Warehouse,
            });
        }

        if (
            enabledModules.includes('purchases') &&
            companyPerms.includes('purchases.orders.view')
        ) {
            companyNavItems.push({
                title: 'Compras y Proveedores',
                href: `/app/${currentCompany.slug}/purchases`,
                icon: Truck,
            });
        }

        if (
            enabledModules.includes('sales') &&
            companyPerms.includes('sales.orders.view')
        ) {
            companyNavItems.push({
                title: 'Ventas & Terminal POS',
                href: `/app/${currentCompany.slug}/sales`,
                icon: ShoppingCart,
            });
        }

        if (
            enabledModules.includes('sales') &&
            companyPerms.includes('sales.customers.view')
        ) {
            companyNavItems.push({
                title: 'Clientes Comerciales',
                href: `/app/${currentCompany.slug}/customers`,
                icon: UserCheck,
            });
        }

        if (
            enabledModules.includes('sunat_billing') &&
            companyPerms.includes('billing.invoices.view')
        ) {
            companyNavItems.push({
                title: 'Facturación SUNAT',
                href: `/app/${currentCompany.slug}/billing`,
                icon: FileCheck2,
            });
        }

        if (
            enabledModules.includes('storefront_api') &&
            companyPerms.includes('storefront.api.manage')
        ) {
            companyNavItems.push({
                title: 'API Tienda Virtual',
                href: `/app/${currentCompany.slug}/integrations/storefront`,
                icon: Globe,
            });
        }

        if (companyPerms.includes('commercial.members.view')) {
            companyNavItems.push({
                title: 'Miembros y Accesos',
                href: `/app/${currentCompany.slug}/members`,
                icon: Users,
            });
        }

        if (companyPerms.includes('commercial.roles.view')) {
            companyNavItems.push({
                title: 'Roles Empresariales',
                href: `/app/${currentCompany.slug}/roles`,
                icon: ShieldCheck,
            });
        }
    }

    return (
        <Sidebar collapsible="icon" variant="inset">
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild>
                            <Link href={dashboard()} prefetch>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent className="gap-4">
                <NavMain items={generalNavItems} label="General" />

                {platformNavItems.length > 0 && (
                    <NavMain
                        items={platformNavItems}
                        label="Core Administrativo"
                    />
                )}

                {currentCompany && companyNavItems.length > 0 && (
                    <NavMain
                        items={companyNavItems}
                        label={`Empresa: ${currentCompany.trade_name || currentCompany.legal_name}`}
                    />
                )}
            </SidebarContent>

            <SidebarFooter>
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
