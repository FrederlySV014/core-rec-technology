import { Building2, Edit2, MapPin, Plus, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { InternationalPhoneInput } from '@/components/platform/international-phone-input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    type FiscalCountry,
    sanitizeDigitsInput,
    sanitizeGeneralTextInput,
    sanitizePostalCodeInput,
    sanitizeTerritorialInput,
} from '@/lib/fiscal-validation';
import {
    type GeocodingSuggestion,
    LeafletLocationMap,
    type MapLocationPoint,
} from './leaflet-location-map';
import { type CompanyLocationFormItem, createEmptyLocationForm } from './types';

interface CompanyLocationsManagerProps {
    prefix: string;
    country: FiscalCountry;
    countries: FiscalCountry[];
    locations: CompanyLocationFormItem[];
    errors: Record<string, string | undefined>;
    maxBranches?: number | null;
    fiscalFallback?: {
        fiscal_address: string;
        ubigeo: string;
        state_region: string;
        city_province: string;
        district: string;
        postal_code: string;
        contact_phone: string;
    };
    onChange: (nextLocations: CompanyLocationFormItem[]) => void;
    onClearError?: (errorKey: string) => void;
}

function parseCoord(raw: string): number | null {
    const trimmed = raw.trim();
    if (trimmed === '') {
        return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
}

function applyResolvedAddressFields(
    loc: CompanyLocationFormItem,
    resolved: GeocodingSuggestion,
    countryCode: string,
): CompanyLocationFormItem {
    const next: CompanyLocationFormItem = { ...loc };

    if (resolved.address) {
        next.address = sanitizeGeneralTextInput(resolved.address).slice(0, 300);
    }
    if (resolved.state_region) {
        next.state_region = sanitizeTerritorialInput(
            resolved.state_region,
        ).slice(0, 100);
    }
    if (resolved.city_province) {
        next.city_province = sanitizeTerritorialInput(
            resolved.city_province,
        ).slice(0, 100);
    }
    if (resolved.district) {
        next.district = sanitizeTerritorialInput(resolved.district).slice(
            0,
            100,
        );
    }
    if (resolved.postal_code) {
        const cleanPostal = sanitizePostalCodeInput(
            resolved.postal_code,
            countryCode,
        );
        if (cleanPostal) {
            next.postal_code = cleanPostal;
        }
    }

    return next;
}

export function CompanyLocationsManager({
    prefix,
    country,
    countries,
    locations,
    errors,
    maxBranches = null,
    fiscalFallback,
    onChange,
    onClearError,
}: CompanyLocationsManagerProps) {
    const [selectedKey, setSelectedKey] = useState<string | null>(
        locations[0]?.localKey ?? null,
    );

    const activeIndex = Math.max(
        0,
        locations.findIndex((loc) => loc.localKey === selectedKey),
    );
    const activeLocation = locations[activeIndex] ?? locations[0] ?? null;

    const getFieldError = (
        index: number,
        field: string,
    ): string | undefined => {
        return errors[`locations.${index}.${field}`];
    };

    const clearFieldError = (index: number, field: string) => {
        onClearError?.(`locations.${index}.${field}`);
    };

    const updateActiveField = <K extends keyof CompanyLocationFormItem>(
        field: K,
        value: CompanyLocationFormItem[K],
    ) => {
        if (!activeLocation) {
            return;
        }
        clearFieldError(activeIndex, field);
        onChange(
            locations.map((loc, idx) =>
                idx === activeIndex ? { ...loc, [field]: value } : loc,
            ),
        );
    };

    const handleAddLocation = (prefillFromFiscal = false) => {
        onClearError?.('locations');
        const isFirst = locations.length === 0;
        const nextItem = createEmptyLocationForm(isFirst, locations.length);

        if (prefillFromFiscal && fiscalFallback) {
            nextItem.address = sanitizeGeneralTextInput(
                fiscalFallback.fiscal_address,
            );
            nextItem.ubigeo = fiscalFallback.ubigeo;
            nextItem.state_region = sanitizeTerritorialInput(
                fiscalFallback.state_region,
            );
            nextItem.city_province = sanitizeTerritorialInput(
                fiscalFallback.city_province,
            );
            nextItem.district = sanitizeTerritorialInput(
                fiscalFallback.district,
            );
            nextItem.postal_code = sanitizePostalCodeInput(
                fiscalFallback.postal_code,
                country.code,
            );
            nextItem.phone = fiscalFallback.contact_phone;
        }

        const nextList = [...locations, nextItem];
        onChange(nextList);
        setSelectedKey(nextItem.localKey);
    };

    const handleSetPrimary = (targetIndex: number) => {
        onClearError?.('locations');
        onChange(
            locations.map((loc, idx) => ({
                ...loc,
                is_primary: idx === targetIndex,
            })),
        );
    };

    const handleDeleteLocation = (targetIndex: number) => {
        onClearError?.('locations');
        const nextList = locations.filter((_, idx) => idx !== targetIndex);
        if (nextList.length > 0 && !nextList.some((loc) => loc.is_primary)) {
            nextList[0] = { ...nextList[0], is_primary: true };
        }
        onChange(nextList);
        if (nextList.length > 0) {
            const fallbackIndex = Math.min(targetIndex, nextList.length - 1);
            setSelectedKey(nextList[fallbackIndex].localKey);
        } else {
            setSelectedKey(null);
        }
    };

    const handlePickCoordinates = (
        lat: number,
        lng: number,
        resolved?: GeocodingSuggestion | null,
    ) => {
        // If user clicks on the map before adding any sede, automatically create Sede Principal.
        if (!activeLocation) {
            let created = createEmptyLocationForm(true, 0);
            created.latitude = lat.toFixed(6);
            created.longitude = lng.toFixed(6);
            if (resolved) {
                created = applyResolvedAddressFields(
                    created,
                    resolved,
                    country.code,
                );
            }
            onChange([created]);
            setSelectedKey(created.localKey);
            return;
        }

        clearFieldError(activeIndex, 'latitude');
        clearFieldError(activeIndex, 'longitude');

        if (resolved) {
            clearFieldError(activeIndex, 'address');
            clearFieldError(activeIndex, 'state_region');
            clearFieldError(activeIndex, 'city_province');
            clearFieldError(activeIndex, 'district');
            clearFieldError(activeIndex, 'postal_code');
        }

        onChange(
            locations.map((loc, idx) => {
                if (idx !== activeIndex) {
                    return loc;
                }

                const withCoords: CompanyLocationFormItem = {
                    ...loc,
                    latitude: lat.toFixed(6),
                    longitude: lng.toFixed(6),
                };

                return resolved
                    ? applyResolvedAddressFields(
                          withCoords,
                          resolved,
                          country.code,
                      )
                    : withCoords;
            }),
        );
    };

    const mapPoints: MapLocationPoint[] = locations.map((loc) => ({
        localKey: loc.localKey,
        name: loc.name,
        address: loc.address,
        isPrimary: loc.is_primary,
        latitude: parseCoord(loc.latitude),
        longitude: parseCoord(loc.longitude),
        phone: loc.phone || null,
        isActive: loc.is_active,
    }));

    const hasIndexError = (index: number): boolean => {
        const prefixKey = `locations.${index}.`;
        return Object.keys(errors).some(
            (key) => key.startsWith(prefixKey) && Boolean(errors[key]),
        );
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        Sede Principal y Sedes / Sucursales ({locations.length})
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                        Haz clic en cualquier punto del mapa para fijar el pin y
                        completar dirección, distrito y código postal. Recuerda
                        guardar cambios al finalizar.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {maxBranches !== null && maxBranches !== undefined && (
                        <Badge variant="outline" className="text-[11px]">
                            Licencia: hasta {maxBranches} sedes
                        </Badge>
                    )}
                    {locations.length === 0 &&
                        fiscalFallback?.fiscal_address && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-8 gap-1 text-xs"
                                onClick={() => handleAddLocation(true)}
                            >
                                <Building2 className="h-3.5 w-3.5" />
                                Importar Domicilio Fiscal
                            </Button>
                        )}
                    <Button
                        type="button"
                        size="sm"
                        variant={locations.length === 0 ? 'default' : 'outline'}
                        className="h-8 gap-1 text-xs"
                        onClick={() => handleAddLocation(false)}
                    >
                        <Plus className="h-3.5 w-3.5" />
                        {locations.length === 0
                            ? 'Agregar Sede Principal'
                            : 'Agregar Sede / Sucursal'}
                    </Button>
                </div>
            </div>

            {errors.locations && <InputError message={errors.locations} />}

            {/* Interactive Map is always visible for immediate click-to-geolocate */}
            <LeafletLocationMap
                locations={mapPoints}
                activeKey={activeLocation?.localKey ?? null}
                countryCode={country.code}
                editable={true}
                heightClass="h-56"
                suggestedSearchQuery={
                    activeLocation
                        ? [
                              activeLocation.address,
                              activeLocation.district,
                              activeLocation.city_province,
                              country.name,
                          ]
                              .filter(Boolean)
                              .join(', ')
                        : [
                              fiscalFallback?.fiscal_address,
                              fiscalFallback?.district,
                              fiscalFallback?.city_province,
                              country.name,
                          ]
                              .filter(Boolean)
                              .join(', ')
                }
                onSelectLocation={(key) => setSelectedKey(key)}
                onPickCoordinates={handlePickCoordinates}
            />

            {locations.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
                    <span>
                        No hay sedes registradas aún. Haz clic en el mapa o
                        pulsa <strong>Agregar Sede Principal</strong> para
                        empezar.
                    </span>
                </div>
            ) : (
                <div className="space-y-4">
                    {/* Structured Sedes & Sucursales List with Edit/Primary/Delete actions */}
                    <div className="grid gap-2 sm:grid-cols-2">
                        {locations.map((loc, idx) => {
                            const isSelected = idx === activeIndex;
                            const hasCoords =
                                parseCoord(loc.latitude) !== null &&
                                parseCoord(loc.longitude) !== null;
                            const hasErr = hasIndexError(idx);

                            return (
                                <div
                                    key={loc.localKey}
                                    className={`flex items-start justify-between gap-2 rounded-lg border p-2.5 text-xs transition-colors ${
                                        isSelected
                                            ? 'border-primary bg-primary/5 shadow-xs'
                                            : 'bg-background hover:bg-muted/30'
                                    } ${hasErr ? 'border-destructive' : ''}`}
                                >
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setSelectedKey(loc.localKey)
                                        }
                                        className="min-w-0 flex-1 text-left"
                                    >
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span
                                                className={`h-2 w-2 shrink-0 rounded-full ${
                                                    loc.is_primary
                                                        ? 'bg-emerald-600'
                                                        : 'bg-blue-600'
                                                }`}
                                            />
                                            <span className="truncate font-semibold text-foreground">
                                                {loc.name || `Sede ${idx + 1}`}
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
                                        <p className="mt-0.5 truncate text-muted-foreground">
                                            {loc.address || 'Sin dirección'}
                                            {loc.district
                                                ? ` • ${loc.district}`
                                                : ''}
                                        </p>
                                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                                            {hasCoords
                                                ? `Pin: ${loc.latitude}, ${loc.longitude}`
                                                : 'Sin coordenadas en mapa'}
                                            {hasErr && (
                                                <span className="ml-2 font-medium text-destructive">
                                                    • Con errores
                                                </span>
                                            )}
                                        </p>
                                    </button>

                                    <div className="flex shrink-0 items-center gap-1">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant={
                                                isSelected
                                                    ? 'secondary'
                                                    : 'ghost'
                                            }
                                            className="h-7 w-7 p-0"
                                            title="Editar sede"
                                            onClick={() =>
                                                setSelectedKey(loc.localKey)
                                            }
                                        >
                                            <Edit2 className="h-3.5 w-3.5" />
                                        </Button>
                                        {!loc.is_primary && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                className="h-7 w-7 p-0 text-amber-600 hover:text-amber-700"
                                                title="Marcar como Sede Principal"
                                                onClick={() =>
                                                    handleSetPrimary(idx)
                                                }
                                            >
                                                <Star className="h-3.5 w-3.5" />
                                            </Button>
                                        )}
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                                            title="Eliminar sede"
                                            onClick={() =>
                                                handleDeleteLocation(idx)
                                            }
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Selected Sede Editor */}
                    {activeLocation && (
                        <div className="space-y-3 rounded-lg border bg-muted/15 p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                                <div className="flex items-center gap-2">
                                    <MapPin className="h-4 w-4 text-primary" />
                                    <span className="text-xs font-semibold">
                                        Editando:{' '}
                                        {activeLocation.name ||
                                            `Sede ${activeIndex + 1}`}
                                    </span>
                                    {activeLocation.is_primary && (
                                        <Badge
                                            variant="secondary"
                                            className="text-[10px]"
                                        >
                                            Sede Principal
                                        </Badge>
                                    )}
                                    {!activeLocation.is_active && (
                                        <Badge
                                            variant="outline"
                                            className="text-[10px]"
                                        >
                                            Inactiva
                                        </Badge>
                                    )}
                                </div>

                                <div className="flex items-center gap-1.5">
                                    {!activeLocation.is_primary && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="h-7 gap-1 px-2 text-xs"
                                            onClick={() =>
                                                handleSetPrimary(activeIndex)
                                            }
                                        >
                                            <Star className="h-3 w-3" />
                                            Hacer Principal
                                        </Button>
                                    )}
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        className="h-7 gap-1 px-2 text-xs text-destructive hover:text-destructive"
                                        onClick={() =>
                                            handleDeleteLocation(activeIndex)
                                        }
                                    >
                                        <Trash2 className="h-3 w-3" />
                                        Quitar Sede
                                    </Button>
                                </div>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                <div className="space-y-1 sm:col-span-2">
                                    <Label
                                        htmlFor={`${prefix}-loc-name-${activeIndex}`}
                                    >
                                        Nombre de Sede{' '}
                                        <span className="text-destructive">
                                            *
                                        </span>
                                    </Label>
                                    <Input
                                        id={`${prefix}-loc-name-${activeIndex}`}
                                        aria-invalid={Boolean(
                                            getFieldError(activeIndex, 'name'),
                                        )}
                                        maxLength={120}
                                        value={activeLocation.name}
                                        onChange={(e) =>
                                            updateActiveField(
                                                'name',
                                                sanitizeGeneralTextInput(
                                                    e.target.value,
                                                ),
                                            )
                                        }
                                        placeholder="Ej. Sede Principal Lima / Sucursal Miraflores"
                                    />
                                    <InputError
                                        message={getFieldError(
                                            activeIndex,
                                            'name',
                                        )}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label
                                        htmlFor={`${prefix}-loc-code-${activeIndex}`}
                                    >
                                        Código Establecimiento (SUNAT)
                                    </Label>
                                    <Input
                                        id={`${prefix}-loc-code-${activeIndex}`}
                                        aria-invalid={Boolean(
                                            getFieldError(activeIndex, 'code'),
                                        )}
                                        maxLength={30}
                                        value={activeLocation.code}
                                        onChange={(e) =>
                                            updateActiveField(
                                                'code',
                                                e.target.value
                                                    .toUpperCase()
                                                    .replace(
                                                        /[^A-Z0-9_-]/g,
                                                        '',
                                                    ),
                                            )
                                        }
                                        placeholder="0000"
                                    />
                                    <InputError
                                        message={getFieldError(
                                            activeIndex,
                                            'code',
                                        )}
                                    />
                                </div>

                                <div className="space-y-1 sm:col-span-2">
                                    <Label
                                        htmlFor={`${prefix}-loc-address-${activeIndex}`}
                                    >
                                        Dirección Exacta{' '}
                                        <span className="text-destructive">
                                            *
                                        </span>
                                    </Label>
                                    <Input
                                        id={`${prefix}-loc-address-${activeIndex}`}
                                        aria-invalid={Boolean(
                                            getFieldError(
                                                activeIndex,
                                                'address',
                                            ),
                                        )}
                                        maxLength={300}
                                        value={activeLocation.address}
                                        onChange={(e) =>
                                            updateActiveField(
                                                'address',
                                                sanitizeGeneralTextInput(
                                                    e.target.value,
                                                ),
                                            )
                                        }
                                        placeholder="Ej. Av. Javier Prado Este 4200, Of. 501"
                                    />
                                    <InputError
                                        message={getFieldError(
                                            activeIndex,
                                            'address',
                                        )}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label
                                        htmlFor={`${prefix}-loc-phone-${activeIndex}`}
                                    >
                                        Teléfono de Sede
                                    </Label>
                                    <InternationalPhoneInput
                                        id={`${prefix}-loc-phone-${activeIndex}`}
                                        value={activeLocation.phone}
                                        countries={countries}
                                        defaultCountryCode={country.code}
                                        invalid={Boolean(
                                            getFieldError(activeIndex, 'phone'),
                                        )}
                                        onChange={(formatted) =>
                                            updateActiveField(
                                                'phone',
                                                formatted,
                                            )
                                        }
                                    />
                                    <InputError
                                        message={getFieldError(
                                            activeIndex,
                                            'phone',
                                        )}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label
                                        htmlFor={`${prefix}-loc-reference-${activeIndex}`}
                                    >
                                        Referencia de Ubicación
                                    </Label>
                                    <Input
                                        id={`${prefix}-loc-reference-${activeIndex}`}
                                        aria-invalid={Boolean(
                                            getFieldError(
                                                activeIndex,
                                                'reference',
                                            ),
                                        )}
                                        maxLength={255}
                                        value={activeLocation.reference}
                                        onChange={(e) =>
                                            updateActiveField(
                                                'reference',
                                                sanitizeGeneralTextInput(
                                                    e.target.value,
                                                ),
                                            )
                                        }
                                        placeholder="Ej. Frente al C.C. Jockey Plaza"
                                    />
                                    <InputError
                                        message={getFieldError(
                                            activeIndex,
                                            'reference',
                                        )}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label
                                        htmlFor={`${prefix}-loc-state-${activeIndex}`}
                                    >
                                        {
                                            country.territorial_labels
                                                .state_region
                                        }
                                    </Label>
                                    <Input
                                        id={`${prefix}-loc-state-${activeIndex}`}
                                        aria-invalid={Boolean(
                                            getFieldError(
                                                activeIndex,
                                                'state_region',
                                            ),
                                        )}
                                        maxLength={100}
                                        value={activeLocation.state_region}
                                        onChange={(e) =>
                                            updateActiveField(
                                                'state_region',
                                                sanitizeTerritorialInput(
                                                    e.target.value,
                                                ),
                                            )
                                        }
                                    />
                                    <InputError
                                        message={getFieldError(
                                            activeIndex,
                                            'state_region',
                                        )}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label
                                        htmlFor={`${prefix}-loc-city-${activeIndex}`}
                                    >
                                        {
                                            country.territorial_labels
                                                .city_province
                                        }
                                    </Label>
                                    <Input
                                        id={`${prefix}-loc-city-${activeIndex}`}
                                        aria-invalid={Boolean(
                                            getFieldError(
                                                activeIndex,
                                                'city_province',
                                            ),
                                        )}
                                        maxLength={100}
                                        value={activeLocation.city_province}
                                        onChange={(e) =>
                                            updateActiveField(
                                                'city_province',
                                                sanitizeTerritorialInput(
                                                    e.target.value,
                                                ),
                                            )
                                        }
                                    />
                                    <InputError
                                        message={getFieldError(
                                            activeIndex,
                                            'city_province',
                                        )}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label
                                        htmlFor={`${prefix}-loc-district-${activeIndex}`}
                                    >
                                        {country.territorial_labels.district}
                                    </Label>
                                    <Input
                                        id={`${prefix}-loc-district-${activeIndex}`}
                                        aria-invalid={Boolean(
                                            getFieldError(
                                                activeIndex,
                                                'district',
                                            ),
                                        )}
                                        maxLength={100}
                                        value={activeLocation.district}
                                        onChange={(e) =>
                                            updateActiveField(
                                                'district',
                                                sanitizeTerritorialInput(
                                                    e.target.value,
                                                ),
                                            )
                                        }
                                    />
                                    <InputError
                                        message={getFieldError(
                                            activeIndex,
                                            'district',
                                        )}
                                    />
                                </div>

                                {country.territorial_labels.ubigeo && (
                                    <div className="space-y-1">
                                        <Label
                                            htmlFor={`${prefix}-loc-ubigeo-${activeIndex}`}
                                        >
                                            {country.territorial_labels.ubigeo}
                                        </Label>
                                        <Input
                                            id={`${prefix}-loc-ubigeo-${activeIndex}`}
                                            aria-invalid={Boolean(
                                                getFieldError(
                                                    activeIndex,
                                                    'ubigeo',
                                                ),
                                            )}
                                            inputMode={
                                                country.code === 'PE'
                                                    ? 'numeric'
                                                    : 'text'
                                            }
                                            maxLength={
                                                country.code === 'PE' ? 6 : 12
                                            }
                                            value={activeLocation.ubigeo}
                                            onChange={(e) =>
                                                updateActiveField(
                                                    'ubigeo',
                                                    country.code === 'PE'
                                                        ? sanitizeDigitsInput(
                                                              e.target.value,
                                                              6,
                                                          )
                                                        : e.target.value
                                                              .toUpperCase()
                                                              .replace(
                                                                  /[^A-Z0-9-]/g,
                                                                  '',
                                                              )
                                                              .slice(0, 12),
                                                )
                                            }
                                            placeholder={
                                                country.code === 'PE'
                                                    ? '150140'
                                                    : ''
                                            }
                                        />
                                        <InputError
                                            message={getFieldError(
                                                activeIndex,
                                                'ubigeo',
                                            )}
                                        />
                                    </div>
                                )}

                                <div className="space-y-1">
                                    <Label
                                        htmlFor={`${prefix}-loc-postal-${activeIndex}`}
                                    >
                                        {country.territorial_labels.postal_code}
                                    </Label>
                                    <Input
                                        id={`${prefix}-loc-postal-${activeIndex}`}
                                        aria-invalid={Boolean(
                                            getFieldError(
                                                activeIndex,
                                                'postal_code',
                                            ),
                                        )}
                                        inputMode={
                                            country.code === 'PE'
                                                ? 'numeric'
                                                : 'text'
                                        }
                                        maxLength={
                                            country.code === 'PE' ? 5 : 12
                                        }
                                        value={activeLocation.postal_code}
                                        onChange={(e) =>
                                            updateActiveField(
                                                'postal_code',
                                                sanitizePostalCodeInput(
                                                    e.target.value,
                                                    country.code,
                                                ),
                                            )
                                        }
                                        placeholder={
                                            country.code === 'PE'
                                                ? '15023'
                                                : '110111'
                                        }
                                    />
                                    <InputError
                                        message={getFieldError(
                                            activeIndex,
                                            'postal_code',
                                        )}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label
                                        htmlFor={`${prefix}-loc-lat-${activeIndex}`}
                                    >
                                        Latitud
                                    </Label>
                                    <Input
                                        id={`${prefix}-loc-lat-${activeIndex}`}
                                        aria-invalid={Boolean(
                                            getFieldError(
                                                activeIndex,
                                                'latitude',
                                            ),
                                        )}
                                        inputMode="decimal"
                                        value={activeLocation.latitude}
                                        onChange={(e) =>
                                            updateActiveField(
                                                'latitude',
                                                e.target.value.replace(
                                                    /[^0-9.-]/g,
                                                    '',
                                                ),
                                            )
                                        }
                                        placeholder="-12.086500"
                                    />
                                    <InputError
                                        message={getFieldError(
                                            activeIndex,
                                            'latitude',
                                        )}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label
                                        htmlFor={`${prefix}-loc-lng-${activeIndex}`}
                                    >
                                        Longitud
                                    </Label>
                                    <Input
                                        id={`${prefix}-loc-lng-${activeIndex}`}
                                        aria-invalid={Boolean(
                                            getFieldError(
                                                activeIndex,
                                                'longitude',
                                            ),
                                        )}
                                        inputMode="decimal"
                                        value={activeLocation.longitude}
                                        onChange={(e) =>
                                            updateActiveField(
                                                'longitude',
                                                e.target.value.replace(
                                                    /[^0-9.-]/g,
                                                    '',
                                                ),
                                            )
                                        }
                                        placeholder="-76.976200"
                                    />
                                    <InputError
                                        message={getFieldError(
                                            activeIndex,
                                            'longitude',
                                        )}
                                    />
                                </div>

                                <div className="flex flex-wrap items-center gap-4 pt-2 sm:col-span-2 lg:col-span-3">
                                    <label className="flex items-center gap-2 text-xs">
                                        <Checkbox
                                            checked={activeLocation.is_primary}
                                            onCheckedChange={(checked) => {
                                                if (checked) {
                                                    handleSetPrimary(
                                                        activeIndex,
                                                    );
                                                }
                                            }}
                                        />
                                        Sede Principal
                                    </label>
                                    <label className="flex items-center gap-2 text-xs">
                                        <Checkbox
                                            checked={activeLocation.is_active}
                                            onCheckedChange={(checked) =>
                                                updateActiveField(
                                                    'is_active',
                                                    Boolean(checked),
                                                )
                                            }
                                        />
                                        Sede Activa
                                    </label>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
