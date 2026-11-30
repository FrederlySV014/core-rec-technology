<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductImage;
use App\Modules\Catalog\Models\ProductPresentation;
use App\Modules\Catalog\Models\ProductPrice;
use App\Modules\Catalog\Models\UnitOfMeasure;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class ProductCatalogController extends Controller
{
    /**
     * Display the catalog dashboard with products, categories, units of measure and filters.
     */
    public function index(Request $request, Company $company): Response|JsonResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;

        $search = $request->string('search')->trim()->toString();
        $status = $request->string('status', 'all')->toString();
        $itemType = $request->string('item_type', 'all')->toString();
        $categoryId = $request->filled('category_id') ? (int) $request->input('category_id') : null;
        $brandId = $request->filled('brand_id') ? (int) $request->input('brand_id') : null;

        $productsQuery = Product::query()->with([
            'category',
            'brand',
            'unitOfMeasure',
            'prices.priceList',
            'images',
            'presentations.unitOfMeasure',
        ])->orderBy('name');

        if ($search !== '') {
            $productsQuery->search($search);
        }

        if ($status === 'active') {
            $productsQuery->where('is_active', true);
        } elseif ($status === 'inactive') {
            $productsQuery->where('is_active', false);
        }

        if (in_array($itemType, ['standard', 'service'], true)) {
            $productsQuery->where('item_type', $itemType);
        }

        if ($categoryId) {
            $productsQuery->where('category_id', $categoryId);
        }

        if ($brandId) {
            $productsQuery->where('brand_id', $brandId);
        }

        $productModels = $productsQuery->get();

        // Preload categories once to resolve full hierarchical paths in memory without N+1 queries
        $categoryModels = Category::with(['parent'])
            ->withCount(['products', 'children'])
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        $categoriesById = $categoryModels->keyBy('id');
        $resolveCategoryPath = static function (?int $targetCategoryId) use ($categoriesById): string {
            if ($targetCategoryId === null) {
                return '';
            }

            $parts = [];
            $visited = [];
            $cursorId = $targetCategoryId;

            while ($cursorId !== null && ! isset($visited[$cursorId])) {
                $visited[$cursorId] = true;
                /** @var Category|null $cat */
                $cat = $categoriesById->get($cursorId);
                if (! $cat) {
                    break;
                }
                array_unshift($parts, $cat->name);
                $cursorId = $cat->parent_id;
            }

            return implode(' > ', $parts);
        };

        $priceListModels = PriceList::withCount('prices')
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get();

        /** @var PriceList|null $defaultList */
        $defaultList = $priceListModels->firstWhere('is_default', true);
        $defaultListId = $defaultList?->id;

        $productIds = $productModels->pluck('id')->all();
        $stockTotals = $productIds !== []
            ? DB::connection('tenant')
                ->table('product_stocks')
                ->whereIn('product_id', $productIds)
                ->selectRaw('product_id, COALESCE(SUM(current_quantity), 0) as total_stock')
                ->groupBy('product_id')
                ->pluck('total_stock', 'product_id')
            : collect();

        $products = $productModels->map(function (Product $p) use ($defaultListId, $stockTotals, $resolveCategoryPath): array {
            /** @var ProductImage|null $primaryImage */
            $primaryImage = $p->images->firstWhere('is_primary', true) ?? $p->images->first();

            $candidatePrices = $defaultListId !== null
                ? $p->prices->where('price_list_id', $defaultListId)
                : $p->prices;

            /** @var ProductPrice|null $effectivePriceRow */
            $effectivePriceRow = $candidatePrices
                ->filter(fn (ProductPrice $pr): bool => (float) $pr->min_quantity <= 1.0)
                ->sortByDesc(fn (ProductPrice $pr): float => (float) $pr->min_quantity)
                ->first();

            $itemTypeEnum = $p->item_type;
            $taxEnum = $p->tax_classification;

            return [
                'id' => $p->id,
                'sku' => $p->sku,
                'name' => $p->name,
                'item_type' => $itemTypeEnum !== null ? $itemTypeEnum->value : 'standard',
                'tax_classification' => $taxEnum !== null ? $taxEnum->value : 'taxable_18',
                'price_includes_tax' => $p->price_includes_tax,
                'cost_price' => $p->cost_price !== null ? (float) $p->cost_price : null,
                'description' => $p->description,
                'attributes' => $p->attributes ?? [],
                'barcode' => $p->barcode,
                'category_id' => $p->category_id,
                'category' => $p->category ? [
                    'id' => $p->category->id,
                    'name' => $p->category->name,
                    'full_path' => $resolveCategoryPath($p->category->id),
                    'is_active' => $p->category->is_active,
                ] : null,
                'brand_id' => $p->brand_id,
                'brand' => $p->brand ? [
                    'id' => $p->brand->id,
                    'name' => $p->brand->name,
                    'slug' => $p->brand->slug,
                    'is_active' => $p->brand->is_active,
                ] : null,
                'unit_of_measure_id' => $p->unit_of_measure_id,
                'unit_of_measure' => [
                    'id' => $p->unitOfMeasure->id,
                    'code' => $p->unitOfMeasure->code,
                    'name' => $p->unitOfMeasure->name,
                    'allows_decimal' => $p->unitOfMeasure->allows_decimal,
                    'is_active' => $p->unitOfMeasure->is_active,
                ],
                'prices' => $p->prices->map(fn (ProductPrice $pr) => [
                    'id' => $pr->id,
                    'price_list_id' => $pr->price_list_id,
                    'min_quantity' => (float) $pr->min_quantity,
                    'unit_price' => (float) $pr->unit_price,
                    'price_list' => [
                        'id' => $pr->priceList->id,
                        'name' => $pr->priceList->name,
                        'code' => $pr->priceList->code,
                        'currency_code' => $pr->priceList->currency_code,
                    ],
                ]),
                'images' => $p->images->map(fn (ProductImage $img) => [
                    'id' => $img->id,
                    'file_path' => $img->file_path,
                    'file_name' => $img->file_name,
                    'file_size' => $img->file_size,
                    'mime_type' => $img->mime_type,
                    'is_primary' => $img->is_primary,
                    'sort_order' => $img->sort_order,
                    'alt_text' => $img->alt_text,
                    'url' => $img->url,
                ]),
                'primary_image_url' => $primaryImage?->url,
                'presentations' => $p->presentations->map(fn (ProductPresentation $pres) => [
                    'id' => $pres->id,
                    'name' => $pres->name,
                    'barcode' => $pres->barcode,
                    'conversion_factor' => (float) $pres->conversion_factor,
                    'unit_price' => $pres->unit_price !== null ? (float) $pres->unit_price : null,
                    'unit_of_measure_id' => $pres->unit_of_measure_id,
                    'unit_of_measure' => [
                        'id' => $pres->unitOfMeasure->id,
                        'code' => $pres->unitOfMeasure->code,
                        'name' => $pres->unitOfMeasure->name,
                    ],
                    'is_active' => $pres->is_active,
                ]),
                'default_price' => $effectivePriceRow !== null ? (float) $effectivePriceRow->unit_price : null,
                'total_stock' => (float) ($stockTotals[$p->id] ?? 0.0),
                'is_active' => $p->is_active,
                'created_at' => $p->created_at?->toIso8601String(),
                'updated_at' => $p->updated_at?->toIso8601String(),
            ];
        });

        $categories = $categoryModels->map(fn (Category $c) => [
            'id' => $c->id,
            'name' => $c->name,
            'description' => $c->description,
            'parent_id' => $c->parent_id,
            'parent' => $c->parent ? [
                'id' => $c->parent->id,
                'name' => $c->parent->name,
            ] : null,
            'full_path' => $resolveCategoryPath($c->id),
            'sort_order' => $c->sort_order,
            'is_active' => $c->is_active,
            'products_count' => $c->products_count,
            'children_count' => $c->children_count,
        ]);

        $brandModels = Brand::withCount('products')
            ->orderBy('name')
            ->get();

        $brands = $brandModels->map(fn (Brand $b) => [
            'id' => $b->id,
            'name' => $b->name,
            'slug' => $b->slug,
            'description' => $b->description,
            'website' => $b->website,
            'is_active' => $b->is_active,
            'products_count' => $b->products_count,
        ]);

        $unitModels = UnitOfMeasure::withCount('products')
            ->orderBy('code')
            ->get();

        $units = $unitModels->map(fn (UnitOfMeasure $u) => [
            'id' => $u->id,
            'code' => $u->code,
            'name' => $u->name,
            'allows_decimal' => $u->allows_decimal,
            'is_active' => $u->is_active,
            'products_count' => $u->products_count,
        ]);

        $priceLists = $priceListModels->map(fn (PriceList $pl) => [
            'id' => $pl->id,
            'name' => $pl->name,
            'code' => $pl->code,
            'currency_code' => $pl->currency_code,
            'description' => $pl->description,
            'is_default' => $pl->is_default,
            'is_active' => $pl->is_active,
            'prices_count' => $pl->prices_count,
        ]);

        $stats = [
            'total_products' => Product::count(),
            'active_products' => Product::where('is_active', true)->count(),
            'total_categories' => $categoryModels->count(),
            'active_categories' => $categoryModels->where('is_active', true)->count(),
            'total_brands' => $brandModels->count(),
            'active_brands' => $brandModels->where('is_active', true)->count(),
            'total_units' => $unitModels->count(),
            'active_units' => $unitModels->where('is_active', true)->count(),
            'total_price_lists' => $priceListModels->count(),
            'active_price_lists' => $priceListModels->where('is_active', true)->count(),
        ];

        $canManageUnits = $context instanceof CompanyContext && $context->hasPermission('inventory.units.manage');
        $canManagePrices = $context instanceof CompanyContext && $context->hasPermission('inventory.prices.manage');

        $responseData = [
            'company' => [
                'legal_name' => $effectiveCompany->legal_name,
                'trade_name' => $effectiveCompany->trade_name,
                'slug' => $effectiveCompany->slug,
                'currency' => CountryFiscalRegistry::currencyForCountry($effectiveCompany->country_code),
            ],
            'products' => $products,
            'categories' => $categories,
            'brands' => $brands,
            'price_lists' => $priceLists,
            'units' => $units,
            'stats' => $stats,
            'filters' => [
                'search' => $search,
                'status' => $status,
                'item_type' => $itemType,
                'category_id' => $categoryId,
                'brand_id' => $brandId,
            ],
            'can' => [
                'manage_products' => $context instanceof CompanyContext && $context->hasPermission('inventory.products.manage'),
                'manage_categories' => $context instanceof CompanyContext && $context->hasPermission('inventory.categories.manage'),
                'manage_brands' => $context instanceof CompanyContext && $context->hasPermission('inventory.brands.manage'),
                'manage_prices' => $canManagePrices,
                'manage_units' => $canManageUnits,
                'bootstrap_defaults' => $canManageUnits || $canManagePrices,
            ],
            'is_read_only' => $context instanceof CompanyContext && $context->isReadOnly,
        ];

        if ($request->wantsJson()) {
            return response()->json($responseData);
        }

        return Inertia::render('company/catalog/index', $responseData);
    }

    /**
     * Idempotently bootstrap standard units of measure and a default price list for newly provisioned companies.
     */
    public function bootstrapDefaults(Request $request, Company $company): JsonResponse|RedirectResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;

        $canManageUnits = $context instanceof CompanyContext && $context->hasPermission('inventory.units.manage');
        $canManagePrices = $context instanceof CompanyContext && $context->hasPermission('inventory.prices.manage');

        $createdUnits = 0;
        $createdPriceLists = 0;

        DB::connection('tenant')->transaction(function () use (
            $effectiveCompany,
            $canManageUnits,
            $canManagePrices,
            &$createdUnits,
            &$createdPriceLists
        ): void {
            if ($canManageUnits) {
                $standardUnits = [
                    ['code' => 'NIU', 'name' => 'Unidad (Bienes)', 'allows_decimal' => false],
                    ['code' => 'KGM', 'name' => 'Kilogramo', 'allows_decimal' => true],
                    ['code' => 'LTR', 'name' => 'Litro', 'allows_decimal' => true],
                    ['code' => 'MTR', 'name' => 'Metro', 'allows_decimal' => true],
                    ['code' => 'BX', 'name' => 'Caja', 'allows_decimal' => false],
                    ['code' => 'ZZ', 'name' => 'Servicio', 'allows_decimal' => false],
                ];

                foreach ($standardUnits as $unitDef) {
                    $unit = UnitOfMeasure::firstOrCreate(
                        ['code' => $unitDef['code']],
                        [
                            'name' => $unitDef['name'],
                            'allows_decimal' => $unitDef['allows_decimal'],
                            'is_active' => true,
                        ]
                    );

                    if ($unit->wasRecentlyCreated) {
                        $createdUnits++;
                    }
                }
            }

            if ($canManagePrices && ! PriceList::exists()) {
                $currency = CountryFiscalRegistry::currencyForCountry($effectiveCompany->country_code);

                PriceList::create([
                    'name' => 'Precio Público General',
                    'code' => 'PUBLICO',
                    'currency_code' => $currency['code'],
                    'description' => 'Lista de precios predeterminada del catálogo comercial.',
                    'is_default' => true,
                    'is_active' => true,
                ]);

                $createdPriceLists++;
            }
        });

        $message = ($createdUnits > 0 || $createdPriceLists > 0)
            ? "Catálogo base inicializado: {$createdUnits} unidad(es) y {$createdPriceLists} lista(s) de precios agregada(s)."
            : 'El catálogo base ya contaba con unidades de medida y lista de precios configuradas.';

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => $message,
                'created_units' => $createdUnits,
                'created_price_lists' => $createdPriceLists,
            ]);
        }

        return back()->with('success', $message);
    }
}
