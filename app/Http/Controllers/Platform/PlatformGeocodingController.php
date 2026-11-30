<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\Rule;
use Throwable;

class PlatformGeocodingController extends Controller
{
    /**
     * Search real-world street addresses via OpenStreetMap Nominatim (no API key required).
     */
    public function search(Request $request): JsonResponse
    {
        /** @var array{q: string, country_code?: string|null} $validated */
        $validated = $request->validate([
            'q' => ['required', 'string', 'min:2', 'max:200'],
            'country_code' => ['nullable', 'string', 'size:2', Rule::in(CountryFiscalRegistry::countryCodes())],
        ]);

        $query = trim($validated['q']);
        $countryCode = isset($validated['country_code']) && $validated['country_code'] !== ''
            ? strtolower($validated['country_code'])
            : null;

        $cacheKey = 'platform:geocoding:search:'.sha1($query.'|'.($countryCode ?? 'all'));

        try {
            /** @var list<array<string, mixed>> $results */
            $results = Cache::remember($cacheKey, now()->addMinutes(15), function () use ($query, $countryCode): array {
                $params = [
                    'q' => $query,
                    'format' => 'jsonv2',
                    'addressdetails' => 1,
                    'limit' => 5,
                ];

                if ($countryCode !== null) {
                    $params['countrycodes'] = $countryCode;
                }

                $response = Http::withHeaders([
                    'User-Agent' => $this->userAgent(),
                    'Accept-Language' => 'es',
                ])->timeout(6)->get('https://nominatim.openstreetmap.org/search', $params);

                if (! $response->successful()) {
                    return [];
                }

                /** @var mixed $payload */
                $payload = $response->json();
                if (! is_array($payload)) {
                    return [];
                }

                $mapped = [];
                foreach ($payload as $item) {
                    if (! is_array($item)) {
                        continue;
                    }

                    $normalized = $this->normalizeNominatimItem($item);
                    if ($normalized !== null) {
                        $mapped[] = $normalized;
                    }
                }

                return $mapped;
            });

            return response()->json([
                'status' => 'ok',
                'results' => $results,
            ]);
        } catch (Throwable) {
            return response()->json([
                'status' => 'unavailable',
                'message' => 'No se pudo consultar el servicio de mapas en este momento. Puede fijar el pin manualmente en el mapa.',
                'results' => [],
            ], 503);
        }
    }

    /**
     * Reverse-geocode coordinates into structured address metadata via OpenStreetMap Nominatim.
     */
    public function reverse(Request $request): JsonResponse
    {
        /** @var array{lat: float|int|string, lng: float|int|string} $validated */
        $validated = $request->validate([
            'lat' => ['required', 'numeric', 'between:-90,90'],
            'lng' => ['required', 'numeric', 'between:-180,180'],
        ]);

        $lat = round((float) $validated['lat'], 6);
        $lng = round((float) $validated['lng'], 6);
        $cacheKey = 'platform:geocoding:reverse:'.sha1("{$lat},{$lng}");

        try {
            /** @var array<string, mixed>|null $result */
            $result = Cache::remember($cacheKey, now()->addMinutes(15), function () use ($lat, $lng): ?array {
                $response = Http::withHeaders([
                    'User-Agent' => $this->userAgent(),
                    'Accept-Language' => 'es',
                ])->timeout(6)->get('https://nominatim.openstreetmap.org/reverse', [
                    'lat' => $lat,
                    'lon' => $lng,
                    'format' => 'jsonv2',
                    'addressdetails' => 1,
                ]);

                if (! $response->successful()) {
                    return null;
                }

                /** @var mixed $payload */
                $payload = $response->json();
                if (! is_array($payload) || isset($payload['error'])) {
                    return null;
                }

                return $this->normalizeNominatimItem($payload);
            });

            return response()->json([
                'status' => 'ok',
                'result' => $result,
            ]);
        } catch (Throwable) {
            return response()->json([
                'status' => 'unavailable',
                'message' => 'No se pudo obtener la dirección para esas coordenadas.',
                'result' => null,
            ], 503);
        }
    }

    /**
     * @param  array<string, mixed>  $item
     * @return array{
     *     display_name: string,
     *     latitude: float,
     *     longitude: float,
     *     address: string,
     *     state_region: string|null,
     *     city_province: string|null,
     *     district: string|null,
     *     postal_code: string|null,
     *     country_code: string|null
     * }|null
     */
    protected function normalizeNominatimItem(array $item): ?array
    {
        if (! isset($item['lat'], $item['lon'])) {
            return null;
        }

        $addr = is_array($item['address'] ?? null) ? $item['address'] : [];
        $road = trim((string) ($addr['road'] ?? $addr['pedestrian'] ?? $addr['avenue'] ?? ''));
        $houseNumber = trim((string) ($addr['house_number'] ?? ''));
        $streetAddress = trim($road.' '.$houseNumber);
        $displayName = (string) ($item['display_name'] ?? '');

        if ($streetAddress === '' && $displayName !== '') {
            $streetAddress = trim(explode(',', $displayName)[0]);
        }

        $stateRegion = $this->firstNonEmpty($addr, ['state', 'region']);
        $cityProvince = $this->firstNonEmpty($addr, ['province', 'city', 'county', 'state_district']);
        $district = $this->firstNonEmpty($addr, ['suburb', 'city_district', 'town', 'village', 'neighbourhood', 'municipality']);
        $postalCode = $this->firstNonEmpty($addr, ['postcode']);
        $countryCode = $this->firstNonEmpty($addr, ['country_code']);

        return [
            'display_name' => $displayName,
            'latitude' => round((float) $item['lat'], 7),
            'longitude' => round((float) $item['lon'], 7),
            'address' => $streetAddress,
            'state_region' => $stateRegion,
            'city_province' => $cityProvince,
            'district' => $district,
            'postal_code' => $postalCode,
            'country_code' => $countryCode !== null ? strtoupper($countryCode) : null,
        ];
    }

    /**
     * @param  array<string, mixed>  $source
     * @param  list<string>  $keys
     */
    protected function firstNonEmpty(array $source, array $keys): ?string
    {
        foreach ($keys as $key) {
            $value = $source[$key] ?? null;
            if (is_string($value) && trim($value) !== '') {
                return trim($value);
            }
        }

        return null;
    }

    protected function userAgent(): string
    {
        $appName = preg_replace('/[^A-Za-z0-9._-]/', '', (string) config('app.name', 'CoreRecTechnology')) ?: 'CoreRecTechnology';

        return "{$appName}/1.0 (platform-company-geocoding)";
    }
}
