import { useForm } from '@inertiajs/react';
import { Loader2, MapPin, Save } from 'lucide-react';
import { useEffect, type FormEvent } from 'react';
import { toast } from 'sonner';
import InputError from '@/components/input-error';
import {
    LeafletLocationMap,
    type GeocodingSuggestion,
} from '@/components/platform/companies/leaflet-location-map';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    sanitizeDigitsInput,
    sanitizeGeneralTextInput,
    sanitizePersonNameInput,
    sanitizePhoneInput,
    sanitizePostalCodeInput,
    sanitizeTerritorialInput,
} from '@/lib/fiscal-validation';
import {
    reverse as geocodingReverseRoute,
    search as geocodingSearchRoute,
} from '@/routes/company/geocoding';
import {
    store as storeLocationRoute,
    update as updateLocationRoute,
} from '@/routes/company/settings/locations';
import type {
    CompanyLocationItem,
    CountryMeta,
    EligibleManager,
} from './types';

interface LocationFormDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companySlug: string;
    countryMeta: CountryMeta;
    eligibleManagers: EligibleManager[];
    editingLocation: CompanyLocationItem | null;
    hasExistingLocations: boolean;
    canAddActiveLocation: boolean;
}

interface LocationFormState {
    name: string;
    code: string;
    sunat_establishment_code: string;
    is_primary: boolean;
    is_active: boolean;
    address: string;
    reference: string;
    ubigeo: string;
    state_region: string;
    city_province: string;
    district: string;
    postal_code: string;
    phone: string;
    email: string;
    manager_user_id: string;
    manager_name: string;
    opening_hours: string;
    latitude: string;
    longitude: string;
}

function buildInitialState(
    loc: CompanyLocationItem | null,
    hasExistingLocations: boolean,
): LocationFormState {
    if (loc) {
        return {
            name: loc.name,
            code: loc.code ?? '',
            sunat_establishment_code: loc.sunat_establishment_code ?? '',
            is_primary: loc.is_primary,
            is_active: loc.is_active,
            address: loc.address,
            reference: loc.reference ?? '',
            ubigeo: loc.ubigeo ?? '',
            state_region: loc.state_region ?? '',
            city_province: loc.city_province ?? '',
            district: loc.district ?? '',
            postal_code: loc.postal_code ?? '',
            phone: loc.phone ?? '',
            email: loc.email ?? '',
            manager_user_id: loc.manager_user_id
                ? String(loc.manager_user_id)
                : '',
            manager_name: loc.manager_name ?? '',
            opening_hours: loc.opening_hours ?? '',
            latitude: loc.latitude !== null ? String(loc.latitude) : '',
            longitude: loc.longitude !== null ? String(loc.longitude) : '',
        };
    }

    const willBePrimary = !hasExistingLocations;

    return {
        name: willBePrimary ? 'Sede Principal' : '',
        code: willBePrimary ? 'SEDE-01' : '',
        sunat_establishment_code: willBePrimary ? '0000' : '',
        is_primary: willBePrimary,
        is_active: true,
        address: '',
        reference: '',
        ubigeo: '',
        state_region: '',
        city_province: '',
        district: '',
        postal_code: '',
        phone: '',
        email: '',
        manager_user_id: '',
        manager_name: '',
        opening_hours: '',
        latitude: '',
        longitude: '',
    };
}

