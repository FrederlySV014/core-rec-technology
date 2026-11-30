import { router } from '@inertiajs/react';
import {
    Building2,
    Clock,
    Edit3,
    Mail,
    MapPin,
    Phone,
    Plus,
    Power,
    Star,
    Trash2,
    UserCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { LeafletLocationMap } from '@/components/platform/companies/leaflet-location-map';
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
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    reverse as geocodingReverseRoute,
    search as geocodingSearchRoute,
} from '@/routes/company/geocoding';
import {
    destroy as destroyLocationRoute,
    primary as setPrimaryLocationRoute,
    toggleStatus as toggleLocationStatusRoute,
} from '@/routes/company/settings/locations';
import { LocationFormDialog } from './location-form-dialog';
import type {
    CompanyLocationItem,
    CountryMeta,
    EligibleManager,
    LocationLimits,
} from './types';

interface LocationsTabProps {
    companySlug: string;
    locations: CompanyLocationItem[];
    eligibleManagers: EligibleManager[];
    limits: LocationLimits;
    countryMeta: CountryMeta;
    canUpdate: boolean;
}

export function LocationsTab({
    companySlug,
    locations,
    eligibleManagers,
    limits,
    countryMeta,
    canUpdate,
}: LocationsTabProps) {
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingLocation, setEditingLocation] =
        useState<CompanyLocationItem | null>(null);
    const [deletingLocation, setDeletingLocation] =
        useState<CompanyLocationItem | null>(null);
    const [selectedMapKey, setSelectedMapKey] = useState<string | null>(
        locations[0] ? `loc-${locations[0].id}` : null,
    );
    const [busyLocationId, setBusyLocationId] = useState<number | null>(null);

    const mapPoints = useMemo(
        () =>
            locations.map((loc) => ({
                localKey: `loc-${loc.id}`,
                name: loc.name,
                address: loc.address,
                isPrimary: loc.is_primary,
                isActive: loc.is_active,
                latitude: loc.latitude,
                longitude: loc.longitude,
                phone: loc.phone,
            })),
        [locations],
    );

    const hasCoordinates = useMemo(
        () =>
            locations.some(
                (loc) => loc.latitude !== null && loc.longitude !== null,
            ),
        [locations],
    );

    const openCreate = () => {
        setEditingLocation(null);
        setDialogOpen(true);
    };

    const openEdit = (loc: CompanyLocationItem) => {
        setEditingLocation(loc);
        setDialogOpen(true);
    };

    const handleSetPrimary = (loc: CompanyLocationItem) => {
        setBusyLocationId(loc.id);
        router.post(
            setPrimaryLocationRoute.url({
                company: companySlug,
                location: loc.id,
            }),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(`"${loc.name}" es ahora la sede principal.`);
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo cambiar la sede principal.',
                    );
                },
                onFinish: () => setBusyLocationId(null),
            },
        );
    };

    const handleToggleStatus = (loc: CompanyLocationItem) => {
        setBusyLocationId(loc.id);
        router.patch(
            toggleLocationStatusRoute.url({
                company: companySlug,
                location: loc.id,
            }),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        loc.is_active
                            ? `Sede "${loc.name}" desactivada.`
                            : `Sede "${loc.name}" activada.`,
                    );
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo cambiar el estado de la sede.',
                    );
                },
                onFinish: () => setBusyLocationId(null),
            },
        );
    };

    const confirmDelete = () => {
        if (!deletingLocation) {
            return;
        }
        const target = deletingLocation;
        setBusyLocationId(target.id);
        router.delete(
            destroyLocationRoute.url({
                company: companySlug,
                location: target.id,
            }),
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(`Sede "${target.name}" eliminada.`);
                    setDeletingLocation(null);
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo eliminar la sede.',
                    );
                },
                onFinish: () => setBusyLocationId(null),
            },
        );
    };

    const usagePercent =
        limits.max_branches && limits.max_branches > 0
            ? Math.min(
                  100,
                  Math.round(
                      (limits.active_locations_count / limits.max_branches) *
                          100,
                  ),
              )
            : 0;

    return (
        <div className="space-y-6">
            {/* Capacity Banner */}
            <Card>
                <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold">
                                Sedes Operativas Activas:
                            </span>
                            <Badge variant="secondary" className="font-mono">
                                {limits.active_locations_count} /{' '}
                                {limits.max_branches ?? 'Ilimitadas'}
                            </Badge>
                            {limits.total_locations_count >
                                limits.active_locations_count && (
                                <span className="text-xs text-muted-foreground">
                                    ({limits.total_locations_count} registradas
                                    en total)
                                </span>
                            )}
                        </div>

                        {limits.max_branches && limits.max_branches > 0 && (
                            <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-muted">
                                <div
                                    className={`h-full transition-all ${
                                        limits.can_add_active_location
                                            ? 'bg-primary'
                                            : 'bg-amber-500'
                                    }`}
                                    style={{ width: `${usagePercent}%` }}
                                />
                            </div>
                        )}

                        <p className="text-xs text-muted-foreground">
                            Cada sede puede tener un código de establecimiento
                            propio, encargado designado y georreferenciación.
                        </p>
                    </div>

                    {canUpdate && (
                        <Button onClick={openCreate} className="gap-1.5">
                            <Plus className="h-4 w-4" />
                            Nueva Sede
                        </Button>
                    )}
                </CardContent>
            </Card>

            {/* Map Overview when coordinates exist */}
            {locations.length > 0 && hasCoordinates && (
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <MapPin className="h-4 w-4 text-primary" />
                            Mapa de Sedes y Sucursales
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Vista consolidada de sedes georreferenciadas (P =
                            Sede Principal, S = Sucursal).
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <LeafletLocationMap
                            locations={mapPoints}
                            activeKey={selectedMapKey}
                            countryCode={countryMeta.code}
                            heightClass="h-64"
                            geocodingSearchUrl={geocodingSearchRoute.url(
                                companySlug,
                            )}
                            geocodingReverseUrl={geocodingReverseRoute.url(
                                companySlug,
                            )}
                            onSelectLocation={(key) => setSelectedMapKey(key)}
                        />
                    </CardContent>
                </Card>
            )}

            {/* Locations Grid */}
            {locations.length > 0 ? (
                <div className="grid gap-4 md:grid-cols-2">
                    {locations.map((loc) => {
                        const isBusy = busyLocationId === loc.id;
                        const managerDisplay =
                            loc.manager_user?.name ?? loc.manager_name;
                        const geoLocation = [
                            loc.district,
                            loc.city_province,
                            loc.state_region,
                        ]
                            .filter(Boolean)
                            .join(', ');

                        return (
                            <Card
                                key={loc.id}
                                className={`transition-colors ${
                                    loc.is_primary
                                        ? 'border-emerald-500/40'
                                        : !loc.is_active
                                          ? 'opacity-75'
                                          : ''
                                }`}
                                onMouseEnter={() =>
                                    setSelectedMapKey(`loc-${loc.id}`)
                                }
                            >
                                <CardHeader className="pb-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <CardTitle className="text-base">
                                                    {loc.name}
                                                </CardTitle>
                                                {loc.is_primary && (
                                                    <Badge className="bg-emerald-600 text-[10px] text-white hover:bg-emerald-600">
                                                        Principal
                                                    </Badge>
                                                )}
                                                <Badge
                                                    variant={
                                                        loc.is_active
                                                            ? 'secondary'
                                                            : 'outline'
                                                    }
                                                    className="text-[10px]"
                                                >
                                                    {loc.is_active
                                                        ? 'Activa'
                                                        : 'Inactiva'}
                                                </Badge>
                                            </div>
                                            <div className="flex flex-wrap gap-2 font-mono text-[11px] text-muted-foreground">
                                                {loc.code && (
                                                    <span>
                                                        Cód: {loc.code}
                                                    </span>
                                                )}
                                                {loc.sunat_establishment_code && (
                                                    <span>
                                                        Estab:{' '}
                                                        {
                                                            loc.sunat_establishment_code
                                                        }
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </CardHeader>

                                <CardContent className="space-y-2.5 text-xs">
                                    <div className="flex items-start gap-2 text-foreground">
                                        <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                        <div>
                                            <p className="font-medium">
                                                {loc.address}
                                            </p>
                                            {loc.reference && (
                                                <p className="text-[11px] text-muted-foreground">
                                                    Ref: {loc.reference}
                                                </p>
                                            )}
                                            {geoLocation && (
                                                <p className="text-[11px] text-muted-foreground">
                                                    {geoLocation}
                                                    {loc.ubigeo
                                                        ? ` • Ubigeo ${loc.ubigeo}`
                                                        : ''}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {managerDisplay && (
                                        <div className="flex items-center gap-2 text-muted-foreground">
                                            <UserCheck className="h-3.5 w-3.5 shrink-0" />
                                            <span>
                                                Encargado:{' '}
                                                <strong className="font-medium text-foreground">
                                                    {managerDisplay}
                                                </strong>
                                            </span>
                                        </div>
                                    )}

                                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                                        {loc.phone && (
                                            <span className="flex items-center gap-1">
                                                <Phone className="h-3 w-3" />
                                                {loc.phone}
                                            </span>
                                        )}
                                        {loc.email && (
                                            <span className="flex items-center gap-1">
                                                <Mail className="h-3 w-3" />
                                                {loc.email}
                                            </span>
                                        )}
                                        {loc.opening_hours && (
                                            <span className="flex items-center gap-1">
                                                <Clock className="h-3 w-3" />
                                                {loc.opening_hours}
                                            </span>
                                        )}
                                    </div>

                                    {canUpdate && (
                                        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                className="h-7 gap-1 px-2.5 text-xs"
                                                disabled={isBusy}
                                                onClick={() => openEdit(loc)}
                                            >
                                                <Edit3 className="h-3 w-3" />
                                                Editar
                                            </Button>

                                            {!loc.is_primary && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-7 gap-1 px-2.5 text-xs"
                                                    disabled={isBusy}
                                                    onClick={() =>
                                                        handleSetPrimary(loc)
                                                    }
                                                >
                                                    <Star className="h-3 w-3 text-amber-500" />
                                                    Hacer Principal
                                                </Button>
                                            )}

                                            {!loc.is_primary && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-7 gap-1 px-2.5 text-xs"
                                                    disabled={isBusy}
                                                    onClick={() =>
                                                        handleToggleStatus(loc)
                                                    }
                                                >
                                                    <Power className="h-3 w-3" />
                                                    {loc.is_active
                                                        ? 'Desactivar'
                                                        : 'Activar'}
                                                </Button>
                                            )}

                                            {(!loc.is_primary ||
                                                locations.length === 1) && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    className="ml-auto h-7 gap-1 px-2 text-xs text-destructive hover:text-destructive"
                                                    disabled={isBusy}
                                                    onClick={() =>
                                                        setDeletingLocation(loc)
                                                    }
                                                >
                                                    <Trash2 className="h-3 w-3" />
                                                    Eliminar
                                                </Button>
                                            )}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            ) : (
                <Card>
                    <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                        <MapPin className="h-10 w-10 text-muted-foreground/50" />
                        <div className="space-y-1">
                            <p className="text-sm font-semibold">
                                Aún no hay sedes registradas
                            </p>
                            <p className="max-w-md text-xs text-muted-foreground">
                                Registra la sede principal (casa matriz) y tus
                                sucursales operativas para asociar responsables,
                                establecimientos SUNAT y ubicaciones.
                            </p>
                        </div>
                        {canUpdate && (
                            <Button
                                onClick={openCreate}
                                size="sm"
                                className="gap-1.5"
                            >
                                <Plus className="h-4 w-4" />
                                Registrar Sede Principal
                            </Button>
                        )}
                    </CardContent>
                </Card>
            )}

            <LocationFormDialog
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                companySlug={companySlug}
                countryMeta={countryMeta}
                eligibleManagers={eligibleManagers}
                editingLocation={editingLocation}
                hasExistingLocations={locations.length > 0}
                canAddActiveLocation={limits.can_add_active_location}
            />

            {/* Delete Confirmation Dialog */}
            <Dialog
                open={deletingLocation !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setDeletingLocation(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Eliminar Sede</DialogTitle>
                        <DialogDescription>
                            ¿Estás seguro de eliminar la sede{' '}
                            <strong>{deletingLocation?.name}</strong>? Esta
                            acción no se puede deshacer.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDeletingLocation(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={busyLocationId !== null}
                            onClick={confirmDelete}
                        >
                            Eliminar Sede
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
