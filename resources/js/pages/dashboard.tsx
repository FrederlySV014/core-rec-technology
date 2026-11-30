import { Head, Link, setLayoutProps } from '@inertiajs/react';
import {
    Activity,
    Banknote,
    Building2,
    KeyRound,
    ScrollText,
    ServerCog,
    UserCog,
} from 'lucide-react';
import { useState } from 'react';
import { CompanySelectorSection } from '@/components/dashboard/company-selector-section';
import { SaasExecutiveOverview } from '@/components/dashboard/saas-executive-overview';
import { type DashboardProps } from '@/components/dashboard/types';
import { Button } from '@/components/ui/button';
import { dashboard } from '@/routes';

export default function Dashboard({
    memberships,
    restrictedMemberships = [],
    canAccessPlatform,
    saasOverview,
}: DashboardProps) {
    const isOperator = canAccessPlatform && Boolean(saasOverview);
    const hasMemberships =
        memberships.length > 0 || restrictedMemberships.length > 0;

    setLayoutProps({
        breadcrumbs: [
            {
                title: isOperator
                    ? 'Panel de Control Core'
                    : 'Selección de Empresa',
                href: dashboard(),
            },
        ],
    });

    const [activeView, setActiveView] = useState<'saas' | 'companies'>(
        isOperator ? 'saas' : 'companies',
    );

    return (
        <>
            <Head
                title={
                    isOperator
                        ? 'Panel de Control — Core Administrativo'
                        : 'Empresas Comerciales Autorizadas'
                }
            />

            <div className="mx-auto flex max-w-7xl flex-1 flex-col gap-6 p-6">
                {/* Adaptive Header (single unified heading without duplicate subtitle) */}
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">
                            {isOperator
                                ? 'Centro de Mando — Core Administrativo'
                                : 'Empresas Comerciales Autorizadas'}
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            {isOperator
                                ? 'Supervisión centralizada de contratos activos, ingresos recurrentes, bases de datos PostgreSQL empresariales y bitácora de auditoría.'
                                : 'Selecciona la organización con la que deseas operar en el Sistema de Gestión Comercial.'}
                        </p>
                    </div>

                    {isOperator && (
                        <div className="flex flex-wrap items-center gap-2">
                            <Button size="sm" asChild>
                                <Link href="/platform/companies">
                                    <Building2 className="mr-1.5 h-4 w-4" />
                                    Empresas y Bases
                                </Link>
                            </Button>
                            <Button size="sm" variant="secondary" asChild>
                                <Link href="/platform/licenses">
                                    <KeyRound className="mr-1.5 h-4 w-4" />
                                    Licencias y Módulos
                                </Link>
                            </Button>
                            <Button size="sm" variant="secondary" asChild>
                                <Link href="/platform/billing">
                                    <Banknote className="mr-1.5 h-4 w-4" />
                                    Finanzas y Planes
                                </Link>
                            </Button>
                            <Button size="sm" variant="outline" asChild>
                                <Link href="/platform/staff">
                                    <UserCog className="mr-1.5 h-4 w-4" />
                                    Personal del Core
                                </Link>
                            </Button>
                            <Button size="sm" variant="outline" asChild>
                                <Link href="/platform/audit">
                                    <ScrollText className="mr-1.5 h-4 w-4" />
                                    Auditoría
                                </Link>
                            </Button>
                            <Button size="sm" variant="outline" asChild>
                                <Link href="/platform/operations">
                                    <ServerCog className="mr-1.5 h-4 w-4" />
                                    Operaciones y Flota
                                </Link>
                            </Button>
                        </div>
                    )}
                </div>

                {/* Hybrid User Switcher */}
                {isOperator && hasMemberships && (
                    <div className="flex flex-wrap items-center gap-2 border-b pb-3">
                        <Button
                            size="sm"
                            variant={
                                activeView === 'saas' ? 'default' : 'outline'
                            }
                            onClick={() => setActiveView('saas')}
                        >
                            <Activity className="mr-2 h-4 w-4" />
                            Core Administrativo
                        </Button>
                        <Button
                            size="sm"
                            variant={
                                activeView === 'companies'
                                    ? 'default'
                                    : 'outline'
                            }
                            onClick={() => setActiveView('companies')}
                        >
                            <Building2 className="mr-2 h-4 w-4" />
                            Mis Empresas Comerciales (
                            {memberships.length + restrictedMemberships.length})
                        </Button>
                    </div>
                )}

                {isOperator && saasOverview && activeView === 'saas' && (
                    <SaasExecutiveOverview saasOverview={saasOverview} />
                )}

                {(!isOperator || activeView === 'companies') && (
                    <CompanySelectorSection
                        memberships={memberships}
                        restrictedMemberships={restrictedMemberships}
                        showHeading={isOperator}
                    />
                )}
            </div>
        </>
    );
}
