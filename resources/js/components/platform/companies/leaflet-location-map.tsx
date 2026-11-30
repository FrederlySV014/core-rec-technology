import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Loader2, LocateFixed, MapPin, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { COUNTRY_MAP_DEFAULTS } from './types';

export interface MapLocationPoint {
    localKey: string;
    name: string;
    address: string;
    isPrimary: boolean;
    latitude: number | null;
    longitude: number | null;
    phone?: string | null;
    isActive?: boolean;
}

export interface GeocodingSuggestion {
    display_name: string;
    latitude: number;
    longitude: number;
    address: string;
    state_region: string | null;
    city_province: string | null;
    district: string | null;
    postal_code: string | null;
    country_code: string | null;
}

interface LeafletLocationMapProps {
    locations: MapLocationPoint[];
    activeKey?: string | null;
    countryCode?: string;
    editable?: boolean;
    heightClass?: string;
    suggestedSearchQuery?: string;
    geocodingSearchUrl?: string;
    geocodingReverseUrl?: string;
    onSelectLocation?: (localKey: string) => void;
    onPickCoordinates?: (
        lat: number,
        lng: number,
        resolved?: GeocodingSuggestion | null,
    ) => void;
}

function createPinIcon(
    isPrimary: boolean,
    isSelected: boolean,
    isActive = true,
): L.DivIcon {
    const bgColor = !isActive ? '#64748b' : isPrimary ? '#059669' : '#2563eb';
    const ringStyle = isSelected
        ? 'box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.35), 0 4px 10px rgba(0,0,0,0.35); transform: scale(1.16);'
        : 'box-shadow: 0 2px 6px rgba(0,0,0,0.35);';
    const size = isPrimary ? 26 : 22;

    return L.divIcon({
        className: 'rec-leaflet-pin',
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        popupAnchor: [0, -(size / 2)],
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bgColor};border:2.5px solid #ffffff;display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:10px;font-weight:700;${ringStyle}">${isPrimary ? 'P' : 'S'}</div>`,
    });
}

function escapeHtml(text: string): string {
    return text
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}

