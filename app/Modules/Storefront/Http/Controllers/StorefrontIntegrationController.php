<?php

namespace App\Modules\Storefront\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Sales\Enums\SalesOrderStatus;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Storefront\Models\StorefrontApiKey;
use App\Modules\SunatBilling\Enums\ElectronicDocumentStatus;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class StorefrontIntegrationController extends Controller
{
    public function index(Request $request, Company $company): Response|JsonResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;
        $companyCurrency = CountryFiscalRegistry::currencyForCountry($effectiveCompany->country_code);

        $warehouses = Warehouse::where('is_active', true)
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get()
            ->map(fn (Warehouse $w): array => ['id' => $w->id, 'name' => $w->name, 'code' => $w->code]);

        $priceLists = PriceList::where('is_active', true)
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get()
            ->map(fn (PriceList $pl): array => ['id' => $pl->id, 'name' => $pl->name, 'currency_code' => $pl->currency_code]);

        $warehousesById = $warehouses->keyBy('id');
        $priceListsById = $priceLists->keyBy('id');

        $rawKeys = StorefrontApiKey::where('company_id', $effectiveCompany->id)
            ->orderByDesc('created_at')
            ->get();

        $keys = $rawKeys->map(function (StorefrontApiKey $k) use ($warehousesById, $priceListsById): array {
            $wh = $k->default_warehouse_id !== null ? $warehousesById->get($k->default_warehouse_id) : null;
            $pl = $k->default_price_list_id !== null ? $priceListsById->get($k->default_price_list_id) : null;

            return [
                'id' => $k->id,
                'name' => $k->name,
                'key_prefix' => $k->key_prefix,
                'default_warehouse_id' => $k->default_warehouse_id,
                'default_warehouse_name' => $wh ? "{$wh['name']} ({$wh['code']})" : null,
                'default_price_list_id' => $k->default_price_list_id,
                'default_price_list_name' => $pl ? "{$pl['name']} ({$pl['currency_code']})" : null,
                'is_active' => $k->is_active,
                'is_expired' => $k->isExpired(),
                'last_used_at' => $k->last_used_at?->toIso8601String(),
                'expires_at' => $k->expires_at?->toIso8601String(),
                'created_at' => $k->created_at?->toIso8601String(),
            ];
        });

        $onlineOrders = SalesOrder::with(['customer', 'warehouse', 'electronicDocuments'])
            ->where('source_channel', 'storefront_api')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get()
            ->map(function (SalesOrder $o): array {
                /** @var ElectronicDocument|null $activeDoc */
                $activeDoc = $o->electronicDocuments
                    ->whereNotIn('status', [ElectronicDocumentStatus::Rejected, ElectronicDocumentStatus::Voided])
                    ->sortByDesc('id')
                    ->first();

                return [
                    'id' => $o->id,
                    'order_number' => $o->order_number,
                    'external_reference' => $o->external_reference,
                    'customer_name' => $o->customer !== null ? $o->customer->name : 'Clientes Varios',
                    'warehouse_name' => $o->warehouse->name,
                    'currency_code' => $o->currency_code,
                    'total_amount' => (float) $o->total_amount,
                    'status' => $o->status->value,
                    'status_label' => $o->status->label(),
                    'electronic_document_number' => $activeDoc?->full_number,
                    'created_at' => $o->created_at?->toIso8601String(),
                ];
            });

        $monthStart = Carbon::now()->startOfMonth();
        $activeKeysCount = $rawKeys->filter(fn (StorefrontApiKey $k): bool => $k->is_active && ! $k->isExpired())->count();
        $onlineOrdersCount = SalesOrder::where('source_channel', 'storefront_api')->count();
        $onlineOrdersMonthTotal = (float) SalesOrder::where('source_channel', 'storefront_api')
            ->where('status', '!=', SalesOrderStatus::Cancelled->value)
            ->where('created_at', '>=', $monthStart)
            ->sum('total_amount');

        $props = [
            'company' => [
                'legal_name' => $effectiveCompany->legal_name,
                'trade_name' => $effectiveCompany->trade_name,
                'slug' => $effectiveCompany->slug,
                'currency' => $companyCurrency,
            ],
            'api_keys' => $keys,
            'online_orders' => $onlineOrders,
            'warehouses' => $warehouses,
            'price_lists' => $priceLists,
            'stats' => [
                'active_keys_count' => $activeKeysCount,
                'total_keys_count' => $rawKeys->count(),
                'online_orders_count' => $onlineOrdersCount,
                'online_orders_month_total' => $onlineOrdersMonthTotal,
            ],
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
            'default_warehouse_id' => [
                'nullable',
                'integer',
                Rule::exists(Warehouse::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'default_price_list_id' => [
                'nullable',
                'integer',
                Rule::exists(PriceList::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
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

    public function rotateKey(Request $request, Company $company, int|string $key): JsonResponse|RedirectResponse
    {
        /** @var StorefrontApiKey $record */
        $record = StorefrontApiKey::where('company_id', $company->id)->findOrFail((int) $key);

        $plainToken = 'rec_sf_'.Str::random(40);
        $prefix = substr($plainToken, 0, 14);

        $record->update([
            'key_prefix' => $prefix,
            'key_hash' => hash('sha256', $plainToken),
            'is_active' => true,
        ]);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Credencial API '{$record->name}' rotada exitosamente.",
                'api_key' => [
                    'id' => $record->id,
                    'name' => $record->name,
                    'key_prefix' => $record->key_prefix,
                ],
                'plain_token' => $plainToken,
            ]);
        }

        return back()
            ->with('success', "Token de '{$record->name}' rotado. Guarde la nueva clave ahora; la anterior quedó invalidada.")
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
