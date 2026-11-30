import { Link } from '@inertiajs/react';
import {
    ArrowUpRight,
    Banknote,
    Building2,
    Database,
    FileText,
    KeyRound,
    MapPin,
    Phone,
    ShieldAlert,
    UserCheck,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
    type FiscalCatalog,
    formatLocalDateTime,
    formatTaxpayerTypeLabel,
} from '@/lib/fiscal-validation';
import { CompanyAdminStatusBadge } from './company-status-badges';
import {
    LeafletLocationMap,
    type MapLocationPoint,
} from './leaflet-location-map';
import type { CompanyItem, PlatformCompaniesPermissions } from './types';
import { formatMoney } from './types';

interface CompanyDossier360DialogProps {
    company: CompanyItem | null;
    fiscalCatalog: FiscalCatalog;
    can: PlatformCompaniesPermissions;
    onClose: () => void;
}

export function CompanyDossier360Dialog({
    company,
    fiscalCatalog,
    can,
    onClose,
}: CompanyDossier360DialogProps) {
    if (!company) {
        return null;
    }

    const resolveModuleLabel = (slug: string): string => {
        return fiscalCatalog.module_names[slug] ?? slug;
    };

    const mapPoints: MapLocationPoint[] = company.locations.map((loc) => ({
        localKey: `loc-${loc.id}`,
        name: loc.name,
        address: loc.address,
        isPrimary: loc.is_primary,
        latitude: loc.latitude,
        longitude: loc.longitude,
        phone: loc.phone,
        isActive: loc.is_active,
    }));

    const hasGeocodedLocations = mapPoints.some(
        (loc) => loc.latitude !== null && loc.longitude !== null,
    );

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle className="flex flex-wrap items-center gap-3 text-lg">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/30">
                            {company.logo_url ? (
                                <img
                                    src={company.logo_url}
                                    alt={company.legal_name}
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                <Building2 className="h-5 w-5 text-primary" />
                            )}
                        </div>
                        <span>Expediente 360°: {company.legal_name}</span>
                        <CompanyAdminStatusBadge
                            status={company.administrative_status}
                        />
                    </DialogTitle>
                    <DialogDescription>
                        {company.tax_id_type}: {company.tax_id} (
                        {company.country_code}) • Ruta:{' '}
                        <code>/app/{company.slug}</code> • Contacto:{' '}
                        {company.contact_email}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-5">
                    {company.cover_image_url && (
                        <div className="overflow-hidden rounded-lg border bg-muted/20">
                            <img
                                src={company.cover_image_url}
                                alt={`Fachada o imagen de ${company.legal_name}`}
                                className="h-40 w-full object-cover"
                            />
                        </div>
                    )}

                    {/* 0. Legal, Tax & Representation File */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                <FileText className="h-4 w-4 text-primary" />
                                0. Ficha Legal, Tributaria y Representación
                            </h4>
                            {can.view_audit && (
                                <Link
                                    href={`/platform/audit?company_id=${company.id}`}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                >
                                    Ver Auditoría
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                </Link>
                            )}
                        </div>

                        {company.status_reason &&
                            company.administrative_status !== 'active' && (
                                <Alert className="border-amber-500/40 bg-amber-500/10 py-2">
                                    <ShieldAlert className="h-4 w-4 text-amber-600" />
                                    <AlertTitle>
                                        Motivo del Estado Actual
                                    </AlertTitle>
                                    <AlertDescription>
                                        {company.status_reason}
                                    </AlertDescription>
                                </Alert>
                            )}

                        <div className="grid gap-3 rounded-lg border bg-muted/30 p-3.5 text-xs sm:grid-cols-2">
                            <div className="space-y-1">
                                <div>
                                    <span className="text-muted-foreground">
                                        Personería:
                                    </span>{' '}
                                    <strong>
                                        {formatTaxpayerTypeLabel(
                                            company.taxpayer_type,
                                        )}
                                    </strong>
                                    {company.legal_entity_type &&
                                        ` (${company.legal_entity_type})`}
                                </div>
                                <div>
                                    <span className="text-muted-foreground">
                                        Régimen Tributario:
                                    </span>{' '}
                                    <strong>
                                        {company.tax_regime ??
                                            'Sin especificar'}
                                    </strong>
                                </div>
                                <div>
                                    <span className="text-muted-foreground">
                                        Estado / Condición Fiscal:
                                    </span>{' '}
                                    <span>
                                        {company.tax_status ?? 'Sin verificar'}{' '}
                                        /{' '}
                                        {company.tax_condition ??
                                            'Sin verificar'}
                                    </span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                                    <span>
                                        {company.contact_phone ??
                                            'Sin teléfono registrado'}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-muted-foreground">
                                        Alta en Plataforma:
                                    </span>{' '}
                                    <span>
                                        {formatLocalDateTime(
                                            company.created_at,
                                        )}
                                    </span>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <div className="flex items-start gap-1.5">
                                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                    <span>
                                        {company.fiscal_address ??
                                            'Domicilio fiscal no registrado'}
                                        {(company.district ||
                                            company.city_province ||
                                            company.state_region) &&
                                            ` — ${[
                                                company.district,
                                                company.city_province,
                                                company.state_region,
                                            ]
                                                .filter(Boolean)
                                                .join(', ')}`}
                                        {company.ubigeo &&
                                            ` (Ubigeo: ${company.ubigeo})`}
                                    </span>
                                </div>
                                <div className="flex items-center gap-2">
                                    {company.legal_rep_photo_url ? (
                                        <img
                                            src={company.legal_rep_photo_url}
                                            alt={
                                                company.legal_rep_name ??
                                                'Representante legal'
                                            }
                                            className="h-9 w-9 shrink-0 rounded-full border object-cover"
                                        />
                                    ) : (
                                        <UserCheck className="h-4 w-4 shrink-0 text-muted-foreground" />
                                    )}
                                    <span>
                                        <strong>Rep. Legal:</strong>{' '}
                                        {company.legal_rep_name ??
                                            'No registrado'}
                                        {company.legal_rep_doc_number &&
                                            ` (${company.legal_rep_doc_type ?? 'DOC'}: ${company.legal_rep_doc_number})`}
                                        {company.legal_rep_position &&
                                            ` — ${company.legal_rep_position}`}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-muted-foreground">
                                        Titular SaaS:
                                    </span>{' '}
                                    {company.owner ? (
                                        <span>
                                            <strong>
                                                {company.owner.name}
                                            </strong>{' '}
                                            ({company.owner.email}){' '}
                                            {company.owner.email_verified ? (
                                                <Badge
                                                    variant="secondary"
                                                    className="ml-1 text-[10px]"
                                                >
                                                    Verificado
                                                </Badge>
                                            ) : (
                                                <Badge
                                                    variant="outline"
                                                    className="ml-1 border-amber-500/40 text-[10px] text-amber-700 dark:text-amber-300"
                                                >
                                                    Pendiente verificación
                                                </Badge>
                                            )}
                                        </span>
                                    ) : (
                                        <span className="text-amber-600">
                                            Sin titular designado
                                        </span>
                                    )}
                                </div>
                                {company.economic_activity && (
                                    <div>
                                        <span className="text-muted-foreground">
                                            Giro / CIIU:
                                        </span>{' '}
                                        {company.economic_activity}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Locations & Interactive Map Showcase (Read-Only SaaS Governance View) */}
                    <div className="space-y-2 border-t pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                <MapPin className="h-4 w-4 text-emerald-600" />
                                Sedes y Ubicación Geográfica (
                                {company.locations.length}
                                {company.license.max_branches !== null &&
                                company.license.max_branches !== undefined
                                    ? ` / ${company.license.max_branches} permitidas`
                                    : ''}
                                )
                            </h4>
                            <span className="text-[11px] text-muted-foreground">
                                Autogestionadas por el titular en{' '}
                                <code>/app/{company.slug}</code>
                            </span>
                        </div>

                        {company.locations.length === 0 ? (
                            <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                                La empresa aún no ha registrado sedes o
                                sucursales desde su espacio comercial ERP.
                            </p>
                        ) : (
                            <div className="space-y-3">
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {company.locations.map((loc) => (
                                        <div
                                            key={loc.id}
                                            className="rounded-lg border bg-muted/20 p-2.5 text-xs"
                                        >
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="font-semibold text-foreground">
                                                    {loc.name}
                                                </span>
                                                {loc.is_primary && (
                                                    <Badge
                                                        variant="secondary"
                                                        className="px-1.5 py-0 text-[10px]"
                                                    >
                                                        Principal
                                                    </Badge>
                                                )}
                                                {loc.code && (
                                                    <code className="rounded bg-muted px-1 text-[10px]">
                                                        {loc.code}
                                                    </code>
                                                )}
                                                {!loc.is_active && (
                                                    <Badge
                                                        variant="outline"
                                                        className="px-1.5 py-0 text-[10px]"
                                                    >
                                                        Inactiva
                                                    </Badge>
                                                )}
                                            </div>
                                            <p className="mt-1 text-muted-foreground">
                                                {loc.address}
                                                {(loc.district ||
                                                    loc.city_province ||
                                                    loc.state_region) &&
                                                    ` • ${[
                                                        loc.district,
                                                        loc.city_province,
                                                        loc.state_region,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(', ')}`}
                                            </p>
                                            {loc.phone && (
                                                <p className="mt-0.5 text-[11px] text-muted-foreground">
                                                    Tel: {loc.phone}
                                                </p>
                                            )}
                                        </div>
                                    ))}
                                </div>

                                {hasGeocodedLocations && (
                                    <LeafletLocationMap
                                        locations={mapPoints}
                                        countryCode={company.country_code}
                                        editable={false}
                                        heightClass="h-56"
                                    />
                                )}
                            </div>
                        )}
                    </div>

                    {/* 1. Financial KPIs of the Customer */}
                    <div className="space-y-2 border-t pt-4">
                        <div className="flex items-center justify-between">
                            <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                <Banknote className="h-4 w-4 text-emerald-600" />
                                1. Resumen Económico e Historial de Cobranza B2B
                            </h4>
                            {can.view_billing && (
                                <Link
                                    href={`/platform/billing?company=${encodeURIComponent(company.slug)}`}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                >
                                    Ver Libro de Cobranza
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                </Link>
                            )}
                        </div>

                        <div className="grid gap-3 sm:grid-cols-4">
                            <div className="rounded-lg border bg-emerald-500/5 p-3">
                                <div className="text-[11px] text-muted-foreground">
                                    Mensualidad Activa
                                </div>
                                <div className="mt-0.5 text-base font-bold text-emerald-700 dark:text-emerald-300">
                                    {formatMoney(
                                        company.billing?.mrr ?? 0,
                                        company.billing?.currency_code ?? 'PEN',
                                    )}
                                </div>
                            </div>

                            <div className="rounded-lg border bg-muted/30 p-3">
                                <div className="text-[11px] text-muted-foreground">
                                    Total Histórico Cobrado
                                </div>
                                <div className="mt-0.5 text-base font-bold">
                                    {formatMoney(
                                        company.billing?.ltv_paid ?? 0,
                                        company.billing?.currency_code ?? 'PEN',
                                    )}
                                </div>
                            </div>

                            <div className="rounded-lg border bg-muted/30 p-3">
                                <div className="text-[11px] text-muted-foreground">
                                    Saldo por Cobrar
                                </div>
                                <div className="mt-0.5 text-base font-bold">
                                    {formatMoney(
                                        company.billing?.pending_balance ?? 0,
                                        company.billing?.currency_code ?? 'PEN',
                                    )}
                                </div>
                            </div>

                            <div
                                className={`rounded-lg border p-3 ${
                                    (company.billing?.overdue_balance ?? 0) > 0
                                        ? 'border-destructive/40 bg-destructive/5'
                                        : 'bg-muted/30'
                                }`}
                            >
                                <div className="text-[11px] text-muted-foreground">
                                    Deuda Vencida (Mora)
                                </div>
                                <div
                                    className={`mt-0.5 text-base font-bold ${
                                        (company.billing?.overdue_balance ??
                                            0) > 0
                                            ? 'text-destructive'
                                            : 'text-emerald-600'
                                    }`}
                                >
                                    {formatMoney(
                                        company.billing?.overdue_balance ?? 0,
                                        company.billing?.currency_code ?? 'PEN',
                                    )}
                                </div>
                            </div>
                        </div>

                        {company.billing &&
                            company.billing.recent_invoices.length > 0 && (
                                <div className="rounded-lg border p-3 text-xs">
                                    <div className="mb-2 font-medium text-muted-foreground">
                                        Últimos Documentos de Cobro B2B (
                                        {company.billing.invoices_count}{' '}
                                        emitidos)
                                    </div>
                                    <div className="divide-y">
                                        {company.billing.recent_invoices.map(
                                            (inv) => (
                                                <div
                                                    key={inv.id}
                                                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <code className="rounded bg-muted px-1.5 py-0.5 font-semibold">
                                                            {inv.invoice_number}
                                                        </code>
                                                        <span>
                                                            {inv.concept}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-semibold">
                                                            {formatMoney(
                                                                inv.total_amount,
                                                                inv.currency_code,
                                                            )}
                                                        </span>
                                                        <Badge
                                                            variant={
                                                                inv.status ===
                                                                'paid'
                                                                    ? 'secondary'
                                                                    : inv.status ===
                                                                        'overdue'
                                                                      ? 'destructive'
                                                                      : 'outline'
                                                            }
                                                            className="text-[10px] uppercase"
                                                        >
                                                            {inv.status ===
                                                            'paid'
                                                                ? 'Pagada'
                                                                : inv.status ===
                                                                    'overdue'
                                                                  ? 'Vencida'
                                                                  : inv.status ===
                                                                      'pending'
                                                                    ? 'Pendiente'
                                                                    : 'Anulada'}
                                                        </Badge>
                                                    </div>
                                                </div>
                                            ),
                                        )}
                                    </div>
                                </div>
                            )}
                    </div>

                    {/* 2. Contract, Seats & Enabled Commercial Modules */}
                    <div className="space-y-2 border-t pt-4">
                        <div className="flex items-center justify-between">
                            <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                <KeyRound className="h-4 w-4 text-primary" />
                                2. Contrato de Licencia, Asientos y Módulos
                                Comerciales
                            </h4>
                            {can.view_licenses && (
                                <Link
                                    href={`/platform/licenses?company=${encodeURIComponent(company.slug)}`}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                >
                                    Gestionar Contrato
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                </Link>
                            )}
                        </div>

                        <div className="grid gap-3 rounded-lg border bg-muted/30 p-3.5 text-xs sm:grid-cols-2">
                            <div className="space-y-1">
                                <div>
                                    <span className="text-muted-foreground">
                                        Plan Vigente:
                                    </span>{' '}
                                    <strong>
                                        {company.license.plan_name ??
                                            'Sin licencia activa'}
                                    </strong>
                                </div>
                                <div>
                                    <span className="text-muted-foreground">
                                        Clave:
                                    </span>{' '}
                                    <code>
                                        {company.license.license_key ?? 'N/A'}
                                    </code>
                                </div>
                                <div>
                                    <span className="text-muted-foreground">
                                        Cupo de Usuarios:
                                    </span>{' '}
                                    {company.license.max_users !== null ? (
                                        <strong>
                                            {company.active_members_count} /{' '}
                                            {company.license.max_users} asientos
                                            ocupados
                                        </strong>
                                    ) : (
                                        <span className="text-muted-foreground">
                                            Sin licencia vigente (
                                            {company.active_members_count}{' '}
                                            miembros)
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <div className="text-muted-foreground">
                                    Módulos Habilitados (
                                    {company.license.enabled_modules.length}):
                                </div>
                                <div className="flex flex-wrap gap-1">
                                    {company.license.enabled_modules.length ===
                                    0 ? (
                                        <span className="text-muted-foreground">
                                            Ninguno
                                        </span>
                                    ) : (
                                        company.license.enabled_modules.map(
                                            (slug) => (
                                                <Badge
                                                    key={slug}
                                                    variant="secondary"
                                                    className="text-[11px]"
                                                >
                                                    {resolveModuleLabel(slug)}
                                                </Badge>
                                            ),
                                        )
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* 3. PostgreSQL Multi-Tenant Storage & Identity */}
                    <div className="space-y-2 border-t pt-4">
                        <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                            <Database className="h-4 w-4 text-blue-600" />
                            3. Aislamiento PostgreSQL, API y Almacenamiento
                            Físico
                        </h4>
                        <div className="grid gap-3 rounded-lg border bg-muted/30 p-3.5 text-xs sm:grid-cols-4">
                            <div>
                                <span className="text-muted-foreground">
                                    Base de Datos:
                                </span>
                                <div className="mt-0.5 font-mono font-semibold">
                                    {company.provisioning.database ??
                                        `rec_tenant_${company.id}`}
                                </div>
                            </div>
                            <div>
                                <span className="text-muted-foreground">
                                    Tamaño (<code>pg_database_size</code>):
                                </span>
                                <div className="mt-0.5 font-mono font-bold text-primary">
                                    {company.provisioning
                                        .database_size_pretty ??
                                        'Sin aprovisionar'}
                                </div>
                            </div>
                            <div>
                                <span className="text-muted-foreground">
                                    Rol DML:
                                </span>
                                <div className="mt-0.5 font-mono">
                                    {company.provisioning.app_username ??
                                        `rec_app_${company.id}`}
                                </div>
                            </div>
                            <div>
                                <span className="text-muted-foreground">
                                    Llaves API Storefront:
                                </span>
                                <div className="mt-0.5 font-semibold">
                                    {company.storefront_api_keys_count} activas
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        Cerrar Expediente
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