export function LeafletLocationMap({
    locations,
    activeKey = null,
    countryCode = 'PE',
    editable = false,
    heightClass = 'h-64',
    suggestedSearchQuery = '',
    geocodingSearchUrl = '/platform/geocoding/search',
    geocodingReverseUrl = '/platform/geocoding/reverse',
    onSelectLocation,
    onPickCoordinates,
}: LeafletLocationMapProps) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<L.Map | null>(null);
    const layerGroupRef = useRef<L.LayerGroup | null>(null);
    const reverseSeqRef = useRef(0);

    const editableRef = useRef(editable);
    editableRef.current = editable;

    const onPickRef = useRef(onPickCoordinates);
    onPickRef.current = onPickCoordinates;

    const onSelectRef = useRef(onSelectLocation);
    onSelectRef.current = onSelectLocation;

    const geocodingSearchUrlRef = useRef(geocodingSearchUrl);
    geocodingSearchUrlRef.current = geocodingSearchUrl;

    const geocodingReverseUrlRef = useRef(geocodingReverseUrl);
    geocodingReverseUrlRef.current = geocodingReverseUrl;

    const [searchTerm, setSearchTerm] = useState('');
    const [searching, setSearching] = useState(false);
    const [searchError, setSearchError] = useState<string | null>(null);
    const [searchResults, setSearchResults] = useState<GeocodingSuggestion[]>(
        [],
    );
    const [reverseInfo, setReverseInfo] = useState<GeocodingSuggestion | null>(
        null,
    );
    const [reverseNotice, setReverseNotice] = useState<string | null>(null);
    const [reversing, setReversing] = useState(false);

    const defaultCenter = useMemo(
        () => COUNTRY_MAP_DEFAULTS[countryCode] ?? COUNTRY_MAP_DEFAULTS.PE,
        [countryCode],
    );

    const geocodedLocations = useMemo(
        () =>
            locations.filter(
                (
                    loc,
                ): loc is MapLocationPoint & {
                    latitude: number;
                    longitude: number;
                } =>
                    loc.latitude !== null &&
                    loc.longitude !== null &&
                    Number.isFinite(loc.latitude) &&
                    Number.isFinite(loc.longitude),
            ),
        [locations],
    );

    const runReverseGeocode = async (lat: number, lng: number) => {
        const seq = ++reverseSeqRef.current;
        setReversing(true);
        setReverseNotice(null);

        try {
            const response = await fetch(
                `${geocodingReverseUrlRef.current}?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`,
                { headers: { Accept: 'application/json' } },
            );
            if (!response.ok || seq !== reverseSeqRef.current) {
                return;
            }
            const payload = (await response.json()) as {
                result?: GeocodingSuggestion | null;
            };

            if (seq !== reverseSeqRef.current) {
                return;
            }

            if (payload.result) {
                setReverseInfo(payload.result);
                onPickRef.current?.(lat, lng, payload.result);
            } else {
                setReverseInfo(null);
                setReverseNotice(
                    'Coordenadas fijadas. No se halló dirección exacta en ese punto; puedes escribirla manualmente.',
                );
            }
        } catch {
            if (seq === reverseSeqRef.current) {
                setReverseNotice(
                    'Coordenadas fijadas. Servicio de nombres de calle temporalmente no disponible.',
                );
            }
        } finally {
            if (seq === reverseSeqRef.current) {
                setReversing(false);
            }
        }
    };

    const handleSearchAddress = async (queryOverride?: string) => {
        const q = (queryOverride ?? searchTerm).trim();
        if (q.length < 2) {
            setSearchError('Ingrese al menos 2 caracteres para buscar.');
            return;
        }

        setSearching(true);
        setSearchError(null);
        try {
            const params = new URLSearchParams({ q });
            if (countryCode) {
                params.set('country_code', countryCode);
            }
            const response = await fetch(
                `${geocodingSearchUrlRef.current}?${params.toString()}`,
                { headers: { Accept: 'application/json' } },
            );

            const payload = (await response.json()) as {
                results?: GeocodingSuggestion[];
                message?: string;
            };

            if (!response.ok) {
                setSearchError(
                    payload.message ?? 'No se pudo consultar el mapa.',
                );
                setSearchResults([]);
                return;
            }

            const results = payload.results ?? [];
            setSearchResults(results);
            if (results.length === 0) {
                setSearchError(
                    'No se encontraron coincidencias. Puedes hacer clic directamente en el mapa para fijar el pin.',
                );
            }
        } catch {
            setSearchError(
                'Error de red al buscar en OpenStreetMap. Fija el pin manualmente en el mapa.',
            );
        } finally {
            setSearching(false);
        }
    };

    const handleSelectSuggestion = (item: GeocodingSuggestion) => {
        setSearchResults([]);
        setSearchError(null);
        setReverseNotice(null);
        setReverseInfo(item);
        mapRef.current?.setView([item.latitude, item.longitude], 16, {
            animate: true,
        });
        onPickRef.current?.(item.latitude, item.longitude, item);
    };

    const handleGeolocate = () => {
        if (!navigator.geolocation) {
            setSearchError(
                'Su navegador no soporta geolocalización automática.',
            );
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const lat = Number(pos.coords.latitude.toFixed(6));
                const lng = Number(pos.coords.longitude.toFixed(6));
                mapRef.current?.setView([lat, lng], 16, { animate: true });
                onPickRef.current?.(lat, lng, null);
                void runReverseGeocode(lat, lng);
            },
            () => {
                setSearchError(
                    'No fue posible obtener la ubicación del navegador.',
                );
            },
            { enableHighAccuracy: true, timeout: 6000 },
        );
    };

    useEffect(() => {
        const container = containerRef.current;
        if (!container || mapRef.current) {
            return;
        }

        const initialTarget = geocodedLocations[0];
        const map = L.map(container, {
            center: initialTarget
                ? [initialTarget.latitude, initialTarget.longitude]
                : [defaultCenter.lat, defaultCenter.lng],
            zoom: initialTarget ? 15 : defaultCenter.zoom,
            scrollWheelZoom: true,
        });

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap',
            maxZoom: 19,
        }).addTo(map);

        const group = L.layerGroup().addTo(map);
        mapRef.current = map;
        layerGroupRef.current = group;

        map.on('click', (evt: L.LeafletMouseEvent) => {
            if (!editableRef.current) {
                return;
            }
            const lat = Number(evt.latlng.lat.toFixed(6));
            const lng = Number(evt.latlng.lng.toFixed(6));
            onPickRef.current?.(lat, lng, null);
            void runReverseGeocode(lat, lng);
        });

        const resizeObserver = new ResizeObserver(() => {
            map.invalidateSize();
        });
        resizeObserver.observe(container);

        const timer = window.setTimeout(() => {
            map.invalidateSize();
        }, 180);

        return () => {
            window.clearTimeout(timer);
            resizeObserver.disconnect();
            map.remove();
            mapRef.current = null;
            layerGroupRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        const map = mapRef.current;
        const group = layerGroupRef.current;
        if (!map || !group) {
            return;
        }

        group.clearLayers();

        for (const loc of geocodedLocations) {
            const isSelected = loc.localKey === activeKey;
            const isDraggable = Boolean(
                editable && isSelected && onPickCoordinates,
            );
            const marker = L.marker([loc.latitude, loc.longitude], {
                icon: createPinIcon(
                    loc.isPrimary,
                    isSelected,
                    loc.isActive ?? true,
                ),
                draggable: isDraggable,
            });

            const popupLines = [
                `<strong>${escapeHtml(loc.name || 'Sede')}</strong>`,
                loc.isPrimary
                    ? ' <span style="color:#059669;">(Principal)</span>'
                    : '',
                loc.address
                    ? `<br/><span>${escapeHtml(loc.address)}</span>`
                    : '',
                loc.phone
                    ? `<br/><span style="color:#64748b;">Tel: ${escapeHtml(loc.phone)}</span>`
                    : '',
            ];
            marker.bindPopup(popupLines.join(''));

            marker.on('click', () => {
                onSelectRef.current?.(loc.localKey);
            });

            if (isDraggable) {
                marker.on('dragend', () => {
                    const pos = marker.getLatLng();
                    const lat = Number(pos.lat.toFixed(6));
                    const lng = Number(pos.lng.toFixed(6));
                    onPickRef.current?.(lat, lng, null);
                    void runReverseGeocode(lat, lng);
                });
            }

            marker.addTo(group);
        }

        if (!editable && geocodedLocations.length > 1) {
            const bounds = L.latLngBounds(
                geocodedLocations.map((l) => [l.latitude, l.longitude]),
            );
            map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
        } else if (activeKey) {
            const activeLoc = geocodedLocations.find(
                (l) => l.localKey === activeKey,
            );
            if (activeLoc) {
                map.setView(
                    [activeLoc.latitude, activeLoc.longitude],
                    Math.max(map.getZoom(), 15),
                    { animate: true },
                );
            }
        } else if (geocodedLocations.length === 1) {
            map.setView(
                [geocodedLocations[0].latitude, geocodedLocations[0].longitude],
                15,
            );
        } else {
            map.setView(
                [defaultCenter.lat, defaultCenter.lng],
                defaultCenter.zoom,
            );
        }
    }, [
        geocodedLocations,
        activeKey,
        editable,
        defaultCenter,
        onPickCoordinates,
    ]);

    return (
        <div className="space-y-2">
            {editable && (
                <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <div className="relative min-w-[200px] flex-1">
                            <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground" />
                            <Input
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        void handleSearchAddress();
                                    }
                                }}
                                placeholder="Buscar dirección o distrito en OpenStreetMap..."
                                className="h-8 pl-8 text-xs"
                            />
                        </div>
                        <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            className="h-8 gap-1 text-xs"
                            disabled={searching}
                            onClick={() => void handleSearchAddress()}
                        >
                            {searching ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Search className="h-3.5 w-3.5" />
                            )}
                            Buscar
                        </Button>
                        {suggestedSearchQuery.trim().length >= 3 && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-8 gap-1 text-xs"
                                disabled={searching}
                                onClick={() => {
                                    setSearchTerm(suggestedSearchQuery);
                                    void handleSearchAddress(
                                        suggestedSearchQuery,
                                    );
                                }}
                            >
                                <MapPin className="h-3.5 w-3.5" />
                                Ubicar dirección
                            </Button>
                        )}
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 gap-1 text-xs"
                            onClick={handleGeolocate}
                            title="Usar mi ubicación actual"
                        >
                            <LocateFixed className="h-3.5 w-3.5" />
                        </Button>
                    </div>

                    {searchError && (
                        <p className="text-xs text-amber-700 dark:text-amber-300">
                            {searchError}
                        </p>
                    )}

                    {searchResults.length > 0 && (
                        <div className="max-h-36 overflow-y-auto rounded-md border bg-popover p-1 text-xs shadow-md">
                            {searchResults.map((item, idx) => (
                                <button
                                    key={`${item.latitude}-${item.longitude}-${idx}`}
                                    type="button"
                                    onClick={() => handleSelectSuggestion(item)}
                                    className="flex w-full items-start gap-2 rounded px-2 py-1.5 text-left hover:bg-accent"
                                >
                                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                                    <span className="line-clamp-2">
                                        {item.display_name}
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}

                    {(reversing || reverseInfo || reverseNotice) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5 text-[11px] text-muted-foreground">
                            {reversing ? (
                                <span className="flex items-center gap-1.5">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    Detectando dirección y datos territoriales
                                    en OpenStreetMap...
                                </span>
                            ) : reverseInfo ? (
                                <>
                                    <span className="line-clamp-1 flex-1">
                                        <strong className="text-emerald-700 dark:text-emerald-300">
                                            Ubicación detectada:
                                        </strong>{' '}
                                        {reverseInfo.display_name}
                                    </span>
                                    {onPickCoordinates && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                onPickCoordinates(
                                                    reverseInfo.latitude,
                                                    reverseInfo.longitude,
                                                    reverseInfo,
                                                )
                                            }
                                            className="shrink-0 font-medium text-primary hover:underline"
                                        >
                                            Reaplicar dirección
                                        </button>
                                    )}
                                </>
                            ) : (
                                <span>{reverseNotice}</span>
                            )}
                        </div>
                    )}
                </div>
            )}

            <div className="overflow-hidden rounded-lg border">
                <div
                    ref={containerRef}
                    className={`w-full ${heightClass} z-0 bg-muted/20`}
                />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                        <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-600" />
                        Sede Principal (P)
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <span className="inline-block h-2.5 w-2.5 rounded-full bg-blue-600" />
                        Sede / Sucursal (S)
                    </span>
                </div>
                {editable && (
                    <span>
                        Haz clic en el mapa o arrastra el pin para completar la
                        dirección automáticamente.
                    </span>
                )}
            </div>
        </div>
    );
}
