import { Link } from '@inertiajs/react';
import {
    Ban,
    Building2,
    Edit2,
    Eye,
    Infinity as InfinityIcon,
    MapPin,
    MoreHorizontal,
    Receipt,
    RefreshCw,
    ShieldAlert,
    ShieldCheck,
    Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    LicenseAdminStatusBadge,
    LicenseValidityBadge,
} from './license-badges';
import {
    billingCycleLabel,
    formatDateDisplay,
    formatMoney,
    type LicenseAdminStatus,
    type LicenseItem,
    type PlatformLicensesPermissions,
} from './types';

interface LicenseCardProps {
    license: LicenseItem;
    can: PlatformLicensesPermissions;
    onInspect: (license: LicenseItem) => void;
    onEdit: (license: LicenseItem) => void;
    onRenew: (license: LicenseItem) => void;
    onChangeStatus: (
        license: LicenseItem,
        nextStatus: LicenseAdminStatus,
    ) => void;
}

export function LicenseCard({
    license,
    can,
    onInspect,
    onEdit,
    onRenew,
    onChangeStatus,
}: LicenseCardProps) {
    const occupied = license.company?.occupied_seats ?? 0;
    const activeLocations = license.company?.active_locations_count ?? 0;
    const seatPercent = Math.min(
        100,
        Math.round((occupied / Math.max(1, license.max_users)) * 100),
    );
    const branchPercent = Math.min(
        100,
        Math.round((activeLocations / Math.max(1, license.max_branches)) * 100),
    );
    const isCancelled = license.administrative_status === 'cancelled';

    return (
        <Card className="overflow-hidden transition-shadow hover:shadow-sm">
            <CardContent className="p-6">
                <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
                    {/* Left: License & Company Identity */}
                    <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <code className="rounded bg-muted px-2 py-0.5 text-sm font-bold">
                                {license.license_key}
                            </code>
                            <span className="text-base font-semibold">
                                {license.plan_name}
                            </span>
                            <LicenseValidityBadge
                                status={license.validity_status}
                                isExpiringSoon={license.is_expiring_soon}
                                daysRemaining={license.days_remaining}
                            />
                            <LicenseAdminStatusBadge
                                status={license.administrative_status}
                            />
                            <Badge
                                variant="outline"
                                className="border-primary/40 bg-primary/5 font-semibold text-primary"
                            >
                                {formatMoney(
                                    license.net_price,
                                    license.currency_code,
                                )}{' '}
                                / {billingCycleLabel(license.billing_cycle)}
                            </Badge>
                            {license.mrr_equivalent > 0 && (
                                <Badge
                                    variant="secondary"
                                    className="text-[11px]"
                                >
                                    MRR:{' '}
                                    {formatMoney(
                                        license.mrr_equivalent,
                                        license.currency_code,
                                    )}
                                </Badge>
                            )}
                            {license.invoices_count > 0 && (
                                <Badge
                                    variant="outline"
                                    className="gap-1 text-[11px]"
                                >
                                    <Receipt className="h-3 w-3" />
                                    {license.invoices_count}{' '}
                                    {license.invoices_count === 1
                                        ? 'factura B2B'
                                        : 'facturas B2B'}
                                </Badge>
                            )}
                        </div>

                        {license.company && (
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                <span className="flex items-center gap-1 font-medium text-foreground">
                                    <Building2 className="h-3.5 w-3.5 text-primary" />
                                    {license.company.legal_name}
                                </span>
                                <span>
                                    {license.company.tax_id_type}:{' '}
                                    {license.company.tax_id}
                                </span>
                                <Link
                                    href={`/platform/companies?search=${encodeURIComponent(license.company.slug)}`}
                                    className="text-primary hover:underline"
                                >
                                    /app/{license.company.slug}
                                </Link>
                            </div>
                        )}

                        {/* Enabled Modules */}
                        <div className="space-y-1 pt-1">
                            <div className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                                Módulos Habilitados ({license.modules.length})
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {license.modules.map((m) => (
                                    <Badge
                                        key={m.id}
                                        variant={
                                            m.is_core ? 'default' : 'secondary'
                                        }
                                        className="text-[11px]"
                                    >
                                        {m.name} ({m.slug})
                                    </Badge>
                                ))}
                            </div>
                        </div>

                        {license.notes && (
                            <p className="text-xs text-muted-foreground italic">
                                Nota: {license.notes}
                            </p>
                        )}
                    </div>

                    {/* Middle: Dates & Seat / Branch Quota */}
                    <div className="grid gap-3 rounded-lg border bg-muted/30 p-3.5 text-xs sm:grid-cols-2 lg:w-[410px]">
                        <div className="space-y-1">
                            <div className="font-medium text-muted-foreground">
                                Vigencia Contractual
                            </div>
                            <div>
                                Inicio:{' '}
                                <span className="font-medium text-foreground">
                                    {formatDateDisplay(license.starts_at)}
                                </span>
                            </div>
                            <div className="flex items-center gap-1">
                                Vence:{' '}
                                {license.is_indefinite ? (
                                    <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
                                        <InfinityIcon className="h-3.5 w-3.5" />
                                        Perpetua
                                    </span>
                                ) : (
                                    <span className="font-medium text-foreground">
                                        {formatDateDisplay(license.expires_at)}
                                    </span>
                                )}
                            </div>
                            {!license.is_indefinite && (
                                <div className="text-muted-foreground">
                                    Gracia: {license.grace_period_days}d (hasta{' '}
                                    {formatDateDisplay(
                                        license.effective_ends_at,
                                    )}
                                    )
                                </div>
                            )}
                        </div>

                        <div className="space-y-2.5">
                            <div className="space-y-1">
                                <div className="flex items-center justify-between font-medium text-muted-foreground">
                                    <span className="flex items-center gap-1">
                                        <Users className="h-3.5 w-3.5" />
                                        Usuarios
                                    </span>
                                    <span className="font-semibold text-foreground">
                                        {occupied} / {license.max_users}
                                    </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                    <div
                                        className={`h-full rounded-full transition-all ${
                                            seatPercent >= 100
                                                ? 'bg-destructive'
                                                : seatPercent >= 80
                                                  ? 'bg-amber-500'
                                                  : 'bg-primary'
                                        }`}
                                        style={{ width: `${seatPercent}%` }}
                                    />
                                </div>
                            </div>

                            <div className="space-y-1">
                                <div className="flex items-center justify-between font-medium text-muted-foreground">
                                    <span className="flex items-center gap-1">
                                        <MapPin className="h-3.5 w-3.5" />
                                        Sedes
                                    </span>
                                    <span className="font-semibold text-foreground">
                                        {activeLocations} /{' '}
                                        {license.max_branches}
                                    </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                    <div
                                        className={`h-full rounded-full transition-all ${
                                            branchPercent >= 100
                                                ? 'bg-destructive'
                                                : branchPercent >= 80
                                                  ? 'bg-amber-500'
                                                  : 'bg-emerald-600'
                                        }`}
                                        style={{ width: `${branchPercent}%` }}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right: Bounded Actions */}
                    <div className="flex shrink-0 items-center justify-end gap-1.5 self-end lg:self-start">
                        <Button
                            variant="secondary"
                            size="sm"
                            className="h-8 gap-1.5"
                            onClick={() => onInspect(license)}
                        >
                            <Eye className="h-3.5 w-3.5" />
                            Detalle
                        </Button>

                        {can.manage_licenses && (
                            <>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-8 gap-1.5"
                                    onClick={() => onRenew(license)}
                                >
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    Renovar
                                </Button>

                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button
                                            variant="outline"
                                            size="icon"
                                            className="h-8 w-8"
                                            aria-label="Más acciones de licencia"
                                        >
                                            <MoreHorizontal className="h-4 w-4" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent
                                        align="end"
                                        className="w-52"
                                    >
                                        <DropdownMenuLabel>
                                            Gestión de Licencia
                                        </DropdownMenuLabel>
                                        {!isCancelled && (
                                            <>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem
                                                    onSelect={() =>
                                                        onEdit(license)
                                                    }
                                                >
                                                    <Edit2 className="h-4 w-4" />
                                                    Editar Parámetros
                                                </DropdownMenuItem>
                                            </>
                                        )}
                                        {!isCancelled && (
                                            <>
                                                <DropdownMenuSeparator />
                                                {license.administrative_status ===
                                                'active' ? (
                                                    <DropdownMenuItem
                                                        onSelect={() =>
                                                            onChangeStatus(
                                                                license,
                                                                'suspended',
                                                            )
                                                        }
                                                        className="text-amber-700 focus:text-amber-700 dark:text-amber-300 dark:focus:text-amber-300"
                                                    >
                                                        <ShieldAlert className="h-4 w-4 text-amber-600" />
                                                        Suspender Licencia
                                                    </DropdownMenuItem>
                                                ) : (
                                                    <DropdownMenuItem
                                                        onSelect={() =>
                                                            onChangeStatus(
                                                                license,
                                                                'active',
                                                            )
                                                        }
                                                        className="text-emerald-700 focus:text-emerald-700 dark:text-emerald-300 dark:focus:text-emerald-300"
                                                    >
                                                        <ShieldCheck className="h-4 w-4 text-emerald-600" />
                                                        Activar / Reactivar
                                                    </DropdownMenuItem>
                                                )}
                                                <DropdownMenuItem
                                                    onSelect={() =>
                                                        onChangeStatus(
                                                            license,
                                                            'cancelled',
                                                        )
                                                    }
                                                    className="text-destructive focus:text-destructive"
                                                >
                                                    <Ban className="h-4 w-4 text-destructive" />
                                                    Cancelar Contrato
                                                </DropdownMenuItem>
                                            </>
                                        )}
                                        {isCancelled && (
                                            <>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem disabled>
                                                    Contrato cancelado (solo
                                                    lectura)
                                                </DropdownMenuItem>
                                            </>
                                        )}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </>
                        )}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
