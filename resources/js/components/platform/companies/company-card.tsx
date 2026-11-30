import {
    Building2,
    Edit2,
    Eye,
    HardDrive,
    MapPin,
    MoreHorizontal,
    Power,
    Server,
    ShieldOff,
    Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatTaxpayerTypeLabel } from '@/lib/fiscal-validation';
import {
    CompanyAdminStatusBadge,
    CompanyProvisioningStatusBadge,
} from './company-status-badges';
import type { CompanyItem, PlatformCompaniesPermissions } from './types';
import { formatMoney } from './types';

interface CompanyCardProps {
    company: CompanyItem;
    can: PlatformCompaniesPermissions;
    onInspect360: (company: CompanyItem) => void;
    onOpenProvisioning: (company: CompanyItem) => void;
    onOpenEdit: (company: CompanyItem) => void;
    onOpenStatus: (
        company: CompanyItem,
        nextStatus: 'active' | 'suspended',
    ) => void;
    onResendOwnerSetup: (companyId: number) => void;
}

export function CompanyCard({
    company,
    can,
    onInspect360,
    onOpenProvisioning,
    onOpenEdit,
    onOpenStatus,
    onResendOwnerSetup,
}: CompanyCardProps) {
    const primaryLocation =
        company.locations.find((loc) => loc.is_primary) ??
        company.locations[0] ??
        null;
    const maxBranches = company.license.max_branches ?? null;

    return (
        <Card className="transition-shadow hover:shadow-sm">
            <CardHeader className="flex flex-col justify-between gap-4 pb-3 lg:flex-row lg:items-start">
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/20 shadow-2xs">
                        {company.logo_url ? (
                            <img
                                src={company.logo_url}
                                alt={company.legal_name}
                                className="h-full w-full object-cover"
                            />
                        ) : (
                            <Building2 className="h-5 w-5 text-muted-foreground" />
                        )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <CardTitle className="text-lg leading-snug font-semibold">
                                {company.legal_name}
                            </CardTitle>
                            <CompanyAdminStatusBadge
                                status={company.administrative_status}
                            />
                            <CompanyProvisioningStatusBadge
                                status={company.technical_provisioning_status}
                            />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                            {company.tax_regime && (
                                <Badge
                                    variant="outline"
                                    className="text-[11px]"
                                >
                                    Régimen: {company.tax_regime}
                                </Badge>
                            )}
                            {(company.locations.length > 0 ||
                                maxBranches !== null) && (
                                <Badge
                                    variant="outline"
                                    className="gap-1 text-[11px]"
                                >
                                    <MapPin className="h-3 w-3 text-emerald-600" />
                                    {maxBranches !== null
                                        ? `${company.locations.length} / ${maxBranches} sedes`
                                        : company.locations.length === 1
                                          ? '1 sede'
                                          : `${company.locations.length} sedes`}
                                </Badge>
                            )}
                            {company.provisioning.database_size_pretty && (
                                <Badge
                                    variant="outline"
                                    className="gap-1 font-mono text-[11px]"
                                >
                                    <HardDrive className="h-3 w-3 text-primary" />
                                    {company.provisioning.database_size_pretty}
                                </Badge>
                            )}
                            {company.billing && company.billing.mrr > 0 && (
                                <Badge
                                    variant="outline"
                                    className="border-emerald-500/40 bg-emerald-500/5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                                >
                                    Mensualidad:{' '}
                                    {formatMoney(
                                        company.billing.mrr,
                                        company.billing.currency_code,
                                    )}
                                </Badge>
                            )}
                            {company.billing &&
                                company.billing.overdue_balance > 0 && (
                                    <Badge
                                        variant="destructive"
                                        className="text-[11px]"
                                    >
                                        Mora:{' '}
                                        {formatMoney(
                                            company.billing.overdue_balance,
                                            company.billing.currency_code,
                                        )}
                                    </Badge>
                                )}
                        </div>

                        <CardDescription className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                            <span>
                                <strong>{company.tax_id_type}:</strong>{' '}
                                {company.tax_id} ({company.country_code})
                            </span>
                            {company.taxpayer_type && (
                                <>
                                    <span>•</span>
                                    <span>
                                        {formatTaxpayerTypeLabel(
                                            company.taxpayer_type,
                                        )}
                                    </span>
                                </>
                            )}
                            <span>•</span>
                            <span>
                                <strong>Slug:</strong>{' '}
                                <code className="rounded bg-muted px-1 py-0.5">
                                    /app/{company.slug}
                                </code>
                            </span>
                            {company.trade_name && (
                                <>
                                    <span>•</span>
                                    <span>
                                        <strong>Comercial:</strong>{' '}
                                        {company.trade_name}
                                    </span>
                                </>
                            )}
                            <span>•</span>
                            <span>{company.contact_email}</span>
                            {primaryLocation && (
                                <>
                                    <span>•</span>
                                    <span className="inline-flex items-center gap-1">
                                        <MapPin className="h-3 w-3 text-muted-foreground" />
                                        {primaryLocation.district ||
                                            primaryLocation.city_province ||
                                            primaryLocation.address}
                                    </span>
                                </>
                            )}
                        </CardDescription>

                        {company.status_reason &&
                            company.administrative_status !== 'active' && (
                                <p className="text-xs text-amber-700 dark:text-amber-300">
                                    <strong>Motivo:</strong>{' '}
                                    {company.status_reason}
                                </p>
                            )}
                    </div>
                </div>

                <div className="flex shrink-0 items-center justify-end gap-1.5 self-end lg:self-start">
                    <Button
                        variant="secondary"
                        size="sm"
                        className="h-8 gap-1.5"
                        onClick={() => onInspect360(company)}
                    >
                        <Eye className="h-3.5 w-3.5" />
                        Expediente 360°
                    </Button>

                    {can.manage_companies ? (
                        <>
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-8 gap-1.5"
                                onClick={() => onOpenEdit(company)}
                            >
                                <Edit2 className="h-3.5 w-3.5" />
                                Editar
                            </Button>

                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant="outline"
                                        size="icon"
                                        className="h-8 w-8"
                                        aria-label="Más acciones"
                                    >
                                        <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                    align="end"
                                    className="w-52"
                                >
                                    <DropdownMenuLabel>
                                        Acciones SaaS
                                    </DropdownMenuLabel>
                                    {can.view_provisioning && (
                                        <>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem
                                                onSelect={() =>
                                                    onOpenProvisioning(company)
                                                }
                                            >
                                                <Server className="h-4 w-4" />
                                                Infraestructura BD
                                            </DropdownMenuItem>
                                        </>
                                    )}
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                        onSelect={() =>
                                            onOpenStatus(
                                                company,
                                                company.administrative_status ===
                                                    'active'
                                                    ? 'suspended'
                                                    : 'active',
                                            )
                                        }
                                        className={
                                            company.administrative_status ===
                                            'active'
                                                ? 'text-amber-700 focus:text-amber-700 dark:text-amber-300 dark:focus:text-amber-300'
                                                : 'text-emerald-700 focus:text-emerald-700 dark:text-emerald-300 dark:focus:text-emerald-300'
                                        }
                                    >
                                        {company.administrative_status ===
                                        'active' ? (
                                            <>
                                                <ShieldOff className="h-4 w-4 text-amber-600" />
                                                Suspender / Cambiar Estado
                                            </>
                                        ) : (
                                            <>
                                                <Power className="h-4 w-4 text-emerald-600" />
                                                Activar / Cambiar Estado
                                            </>
                                        )}
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </>
                    ) : (
                        can.view_provisioning && (
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-8 gap-1.5"
                                onClick={() => onOpenProvisioning(company)}
                            >
                                <Server className="h-3.5 w-3.5" />
                                Infraestructura BD
                            </Button>
                        )
                    )}
                </div>
            </CardHeader>

            <CardContent>
                <div className="grid gap-4 border-t pt-3.5 text-xs sm:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x [&>div]:lg:px-4 [&>div:first-child]:lg:pl-0 [&>div:last-child]:lg:pr-0">
                    {/* Owner & Members */}
                    <div className="space-y-1">
                        <p className="font-medium text-muted-foreground">
                            Titular y Miembros
                        </p>
                        {company.owner ? (
                            <div className="space-y-0.5">
                                <p className="text-foreground">
                                    <span className="font-medium">
                                        {company.owner.name}
                                    </span>{' '}
                                    <span className="text-muted-foreground">
                                        ({company.owner.email})
                                    </span>
                                </p>
                                {!company.owner.email_verified && (
                                    <div className="flex items-center gap-2">
                                        <Badge
                                            variant="outline"
                                            className="border-amber-500/40 text-[10px] text-amber-700 dark:text-amber-300"
                                        >
                                            Correo sin verificar
                                        </Badge>
                                        {can.manage_companies && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    onResendOwnerSetup(
                                                        company.id,
                                                    )
                                                }
                                                className="text-[11px] font-medium text-primary hover:underline"
                                            >
                                                Reenviar enlace
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <p className="text-amber-600 dark:text-amber-400">
                                Sin titular designado
                            </p>
                        )}
                        <p className="flex items-center gap-2 text-muted-foreground">
                            <Users className="h-3.5 w-3.5" />
                            {company.active_members_count} miembros activos •{' '}
                            {company.roles_count} roles
                        </p>
                    </div>

                    {/* License Info */}
                    <div className="space-y-1">
                        <p className="font-medium text-muted-foreground">
                            Licencia Efectiva
                        </p>
                        <div className="flex items-center gap-2">
                            <Badge variant="outline" className="capitalize">
                                {company.license.validity_status.replace(
                                    '_',
                                    ' ',
                                )}
                            </Badge>
                            {company.license.plan_name && (
                                <span className="font-medium text-foreground">
                                    {company.license.plan_name}
                                </span>
                            )}
                        </div>
                        <p className="text-muted-foreground">
                            {company.license.enabled_modules.length} módulos
                            activos
                            {company.license.max_users
                                ? ` • Máx. ${company.license.max_users} usuarios`
                                : ''}
                            {maxBranches !== null
                                ? ` • Máx. ${maxBranches} sedes`
                                : ''}
                        </p>
                    </div>

                    {/* Economic Summary (LTV & Balance) */}
                    <div className="space-y-1">
                        <p className="font-medium text-muted-foreground">
                            Salud Económica (B2B)
                        </p>
                        <p className="text-foreground">
                            Total Cobrado:{' '}
                            <strong className="text-emerald-700 dark:text-emerald-400">
                                {formatMoney(
                                    company.billing?.ltv_paid ?? 0,
                                    company.billing?.currency_code ?? 'PEN',
                                )}
                            </strong>
                        </p>
                        <p className="text-muted-foreground">
                            Por cobrar:{' '}
                            <span
                                className={
                                    (company.billing?.overdue_balance ?? 0) > 0
                                        ? 'font-semibold text-destructive'
                                        : 'font-medium text-foreground'
                                }
                            >
                                {formatMoney(
                                    company.billing?.pending_balance ?? 0,
                                    company.billing?.currency_code ?? 'PEN',
                                )}
                            </span>
                        </p>
                    </div>

                    {/* Database Info */}
                    <div className="space-y-1">
                        <p className="font-medium text-muted-foreground">
                            Base Comercial PostgreSQL
                        </p>
                        {company.provisioning.database ? (
                            <>
                                <p className="font-mono text-foreground">
                                    {company.provisioning.database}
                                    {company.provisioning
                                        .database_size_pretty && (
                                        <span className="ml-1.5 font-sans text-xs font-semibold text-primary">
                                            (
                                            {
                                                company.provisioning
                                                    .database_size_pretty
                                            }
                                            )
                                        </span>
                                    )}
                                </p>
                                <p className="text-muted-foreground">
                                    Rol DML:{' '}
                                    <code className="rounded bg-muted px-1">
                                        {company.provisioning.app_username}
                                    </code>
                                </p>
                            </>
                        ) : (
                            <p className="text-muted-foreground">
                                Pendiente de aprovisionar (
                                <code>rec_tenant_{company.id}</code>)
                            </p>
                        )}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
