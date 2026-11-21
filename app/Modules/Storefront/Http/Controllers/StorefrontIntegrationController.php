<?php

namespace App\Modules\Storefront\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Companies\Models\Company;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Storefront\Models\StorefrontApiKey;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class StorefrontIntegrationController extends Controller
{
    public function index(Request $request, Company $company): Response|JsonResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;

        $keys = StorefrontApiKey::where('company_id', $effectiveCompany->id)
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (StorefrontApiKey $k) => [
                'id' => $k->id,
                'name' => $k->name,
                'key_prefix' => $k->key_prefix,
                'default_warehouse_id' => $k->default_warehouse_id,
                'default_price_list_id' => $k->default_price_list_id,
                'is_active' => $k->is_active,
                'last_used_at' => $k->last_used_at?->toIso8601String(),
                'expires_at' => $k->expires_at?->toIso8601String(),
                'created_at' => $k->created_at?->toIso8601String(),
            ]);

        $warehouses = Warehouse::where('is_active', true)
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get()
            ->map(fn (Warehouse $w) => ['id' => $w->id, 'name' => $w->name, 'code' => $w->code]);

        $priceLists = PriceList::where('is_active', true)
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get()
            ->map(fn (PriceList $pl) => ['id' => $pl->id, 'name' => $pl->name, 'currency_code' => $pl->currency_code]);

        $props = [
            'company' => [
                'legal_name' => $effectiveCompany->legal_name,
                'trade_name' => $effectiveCompany->trade_name,
                'slug' => $effectiveCompany->slug,
            ],
            'api_keys' => $keys,
            'warehouses' => $warehouses,
            'price_lists' => $priceLists,
            'api_base_url' => url('/api/v1/storefront'),
            'plain_token' => $request->session()->get('storefront_plain_token'),
            'is_read_only' => $context instanceof CompanyContext ? $context->isReadOnly : false,
        ];

        if ($request->wantsJson()) {
            return response()->json($props);
        }

        return Inertia::render('company/integrations/storefront', $props);
    }

    public function storeKey(Request $request, Company $company): JsonResponse|RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'default_warehouse_id' => ['nullable', 'integer'],
            'default_price_list_id' => ['nullable', 'integer'],
            'expires_at' => ['nullable', 'date', 'after:now'],
        ]);

        $plainToken = 'rec_sf_'.Str::random(40);
        $prefix = substr($plainToken, 0, 14);

        $key = StorefrontApiKey::create([
            'company_id' => $company->id,
            'name' => trim((string) $validated['name']),
            'key_prefix' => $prefix,
            'key_hash' => hash('sha256', $plainToken),
            'default_warehouse_id' => $validated['default_warehouse_id'] ?? null,
            'default_price_list_id' => $validated['default_price_list_id'] ?? null,
            'is_active' => true,
            'expires_at' => $validated['expires_at'] ?? null,
            'created_by' => $request->user()?->id,
        ]);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'api_key' => [
                    'id' => $key->id,
                    'name' => $key->name,
                    'key_prefix' => $key->key_prefix,
                ],
                'plain_token' => $plainToken,
            ], 201);
        }

        return back()
            ->with('success', "Credencial API '{$key->name}' generada. Guarde el token ahora; no volverá a mostrarse.")
            ->with('storefront_plain_token', $plainToken);
    }

    public function toggleKey(Request $request, Company $company, int|string $key): JsonResponse|RedirectResponse
    {
        /** @var StorefrontApiKey $record */
        $record = StorefrontApiKey::where('company_id', $company->id)->findOrFail((int) $key);
        $record->update(['is_active' => ! $record->is_active]);

        if ($request->wantsJson()) {
            return response()->json(['status' => 'ok', 'is_active' => $record->is_active]);
        }

        return back()->with('success', 'Estado de credencial API actualizado.');
    }

    public function destroyKey(Request $request, Company $company, int|string $key): JsonResponse|RedirectResponse
    {
        /** @var StorefrontApiKey $record */
        $record = StorefrontApiKey::where('company_id', $company->id)->findOrFail((int) $key);
        $record->delete();

        if ($request->wantsJson()) {
            return response()->json(['status' => 'ok']);
        }

        return back()->with('success', 'Credencial API revocada y eliminada.');
    }
}