export function LocationFormDialog({
    open,
    onOpenChange,
    companySlug,
    countryMeta,
    eligibleManagers,
    editingLocation,
    hasExistingLocations,
    canAddActiveLocation,
}: LocationFormDialogProps) {
    const form = useForm<LocationFormState>(
        buildInitialState(editingLocation, hasExistingLocations),
    );

    useEffect(() => {
        if (open) {
            form.setData(
                buildInitialState(editingLocation, hasExistingLocations),
            );
            form.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, editingLocation?.id, hasExistingLocations]);

    const handlePickCoordinates = (
        lat: number,
        lng: number,
        resolved?: GeocodingSuggestion | null,
    ) => {
        form.setData((prev) => ({
            ...prev,
            latitude: String(lat),
            longitude: String(lng),
            address: resolved?.address || prev.address,
            state_region: resolved?.state_region || prev.state_region,
            city_province: resolved?.city_province || prev.city_province,
            district: resolved?.district || prev.district,
            postal_code: resolved?.postal_code || prev.postal_code,
        }));
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();

        const options = {
            preserveScroll: true,
            onSuccess: () => {
                toast.success(
                    editingLocation
                        ? 'Sede actualizada correctamente.'
                        : 'Sede registrada correctamente.',
                );
                onOpenChange(false);
            },
            onError: () => {
                toast.error(
                    'Revisa los campos marcados antes de guardar la sede.',
                );
            },
        };

        if (editingLocation) {
            form.put(
                updateLocationRoute.url({
                    company: companySlug,
                    location: editingLocation.id,
                }),
                options,
            );
            return;
        }

        form.post(storeLocationRoute.url(companySlug), options);
    };

    const parsedLat =
        form.data.latitude.trim() !== '' &&
        Number.isFinite(Number(form.data.latitude))
            ? Number(form.data.latitude)
            : null;
    const parsedLng =
        form.data.longitude.trim() !== '' &&
        Number.isFinite(Number(form.data.longitude))
            ? Number(form.data.longitude)
            : null;

    const territorial = countryMeta.territorial_labels;
    const isCreatingBlockedByLimit = !editingLocation && !canAddActiveLocation;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <MapPin className="h-5 w-5 text-primary" />
                        {editingLocation
                            ? `Editar Sede: ${editingLocation.name}`
                            : 'Registrar Nueva Sede / Sucursal'}
                    </DialogTitle>
                    <DialogDescription>
                        Configura los datos operativos, el código de
                        establecimiento, el encargado y la ubicación en mapa de
                        esta sede.
                    </DialogDescription>
                </DialogHeader>

                {isCreatingBlockedByLimit && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                        Has alcanzado el límite de sedes activas de tu plan. Si
                        registras una nueva sede, puedes crearla como inactiva
                        desmarcando &quot;Sede activa&quot; o desactivar primero
                        otra sucursal.
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1.5 sm:col-span-2">
                            <Label htmlFor="loc-name">
                                Nombre de la Sede{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="loc-name"
                                value={form.data.name}
                                onChange={(e) =>
                                    form.setData(
                                        'name',
                                        sanitizeGeneralTextInput(
                                            e.target.value,
                                        ),
                                    )
                                }
                                placeholder="Ej. Sede Principal Miraflores"
                                maxLength={120}
                            />
                            <InputError message={form.errors.name} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="loc-code">Código Interno</Label>
                            <Input
                                id="loc-code"
                                value={form.data.code}
                                onChange={(e) =>
                                    form.setData(
                                        'code',
                                        sanitizeGeneralTextInput(
                                            e.target.value,
                                        ).toUpperCase(),
                                    )
                                }
                                placeholder="SEDE-01"
                                maxLength={30}
                            />
                            <InputError message={form.errors.code} />
                        </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="loc-sunat-code">
                                {countryMeta.supports_sunat_fields
                                    ? 'Código Establecimiento SUNAT'
                                    : 'Código Establecimiento Fiscal'}
                            </Label>
                            <Input
                                id="loc-sunat-code"
                                value={form.data.sunat_establishment_code}
                                onChange={(e) =>
                                    form.setData(
                                        'sunat_establishment_code',
                                        e.target.value
                                            .toUpperCase()
                                            .replace(/[^A-Z0-9-]/g, '')
                                            .slice(0, 10),
                                    )
                                }
                                placeholder="0000"
                                maxLength={10}
                            />
                            <InputError
                                message={form.errors.sunat_establishment_code}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="loc-phone">Teléfono de Sede</Label>
                            <Input
                                id="loc-phone"
                                value={form.data.phone}
                                onChange={(e) =>
                                    form.setData(
                                        'phone',
                                        sanitizePhoneInput(e.target.value),
                                    )
                                }
                                placeholder={`${countryMeta.phone_code} ${countryMeta.phone_placeholder}`}
                                maxLength={50}
                            />
                            <InputError message={form.errors.phone} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="loc-email">Correo de Sede</Label>
                            <Input
                                id="loc-email"
                                type="email"
                                value={form.data.email}
                                onChange={(e) =>
                                    form.setData('email', e.target.value)
                                }
                                placeholder="sucursal@empresa.com"
                                maxLength={180}
                            />
                            <InputError message={form.errors.email} />
                        </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="loc-manager-user">
                                Miembro Responsable
                            </Label>
                            <Select
                                value={form.data.manager_user_id || '__none__'}
                                onValueChange={(value) => {
                                    const nextId =
                                        value === '__none__' ? '' : value;
                                    const selected = eligibleManagers.find(
                                        (m) => String(m.user_id) === nextId,
                                    );
                                    form.setData((prev) => ({
                                        ...prev,
                                        manager_user_id: nextId,
                                        manager_name: selected
                                            ? selected.name
                                            : prev.manager_name,
                                    }));
                                }}
                            >
                                <SelectTrigger id="loc-manager-user">
                                    <SelectValue placeholder="Seleccionar miembro" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="__none__">
                                        Sin miembro asignado
                                    </SelectItem>
                                    {eligibleManagers.map((manager) => (
                                        <SelectItem
                                            key={manager.user_id}
                                            value={String(manager.user_id)}
                                        >
                                            {manager.name}
                                            {manager.is_owner
                                                ? ' (Titular)'
                                                : ''}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <InputError message={form.errors.manager_user_id} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="loc-manager-name">
                                Nombre de Encargado
                            </Label>
                            <Input
                                id="loc-manager-name"
                                value={form.data.manager_name}
                                onChange={(e) =>
                                    form.setData(
                                        'manager_name',
                                        sanitizePersonNameInput(e.target.value),
                                    )
                                }
                                placeholder="Nombre del encargado operativo"
                                maxLength={150}
                            />
                            <InputError message={form.errors.manager_name} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="loc-hours">
                                Horario de Atención
                            </Label>
                            <Input
                                id="loc-hours"
                                value={form.data.opening_hours}
                                onChange={(e) =>
                                    form.setData(
                                        'opening_hours',
                                        sanitizeGeneralTextInput(
                                            e.target.value,
                                        ),
                                    )
                                }
                                placeholder="Lun-Sáb 09:00 - 19:00"
                                maxLength={255}
                            />
                            <InputError message={form.errors.opening_hours} />
                        </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1.5 sm:col-span-2">
                            <Label htmlFor="loc-address">
                                Dirección Física{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="loc-address"
                                value={form.data.address}
                                onChange={(e) =>
                                    form.setData(
                                        'address',
                                        sanitizeGeneralTextInput(
                                            e.target.value,
                                        ),
                                    )
                                }
                                placeholder="Av. Larco 450, Miraflores"
                                maxLength={300}
                            />
                            <InputError message={form.errors.address} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="loc-reference">Referencia</Label>
                            <Input
                                id="loc-reference"
                                value={form.data.reference}
                                onChange={(e) =>
                                    form.setData(
                                        'reference',
                                        sanitizeGeneralTextInput(
                                            e.target.value,
                                        ),
                                    )
                                }
                                placeholder="Frente al parque / Piso 2"
                                maxLength={255}
                            />
                            <InputError message={form.errors.reference} />
                        </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-5">
                        <div className="space-y-1.5">
                            <Label htmlFor="loc-state">
                                {territorial.state_region}
                            </Label>
                            <Input
                                id="loc-state"
                                value={form.data.state_region}
                                onChange={(e) =>
                                    form.setData(
                                        'state_region',
                                        sanitizeTerritorialInput(
                                            e.target.value,
                                        ),
                                    )
                                }
                                maxLength={100}
                            />
                            <InputError message={form.errors.state_region} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="loc-city">
                                {territorial.city_province}
                            </Label>
                            <Input
                                id="loc-city"
                                value={form.data.city_province}
                                onChange={(e) =>
                                    form.setData(
                                        'city_province',
                                        sanitizeTerritorialInput(
                                            e.target.value,
                                        ),
                                    )
                                }
                                maxLength={100}
                            />
                            <InputError message={form.errors.city_province} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="loc-district">
                                {territorial.district}
                            </Label>
                            <Input
                                id="loc-district"
                                value={form.data.district}
                                onChange={(e) =>
                                    form.setData(
                                        'district',
                                        sanitizeTerritorialInput(
                                            e.target.value,
                                        ),
                                    )
                                }
                                maxLength={100}
                            />
                            <InputError message={form.errors.district} />
                        </div>

                        {territorial.ubigeo && (
                            <div className="space-y-1.5">
                                <Label htmlFor="loc-ubigeo">
                                    {territorial.ubigeo}
                                </Label>
                                <Input
                                    id="loc-ubigeo"
                                    value={form.data.ubigeo}
                                    onChange={(e) =>
                                        form.setData(
                                            'ubigeo',
                                            sanitizeDigitsInput(
                                                e.target.value,
                                                12,
                                            ),
                                        )
                                    }
                                    placeholder="150122"
                                    maxLength={12}
                                />
                                <InputError message={form.errors.ubigeo} />
                            </div>
                        )}

                        <div className="space-y-1.5">
                            <Label htmlFor="loc-postal">
                                {territorial.postal_code}
                            </Label>
                            <Input
                                id="loc-postal"
                                value={form.data.postal_code}
                                onChange={(e) =>
                                    form.setData(
                                        'postal_code',
                                        sanitizePostalCodeInput(
                                            e.target.value,
                                            countryMeta.code,
                                        ),
                                    )
                                }
                                maxLength={20}
                            />
                            <InputError message={form.errors.postal_code} />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label>Ubicación Geográfica en Mapa (Opcional)</Label>
                        <LeafletLocationMap
                            editable
                            countryCode={countryMeta.code}
                            heightClass="h-56"
                            suggestedSearchQuery={[
                                form.data.address,
                                form.data.district,
                                form.data.city_province,
                            ]
                                .filter(Boolean)
                                .join(', ')}
                            geocodingSearchUrl={geocodingSearchRoute.url(
                                companySlug,
                            )}
                            geocodingReverseUrl={geocodingReverseRoute.url(
                                companySlug,
                            )}
                            locations={[
                                {
                                    localKey: 'current-editing',
                                    name: form.data.name || 'Sede',
                                    address:
                                        form.data.address ||
                                        'Haz clic en el mapa para ubicar',
                                    isPrimary: form.data.is_primary,
                                    isActive: form.data.is_active,
                                    latitude: parsedLat,
                                    longitude: parsedLng,
                                    phone: form.data.phone || null,
                                },
                            ]}
                            activeKey="current-editing"
                            onPickCoordinates={handlePickCoordinates}
                        />
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1">
                                <Label htmlFor="loc-lat" className="text-xs">
                                    Latitud
                                </Label>
                                <Input
                                    id="loc-lat"
                                    value={form.data.latitude}
                                    onChange={(e) =>
                                        form.setData('latitude', e.target.value)
                                    }
                                    placeholder="-12.119123"
                                />
                                <InputError message={form.errors.latitude} />
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="loc-lng" className="text-xs">
                                    Longitud
                                </Label>
                                <Input
                                    id="loc-lng"
                                    value={form.data.longitude}
                                    onChange={(e) =>
                                        form.setData(
                                            'longitude',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="-77.028912"
                                />
                                <InputError message={form.errors.longitude} />
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-6 rounded-lg border bg-muted/30 px-4 py-3">
                        <div className="flex items-center space-x-2">
                            <Checkbox
                                id="loc-is-primary"
                                checked={form.data.is_primary}
                                disabled={
                                    !hasExistingLocations ||
                                    Boolean(editingLocation?.is_primary)
                                }
                                onCheckedChange={(checked) => {
                                    const nextPrimary = Boolean(checked);
                                    form.setData((prev) => ({
                                        ...prev,
                                        is_primary: nextPrimary,
                                        is_active: nextPrimary
                                            ? true
                                            : prev.is_active,
                                    }));
                                }}
                            />
                            <Label
                                htmlFor="loc-is-primary"
                                className="cursor-pointer text-xs font-medium"
                            >
                                Marcar como Sede Principal (Casa Matriz)
                            </Label>
                        </div>

                        <div className="flex items-center space-x-2">
                            <Checkbox
                                id="loc-is-active"
                                checked={form.data.is_active}
                                disabled={form.data.is_primary}
                                onCheckedChange={(checked) =>
                                    form.setData('is_active', Boolean(checked))
                                }
                            />
                            <Label
                                htmlFor="loc-is-active"
                                className="cursor-pointer text-xs font-medium"
                            >
                                Sede operativa activa
                            </Label>
                        </div>
                    </div>

                    <DialogFooter className="gap-2 pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            disabled={form.processing}
                            className="gap-1.5"
                        >
                            {form.processing ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Save className="h-4 w-4" />
                            )}
                            {editingLocation ? 'Guardar Cambios' : 'Crear Sede'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
