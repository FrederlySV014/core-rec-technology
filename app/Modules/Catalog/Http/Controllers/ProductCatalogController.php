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
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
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
        $categoryId = $request->filled('category_id') ? (int) $request->input('category_id') : null;
        $brandId = $request->filled('brand_id') ? (int) $request->input('brand_id') : null;

        $productsQuery = Product::query()->with([
            'category.parent',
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

        if ($categoryId) {
            $productsQuery->where('category_id', $categoryId);
        }

        if ($brandId) {
            $productsQuery->where('brand_id', $brandId);
        }

        $products = $productsQuery->get()->map(fn (Product $p) => [
            'id' => $p->id,
            'sku' => $p->sku,
            'name' => $p->name,
            'item_type' => $p->item_type->value,
            'tax_classification' => $p->tax_classification->value,
            'price_includes_tax' => $p->price_includes_tax,
            'cost_price' => $p->cost_price !== null ? (float) $p->cost_price : null,
            'description' => $p->description,
            'attributes' => $p->attributes ?? [],
            'barcode' => $p->barcode,
            'category_id' => $p->category_id,
            'category' => $p->category ? [
                'id' => $p->category->id,
                'name' => $p->category->name,
                'full_path' => $p->category->full_path,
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
            'primary_image_url' => $p->primary_image_url,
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
            'default_price' => $p->getEffectivePrice(),
            'is_active' => $p->is_active,
            'created_at' => $p->created_at?->toIso8601String(),
            'updated_at' => $p->updated_at?->toIso8601String(),
        ]);

        $categories = Category::with(['parent'])
            ->withCount(['products', 'children'])
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get()
            ->map(fn (Category $c) => [
                'id' => $c->id,
                'name' => $c->name,
                'description' => $c->description,
                'parent_id' => $c->parent_id,
                'parent' => $c->parent ? [
                    'id' => $c->parent->id,
                    'name' => $c->parent->name,
                ] : null,
                'full_path' => $c->full_path,
                'sort_order' => $c->sort_order,
                'is_active' => $c->is_active,
                'products_count' => $c->products_count,
                'children_count' => $c->children_count,
            ]);

        $brands = Brand::withCount('products')
            ->orderBy('name')
            ->get()
            ->map(fn (Brand $b) => [
                'id' => $b->id,
                'name' => $b->name,
                'slug' => $b->slug,
                'description' => $b->description,
                'website' => $b->website,
                'is_active' => $b->is_active,
                'products_count' => $b->products_count,
            ]);

        $units = UnitOfMeasure::withCount('products')
            ->orderBy('code')
            ->get()
            ->map(fn (UnitOfMeasure $u) => [
                'id' => $u->id,
                'code' => $u->code,
                'name' => $u->name,
                'allows_decimal' => $u->allows_decimal,
                'is_active' => $u->is_active,
                'products_count' => $u->products_count,
            ]);

        $priceLists = PriceList::withCount('prices')
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get()
            ->map(fn (PriceList $pl) => [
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
            'total_categories' => Category::count(),
            'active_categories' => Category::where('is_active', true)->count(),
            'total_brands' => Brand::count(),
            'active_brands' => Brand::where('is_active', true)->count(),
            'total_units' => UnitOfMeasure::count(),
            'active_units' => UnitOfMeasure::where('is_active', true)->count(),
            'total_price_lists' => PriceList::count(),
            'active_price_lists' => PriceList::where('is_active', true)->count(),
        ];

        $responseData = [
            'company' => [
                'legal_name' => $effectiveCompany->legal_name,
                'trade_name' => $effectiveCompany->trade_name,
                'slug' => $effectiveCompany->slug,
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
                'category_id' => $categoryId,
                'brand_id' => $brandId,
            ],
            'can' => [
                'manage_products' => $context instanceof CompanyContext && $context->hasPermission('inventory.products.manage'),
                'manage_categories' => $context instanceof CompanyContext && $context->hasPermission('inventory.categories.manage'),
                'manage_brands' => $context instanceof CompanyContext && $context->hasPermission('inventory.brands.manage'),
                'manage_prices' => $context instanceof CompanyContext && $context->hasPermission('inventory.prices.manage'),
                'manage_units' => $context instanceof CompanyContext && $context->hasPermission('inventory.units.manage'),
            ],
            'is_read_only' => $context instanceof CompanyContext && $context->isReadOnly,
        ];

        if ($request->wantsJson()) {
            return response()->json($responseData);
        }

        return Inertia::render('company/catalog/index', $responseData);
    }
}
