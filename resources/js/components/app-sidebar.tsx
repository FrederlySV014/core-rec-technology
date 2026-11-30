import { Link, usePage } from '@inertiajs/react';
import {
    Banknote,
    BarChart3,
    Building2,
    FileCheck2,
    Globe,
    KeyRound,
    LayoutGrid,
    MapPin,
    Package,
    ScrollText,
    ServerCog,
    ShieldCheck,
    ShoppingCart,
    Truck,
    UserCheck,
    UserCog,
    Users,
    Warehouse,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { CompanySwitcher } from '@/components/company-switcher';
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
import { workspace as companyWorkspace } from '@/routes/company';
import { index as billingIndex } from '@/routes/company/billing';
import { index as catalogIndex } from '@/routes/company/catalog';
import { index as customersIndex } from '@/routes/company/customers';
import { index as storefrontIndex } from '@/routes/company/integrations/storefront';
import { index as inventoryIndex } from '@/routes/company/inventory';
import { index as membersIndex } from '@/routes/company/members';
import { index as purchasesIndex } from '@/routes/company/purchases';
import { index as reportsIndex } from '@/routes/company/reports';
import { index as rolesIndex } from '@/routes/company/roles';
import { index as salesIndex } from '@/routes/company/sales';
import { index as companySettingsIndex } from '@/routes/company/settings';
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
        if (platformPerms.includes('platform.provisioning.view')) {
            platformNavItems.push({
                title: 'Operaciones y Flota',
                href: '/platform/operations',
                icon: ServerCog,
            });
        }
    }

    const companyNavItems: NavItem[] = [];

    if (currentCompany) {
        const companyPerms = currentCompany.effective_permissions ?? [];
        const enabledModules = currentCompany.enabled_modules ?? [];

        companyNavItems.push({
            title: 'Espacio Comercial',
            href: companyWorkspace(currentCompany.slug),
            icon: Building2,
        });

        if (companyPerms.includes('commercial.company.view')) {
            companyNavItems.push({
                title: 'Empresa y Sedes',
                href: companySettingsIndex(currentCompany.slug),
                icon: MapPin,
            });
        }

        if (
            enabledModules.includes('inventory') &&
            companyPerms.includes('inventory.products.view')
        ) {
            companyNavItems.push({
                title: 'Catálogo de Productos',
                href: catalogIndex(currentCompany.slug),
                icon: Package,
            });
        }

        if (
            enabledModules.includes('inventory') &&
            companyPerms.includes('inventory.stock.view')
        ) {
            companyNavItems.push({
                title: 'Inventario & Kardex',
                href: inventoryIndex(currentCompany.slug),
                icon: Warehouse,
            });
        }

        if (
            enabledModules.includes('purchases') &&
            companyPerms.includes('purchases.orders.view')
        ) {
            companyNavItems.push({
                title: 'Compras y Proveedores',
                href: purchasesIndex(currentCompany.slug),
                icon: Truck,
            });
        }

        if (
            enabledModules.includes('sales') &&
            companyPerms.includes('sales.orders.view')
        ) {
            companyNavItems.push({
                title: 'Ventas & Terminal POS',
                href: salesIndex(currentCompany.slug),
                icon: ShoppingCart,
            });
        }

        if (
            enabledModules.includes('sales') &&
            companyPerms.includes('sales.customers.view')
        ) {
            companyNavItems.push({
                title: 'Clientes Comerciales',
                href: customersIndex(currentCompany.slug),
                icon: UserCheck,
            });
        }

        if (
            enabledModules.includes('sunat_billing') &&
            companyPerms.includes('billing.invoices.view')
        ) {
            companyNavItems.push({
                title: 'Facturación SUNAT',
                href: billingIndex(currentCompany.slug),
                icon: FileCheck2,
            });
        }

        if (
            enabledModules.includes('storefront_api') &&
            companyPerms.includes('storefront.api.manage')
        ) {
            companyNavItems.push({
                title: 'API Tienda Virtual',
                href: storefrontIndex(currentCompany.slug),
                icon: Globe,
            });
        }

        if (
            enabledModules.includes('reports') &&
            (companyPerms.includes('reports.sales.view') ||
                companyPerms.includes('reports.inventory.view'))
        ) {
            companyNavItems.push({
                title: 'Reportes y Analítica',
                href: reportsIndex(currentCompany.slug),
                icon: BarChart3,
            });
        }

        if (companyPerms.includes('commercial.members.view')) {
            companyNavItems.push({
                title: 'Miembros y Accesos',
                href: membersIndex(currentCompany.slug),
                icon: Users,
            });
        }

        if (companyPerms.includes('commercial.roles.view')) {
            companyNavItems.push({
                title: 'Roles Empresariales',
                href: rolesIndex(currentCompany.slug),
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
                <CompanySwitcher />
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
