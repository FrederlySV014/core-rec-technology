import { Head, Link, setLayoutProps } from '@inertiajs/react';
import { AlertTriangle, ArrowLeft, Building2, MapPin } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LocationsTab } from '@/components/company/settings/locations-tab';
import { ProfileTab } from '@/components/company/settings/profile-tab';
import type {
    CompanyLocationItem,
    CompanyProfileData,
    CompanySettingsPermissions,
    CountryMeta,
    EligibleManager,
    LocationLimits,
} from '@/components/company/settings/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { workspace } from '@/routes/company';
import { index as companySettingsIndex } from '@/routes/company/settings';

interface CompanySettingsPageProps {
    company: CompanyProfileData;
    locations: CompanyLocationItem[];
    eligible_managers: EligibleManager[];
    limits: LocationLimits;
    country_meta: CountryMeta;
    permissions: CompanySettingsPermissions;
}

export default function CompanySettingsIndex({
    company,
    locations,
    eligible_managers,
    limits,
    country_meta,
    permissions,
}: CompanySettingsPageProps) {
    const [activeTab, setActiveTab] = useState<'locations' | 'profile'>(
        'locations',
    );

    useEffect(() => {
        setLayoutProps({
            breadcrumbs: [
                {
                    title: company.trade_name || company.legal_name,
                    href: workspace.url(company.slug),
                },
                {
                    title: 'Empresa y Sedes',
                    href: companySettingsIndex.url(company.slug),
                },
            ],
        });
    }, [company.legal_name, company.slug, company.trade_name]);

    return (
        <>
            <Head
                title={`Empresa y Sedes - ${company.trade_name || company.legal_name}`}
            />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                        {company.logo_url ? (
                            <img
                                src={company.logo_url}
                                alt={company.trade_name || company.legal_name}
                                className="h-12 w-12 rounded-lg border object-cover"
                            />
                        ) : (
                            <div className="flex h-12 w-12 items-center justify-center rounded-lg border bg-muted">
                                <Building2 className="h-6 w-6 text-muted-foreground" />
                            </div>
                        )}
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-2xl font-bold tracking-tight">
                                    Empresa y Sedes
                                </h1>
                                <Badge
                                    variant="outline"
                                    className="font-mono text-xs"
                                >
                                    {company.tax_id_type}: {company.tax_id}
                                </Badge>
                            </div>
                            <p className="text-sm text-muted-foreground">
                                {company.legal_name} • Gestión de sucursales y
                                perfil comercial operativo
                            </p>
                        </div>
                    </div>

                    <Button variant="outline" size="sm" asChild>
                        <Link
                            href={workspace(company.slug)}
                            className="gap-1.5"
                        >
                            <ArrowLeft className="h-4 w-4" />
                            Volver al Espacio Comercial
                        </Link>
                    </Button>
                </div>

                {permissions.is_read_only && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-amber-900 dark:text-amber-200">
                        <p className="flex items-center gap-2 text-sm font-medium">
                            <AlertTriangle className="h-4 w-4" />
                            Modo Solo Lectura (Período de Gracia)
                        </p>
                        <p className="mt-0.5 text-xs">
                            La empresa se encuentra en período de gracia. Puedes
                            consultar sus sedes y perfil comercial, pero no
                            realizar modificaciones hasta regularizar la
                            licencia.
                        </p>
                    </div>
                )}

                {/* Navigation Tabs */}
                <div className="flex flex-wrap gap-2 border-b pb-3">
                    <Button
                        type="button"
                        variant={
                            activeTab === 'locations' ? 'default' : 'ghost'
                        }
                        size="sm"
                        className="gap-1.5"
                        onClick={() => setActiveTab('locations')}
                    >
                        <MapPin className="h-4 w-4" />
                        Sedes y Sucursales ({limits.total_locations_count})
                    </Button>
                    <Button
                        type="button"
                        variant={activeTab === 'profile' ? 'default' : 'ghost'}
                        size="sm"
                        className="gap-1.5"
                        onClick={() => setActiveTab('profile')}
                    >
                        <Building2 className="h-4 w-4" />
                        Perfil Comercial
                    </Button>
                </div>

                {activeTab === 'locations' ? (
                    <LocationsTab
                        companySlug={company.slug}
                        locations={locations}
                        eligibleManagers={eligible_managers}
                        limits={limits}
                        countryMeta={country_meta}
                        canUpdate={permissions.can_update}
                    />
                ) : (
                    <ProfileTab
                        company={company}
                        countryMeta={country_meta}
                        canUpdate={permissions.can_update}
                    />
                )}
            </div>
        </>
    );
}
