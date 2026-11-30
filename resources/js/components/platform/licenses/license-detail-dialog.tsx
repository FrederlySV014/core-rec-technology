import { Link } from '@inertiajs/react';
import {
    Building2,
    CalendarClock,
    ExternalLink,
    Infinity as InfinityIcon,
    KeyRound,
    Layers,
    Receipt,
    Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    LicenseAdminStatusBadge,
    LicenseValidityBadge,
} from './license-badges';
import {
    billingCycleLabel,
    formatDateDisplay,
    formatMoney,
    type LicenseItem,
} from './types';

interface LicenseDetailDialogProps {
    license: LicenseItem | null;
    onClose: () => void;
}

function invoiceStatusLabel(status: string): string {
    switch (status) {
        case 'paid':
            return 'Pagada';
        case 'overdue':
            return 'Vencida';
        case 'void':
            return 'Anulada';
        default:
            return 'Pendiente';
    }
}

export function LicenseDetailDialog({
    license,
    onClose,
}: LicenseDetailDialogProps) {
    if (!license) {
        return null;
    }

    const occupied = license.company?.occupied_seats ?? 0;
    const activeLocations = license.company?.active_locations_count ?? 0;

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
                <DialogHeader>
                    <div className="flex flex-wrap items-center gap-2 pr-6">
                        <KeyRound className="h-5 w-5 text-primary" />
                        <DialogTitle>
                            Expediente de Licencia {license.license_key}
                        </DialogTitle>
                        <LicenseValidityBadge
                            status={license.validity_status}
                            isExpiringSoon={license.is_expiring_soon}
                            daysRemaining={license.days_remaining}
                        />
                        <LicenseAdminStatusBadge
                            status={license.administrative_status}
                        />
                    </div>
                    <DialogDescription>
                        Plan contractual <strong>{license.plan_name}</strong>{' '}
                        {license.company
                            ? `para ${license.company.legal_name}`
                            : ''}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-5 text-sm">
                    {/* Company + Dates */}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2 rounded-lg border bg-muted/20 p-4">
                            <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                <Building2 className="h-3.5 w-3.5" />
                                Organización Titular
                            </div>
                            {license.company ? (
                                <div className="space-y-1 text-xs">
                                    <p className="text-sm font-semibold">
                                        {license.company.legal_name}
                                    </p>
                                    <p className="text-muted-foreground">
                                        {license.company.tax_id_type}:{' '}
                                        {license.company.tax_id}
                                    </p>
                                    <Link
                                        href={`/platform/companies?search=${encodeURIComponent(license.company.slug)}`}
                                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                                    >
                                        /app/{license.company.slug}
                                        <ExternalLink className="h-3 w-3" />
                                    </Link>
                                </div>
                            ) : (
                                <p className="text-xs text-muted-foreground">
                                    Sin referencia empresarial
                                </p>
                            )}
                        </div>

                        <div className="space-y-2 rounded-lg border bg-muted/20 p-4">
                            <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                <CalendarClock className="h-3.5 w-3.5" />
                                Vigencia Temporal
                            </div>
                            <div className="space-y-1 text-xs">
                                <p>
                                    Inicio:{' '}
                                    <strong>
                                        {formatDateDisplay(license.starts_at)}
                                    </strong>
                                </p>
                                <p>
                                    Vencimiento:{' '}
                                    {license.is_indefinite ? (
                                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                                            <InfinityIcon className="h-3.5 w-3.5" />
                                            Perpetua
                                        </span>
                                    ) : (
                                        <strong>
                                            {formatDateDisplay(
                                                license.expires_at,
                                            )}
                                        </strong>
                                    )}
                                </p>
                                {!license.is_indefinite && (
                                    <p className="text-muted-foreground">
                                        Días de gracia:{' '}
                                        <strong>
                                            {license.grace_period_days}d
                                        </strong>{' '}
                                        (cierre efectivo:{' '}
                                        {formatDateDisplay(
                                            license.effective_ends_at,
                                        )}
                                        )
                                    </p>
                                )}
                                {license.days_remaining !== null && (
                                    <p className="text-muted-foreground">
                                        Días regulares restantes:{' '}
                                        <strong className="text-foreground">
                                            {license.days_remaining} días
                                        </strong>
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Economic & Quotas */}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2 rounded-lg border bg-muted/20 p-4">
                            <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                <Receipt className="h-3.5 w-3.5" />
                                Condiciones Económicas
                            </div>
                            <div className="space-y-1 text-xs">
                                <p>
                                    Ciclo:{' '}
                                    <strong>
                                        {billingCycleLabel(
                                            license.billing_cycle,
                                        )}
                                    </strong>{' '}
                                    ({license.currency_code})
                                </p>
                                <p>
                                    Precio Base:{' '}
                                    <strong>
                                        {formatMoney(
                                            license.price,
                                            license.currency_code,
                                        )}
                                    </strong>
                                    {license.discount_amount > 0 && (
                                        <span className="ml-2 text-muted-foreground">
                                            (Descuento:{' '}
                                            {formatMoney(
                                                license.discount_amount,
                                                license.currency_code,
                                            )}
                                            )
                                        </span>
                                    )}
                                </p>
                                <p>
                                    Importe Neto:{' '}
                                    <strong className="text-primary">
                                        {formatMoney(
                                            license.net_price,
                                            license.currency_code,
                                        )}
                                    </strong>
                                    {license.mrr_equivalent > 0 && (
                                        <span className="ml-2 text-muted-foreground">
                                            (MRR:{' '}
                                            {formatMoney(
                                                license.mrr_equivalent,
                                                license.currency_code,
                                            )}
                                            )
                                        </span>
                                    )}
                                </p>
                            </div>
                        </div>

                        <div className="space-y-2 rounded-lg border bg-muted/20 p-4">
                            <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                <Users className="h-3.5 w-3.5" />
                                Cupos Contratados vs Uso Actual
                            </div>
                            <div className="space-y-1 text-xs">
                                <p>
                                    Usuarios / Asientos:{' '}
                                    <strong>
                                        {occupied} / {license.max_users}
                                    </strong>
                                </p>
                                <p>
                                    Sucursales / Sedes Activas:{' '}
                                    <strong>
                                        {activeLocations} /{' '}
                                        {license.max_branches}
                                    </strong>
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Modules */}
                    <div className="space-y-2 rounded-lg border p-4">
                        <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                            <Layers className="h-3.5 w-3.5" />
                            Módulos Comerciales Habilitados (
                            {license.modules.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {license.modules.map((m) => (
                                <Badge
                                    key={m.id}
                                    variant={
                                        m.is_core ? 'default' : 'secondary'
                                    }
                                    className="text-xs"
                                >
                                    {m.name} ({m.slug})
                                </Badge>
                            ))}
                        </div>
                    </div>

                    {/* Linked Invoices */}
                    <div className="space-y-2 rounded-lg border p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                Órdenes de Cobro / Facturas B2B Vinculadas (
                                {license.invoices_count})
                            </span>
                            <Link
                                href="/platform/billing"
                                className="text-xs font-medium text-primary hover:underline"
                            >
                                Ir a Cobranza B2B →
                            </Link>
                        </div>
                        {license.recent_invoices.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                                No hay facturas B2B asociadas directamente a
                                este contrato.
                            </p>
                        ) : (
                            <div className="divide-y rounded-md border">
                                {license.recent_invoices.map((inv) => (
                                    <div
                                        key={inv.id}
                                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                                    >
                                        <div className="space-y-0.5">
                                            <div className="font-semibold">
                                                <code>
                                                    {inv.invoice_number}
                                                </code>{' '}
                                                — {inv.concept}
                                            </div>
                                            <div className="text-muted-foreground">
                                                Emisión:{' '}
                                                {formatDateDisplay(
                                                    inv.issued_at,
                                                )}{' '}
                                                · Vence:{' '}
                                                {formatDateDisplay(inv.due_at)}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <strong className="font-mono">
                                                {formatMoney(
                                                    inv.total_amount,
                                                    inv.currency_code,
                                                )}
                                            </strong>
                                            <Badge variant="outline">
                                                {invoiceStatusLabel(inv.status)}
                                            </Badge>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {license.notes && (
                        <div className="rounded-lg border bg-muted/20 p-3 text-xs">
                            <span className="font-semibold text-muted-foreground">
                                Notas del Contrato:{' '}
                            </span>
                            <span>{license.notes}</span>
                        </div>
                    )}
                </div>

                <DialogFooter className="border-t pt-3">
                    <Button type="button" variant="outline" onClick={onClose}>
                        Cerrar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
