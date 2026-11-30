import { Link } from '@inertiajs/react';
import {
    ArrowRight,
    Building2,
    CheckCircle2,
    Crown,
    Database,
    ShieldAlert,
} from 'lucide-react';
import { LAST_COMPANY_STORAGE_KEY } from '@/components/company-switcher';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    type CompanyMembership,
    licenseStatusLabel,
    provisioningStatusLabel,
} from './types';

interface CompanyAccessCardProps {
    item: CompanyMembership;
    isLastVisited: boolean;
}

function saveLastCompanySlug(slug: string): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(LAST_COMPANY_STORAGE_KEY, slug);
    } catch {
        // Ignore storage errors in restricted contexts
    }
}

export function CompanyAccessCard({
    item,
    isLastVisited,
}: CompanyAccessCardProps) {
    const displayName = item.company.trade_name || item.company.legal_name;
    const moduleLabels =
        item.license.enabled_module_names &&
        item.license.enabled_module_names.length > 0
            ? item.license.enabled_module_names
            : item.license.enabled_modules;

    const visibleModules = moduleLabels.slice(0, 4);
    const remainingModules = Math.max(0, moduleLabels.length - 4);

    return (
        <div
            className={`flex flex-col justify-between rounded-xl border bg-card p-5 text-card-foreground shadow-xs transition-shadow hover:shadow-md ${
                isLastVisited ? 'border-primary/40 ring-1 ring-primary/20' : ''
            }`}
        >
            <div className="space-y-3.5">
                <div className="flex items-start gap-3">
                    {item.company.logo_url ? (
                        <img
                            src={item.company.logo_url}
                            alt={displayName}
                            className="size-11 shrink-0 rounded-lg border object-cover"
                        />
                    ) : (
                        <div className="flex size-11 shrink-0 items-center justify-center rounded-lg border bg-primary/10 text-primary">
                            <Building2 className="size-5" />
                        </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="truncate leading-tight font-semibold tracking-tight">
                                {displayName}
                            </h3>
                            {isLastVisited && (
                                <Badge
                                    variant="secondary"
                                    className="px-1.5 py-0 text-[10px]"
                                >
                                    Reciente
                                </Badge>
                            )}
                            {item.is_owner && (
                                <Badge
                                    variant="outline"
                                    className="gap-1 border-amber-500/40 bg-amber-500/10 px-1.5 py-0 text-[10px] text-amber-700 dark:text-amber-300"
                                >
                                    <Crown className="size-2.5" />
                                    Titular
                                </Badge>
                            )}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                            {item.company.legal_name}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                            {item.company.tax_id_type
                                ? `${item.company.tax_id_type}: ${item.company.tax_id}`
                                : item.company.slug}{' '}
                            · {item.company.country_code}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            item.license.status === 'active'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : item.license.status === 'grace_period'
                                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                  : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                        }`}
                    >
                        {licenseStatusLabel(item.license.status)}
                    </span>

                    {item.license.is_read_only && (
                        <Badge
                            variant="secondary"
                            className="bg-amber-500/15 text-[11px] text-amber-700 dark:text-amber-300"
                        >
                            Solo lectura
                        </Badge>
                    )}

                    {item.company.provisioning_status && (
                        <Badge variant="outline" className="gap-1 text-[11px]">
                            {item.company.is_provisioned ? (
                                <CheckCircle2 className="size-3 text-emerald-600" />
                            ) : (
                                <Database className="size-3 text-amber-600" />
                            )}
                            {provisioningStatusLabel(
                                item.company.provisioning_status,
                            )}
                        </Badge>
                    )}

                    {item.license.plan_name && (
                        <Badge variant="outline" className="text-[11px]">
                            {item.license.plan_name}
                        </Badge>
                    )}
                </div>

                {item.requires_two_factor_setup && (
                    <Link
                        href="/settings/security"
                        className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-800 hover:bg-amber-500/15 dark:text-amber-300"
                    >
                        <ShieldAlert className="size-3.5 shrink-0" />
                        <span>
                            Tu rol requiere activar 2FA antes de operar.
                        </span>
                    </Link>
                )}

                <div className="space-y-1.5 text-xs">
                    <div className="text-muted-foreground">
                        <span>Roles: </span>
                        <span className="font-medium text-foreground">
                            {item.roles.map((r) => r.name).join(', ') ||
                                'Sin roles asignados'}
                        </span>
                    </div>

                    {visibleModules.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            {visibleModules.map((modName) => (
                                <Badge
                                    key={modName}
                                    variant="secondary"
                                    className="px-1.5 py-0 text-[10px] font-normal"
                                >
                                    {modName}
                                </Badge>
                            ))}
                            {remainingModules > 0 && (
                                <span className="text-[11px] text-muted-foreground">
                                    +{remainingModules} más
                                </span>
                            )}
                        </div>
                    )}
                </div>
            </div>

            <div className="mt-5 border-t pt-3">
                <Button className="w-full gap-2" asChild>
                    <Link
                        href={`/app/${item.company.slug}`}
                        onClick={() => saveLastCompanySlug(item.company.slug)}
                    >
                        <span>Ingresar a {displayName}</span>
                        <ArrowRight className="size-4" />
                    </Link>
                </Button>
            </div>
        </div>
    );
}
