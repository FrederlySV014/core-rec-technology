<?php

namespace App\Modules\Inventory\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Catalog\Enums\ItemType;
use App\Modules\Catalog\Models\Product;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Models\CompanyLocation;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Inventory\Enums\InventoryCountStatus;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Http\Requests\AdjustStockRequest;
use App\Modules\Inventory\Http\Requests\TransferStockRequest;
use App\Modules\Inventory\Http\Requests\UpdateStockThresholdsRequest;
use App\Modules\Inventory\Models\InventoryCount;
use App\Modules\Inventory\Models\ProductStock;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\InventoryStockService;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Inertia\Response;

class InventoryStockController extends Controller
{
    public function __construct(
        protected InventoryStockService $stockService
    ) {}

    /**
     * Display the inventory stock dashboard, alerts, physical counts, warehouse status, and Kardex view.
     */
    public function index(Request $request, Company $company): Response|JsonResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;

        $search = $request->string('search')->trim()->toString();
        $warehouseFilter = $request->input('warehouse_id');
        $statusFilter = $request->string('status', 'all')->toString(); // all, low_stock, out_of_stock, over_stock, in_stock

        /** @var EloquentCollection<int, Warehouse> $warehouses */
        $warehouses = Warehouse::query()
            ->withCount(['stocks', 'movements'])
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get();

        $warehousesWithNonZeroStock = ProductStock::query()
            ->where('current_quantity', '!=', 0)
            ->distinct()
            ->pluck('warehouse_id')
            ->map(fn ($id): int => (int) $id)
            ->all();

        $referencedWarehouseIds = $this->collectReferencedWarehouseIds();

        /** @var EloquentCollection<int, Product> $allPhysicalProducts */
        $allPhysicalProducts = Product::query()
            ->where('item_type', ItemType::Standard->value)
            ->with(['unitOfMeasure', 'category', 'stocks.warehouse'])
            ->orderBy('name')
            ->get();

        // Global summary metrics & Stock Alerts calculated over ALL physical products (unaffected by search filter)
        $allStocks = $allPhysicalProducts->flatMap(fn (Product $p) => $p->stocks);
        $totalQuantity = (float) $allStocks->sum(fn (ProductStock $s): float => (float) $s->current_quantity);
        $lowStockCount = $allStocks->filter(fn (ProductStock $s): bool => $s->isLowStock())->count();
        $overStockCount = $allStocks->filter(fn (ProductStock $s): bool => $s->isOverStock())->count();
        $outOfStockCount = $allPhysicalProducts
            ->filter(fn (Product $p): bool => (float) $p->stocks->sum(fn (ProductStock $s): float => (float) $s->current_quantity) <= 0)
            ->count();
        $inventoryValuation = (float) $allStocks->sum(function (ProductStock $s): float {
            $cost = $s->product->cost_price !== null ? (float) $s->product->cost_price : 0.0;

            return (float) $s->current_quantity * $cost;
        });

        $alerts = $allStocks
            ->filter(fn (ProductStock $s): bool => $s->alertLevel() !== null)
            ->map(fn (ProductStock $s): array => [
                'id' => $s->id,
                'alert_level' => $s->alertLevel(),
                'product_id' => $s->product_id,
                'product_sku' => $s->product->sku,
                'product_name' => $s->product->name,
                'unit_code' => $s->product->unitOfMeasure->code,
                'warehouse_id' => $s->warehouse_id,
                'warehouse_name' => $s->warehouse->name,
                'warehouse_code' => $s->warehouse->code,
                'current_quantity' => (float) $s->current_quantity,
                'min_quantity' => (float) $s->min_quantity,
                'max_quantity' => $s->max_quantity !== null ? (float) $s->max_quantity : null,
            ])
            ->values();

        $matchingProductIds = null;
        if ($search !== '') {
            $matchingProductIds = Product::query()
                ->where('item_type', ItemType::Standard->value)
                ->search($search)
                ->pluck('id')
                ->map(fn ($id): int => (int) $id)
                ->all();
        }

        $filteredProducts = $matchingProductIds !== null
            ? $allPhysicalProducts->filter(fn (Product $p): bool => in_array($p->id, $matchingProductIds, true))
            : $allPhysicalProducts;

        $stockItems = $filteredProducts->map(function (Product $p): array {
            $totalQty = (float) $p->stocks->sum(fn (ProductStock $s): float => (float) $s->current_quantity);
            $hasLowStock = $p->stocks->contains(fn (ProductStock $s): bool => $s->isLowStock());
            $hasOverStock = $p->stocks->contains(fn (ProductStock $s): bool => $s->isOverStock());
            $isOutOfStock = $totalQty <= 0;

            return [
                'id' => $p->id,
                'sku' => $p->sku,
                'name' => $p->name,
                'item_type' => $p->item_type->value,
                'cost_price' => $p->cost_price !== null ? (float) $p->cost_price : null,
                'category' => $p->category ? ['id' => $p->category->id, 'name' => $p->category->name] : null,
                'unit_of_measure' => [
                    'id' => $p->unitOfMeasure->id,
                    'code' => $p->unitOfMeasure->code,
                    'name' => $p->unitOfMeasure->name,
                ],
                'total_stock' => $totalQty,
                'has_low_stock' => $hasLowStock,
                'has_over_stock' => $hasOverStock,
                'is_out_of_stock' => $isOutOfStock,
                'stocks' => $p->stocks->map(fn (ProductStock $s): array => [
                    'id' => $s->id,
                    'warehouse_id' => $s->warehouse_id,
                    'warehouse_name' => $s->warehouse->name,
                    'warehouse_code' => $s->warehouse->code,
                    'current_quantity' => (float) $s->current_quantity,
                    'min_quantity' => (float) $s->min_quantity,
                    'max_quantity' => $s->max_quantity !== null ? (float) $s->max_quantity : null,
                    'is_low_stock' => $s->isLowStock(),
                    'is_out_of_stock' => $s->isOutOfStock(),
                    'is_over_stock' => $s->isOverStock(),
                    'alert_level' => $s->alertLevel(),
                ])->values()->all(),
                'is_active' => $p->is_active,
            ];
        });

        // Filter stock items by warehouse or status if requested
        if ($warehouseFilter && is_numeric($warehouseFilter)) {
            $wId = (int) $warehouseFilter;
            $stockItems = $stockItems->filter(fn (array $item): bool => collect($item['stocks'])->contains('warehouse_id', $wId));
        }

        if ($statusFilter === 'low_stock') {
            $stockItems = $stockItems->filter(fn (array $item): bool => $item['has_low_stock']);
        } elseif ($statusFilter === 'out_of_stock') {
            $stockItems = $stockItems->filter(fn (array $item): bool => $item['is_out_of_stock']);
        } elseif ($statusFilter === 'over_stock') {
            $stockItems = $stockItems->filter(fn (array $item): bool => $item['has_over_stock']);
        } elseif ($statusFilter === 'in_stock') {
            $stockItems = $stockItems->filter(fn (array $item): bool => ! $item['is_out_of_stock']);
        }

        $counts = InventoryCount::query()
            ->with(['warehouse', 'creator', 'completer'])
            ->withCount('items')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(25)
            ->get()
            ->map(fn (InventoryCount $c): array => [
                'id' => $c->id,
                'count_number' => $c->count_number,
                'warehouse' => [
                    'id' => $c->warehouse->id,
                    'name' => $c->warehouse->name,
                    'code' => $c->warehouse->code,
                ],
                'status' => $c->status->value,
                'status_label' => $c->status->label(),
                'items_count' => (int) ($c->getAttribute('items_count') ?? 0),
                'notes' => $c->notes,
                'creator' => $c->creator ? [
                    'id' => $c->creator->id,
                    'name' => $c->creator->name,
                ] : null,
                'completer' => $c->completer ? [
                    'id' => $c->completer->id,
                    'name' => $c->completer->name,
                ] : null,
                'completed_at' => $c->completed_at?->toIso8601String(),
                'created_at' => $c->created_at?->toIso8601String(),
            ]);

        $activeCountsCount = InventoryCount::where('status', InventoryCountStatus::InProgress->value)->count();

        $canAdjustStock = $context instanceof CompanyContext
            ? $context->hasPermission('inventory.stock.adjust')
            : false;
        $canManageWarehouses = $context instanceof CompanyContext
            ? $context->hasPermission('inventory.warehouses.manage')
            : false;

        $props = [
            'company' => [
                'legal_name' => $effectiveCompany->legal_name,
                'trade_name' => $effectiveCompany->trade_name,
                'slug' => $effectiveCompany->slug,
                'currency' => CountryFiscalRegistry::currencyForCountry($effectiveCompany->country_code),
            ],
            'warehouses' => $warehouses->map(function (Warehouse $w) use ($warehousesWithNonZeroStock, $referencedWarehouseIds): array {
                $stocksCount = (int) ($w->getAttribute('stocks_count') ?? 0);
                $movementsCount = (int) ($w->getAttribute('movements_count') ?? 0);

                return [
                    'id' => $w->id,
                    'name' => $w->name,
                    'code' => $w->code,
                    'address' => $w->address,
                    'is_default' => $w->is_default,
                    'is_active' => $w->is_active,
                    'stocks_count' => $stocksCount,
                    'movements_count' => $movementsCount,
                    'can_delete' => ! $w->is_default
                        && ! in_array($w->id, $warehousesWithNonZeroStock, true)
                        && $movementsCount === 0
                        && ! in_array($w->id, $referencedWarehouseIds, true),
                ];
            })->values()->all(),
            'stock_items' => $stockItems->values()->all(),
            'alerts' => $alerts->all(),
            'counts' => $counts->values()->all(),
            'filters' => [
                'search' => $search,
                'warehouse_id' => $warehouseFilter,
                'status' => $statusFilter,
            ],
            'stats' => [
                'total_quantity' => $totalQuantity,
                'total_warehouses' => $warehouses->where('is_active', true)->count(),
                'low_stock_count' => $lowStockCount,
                'over_stock_count' => $overStockCount,
                'out_of_stock_count' => $outOfStockCount,
                'active_counts_count' => $activeCountsCount,
                'inventory_valuation' => $inventoryValuation,
            ],
            'permissions' => [
                'can_adjust_stock' => $canAdjustStock,
                'can_manage_warehouses' => $canManageWarehouses,
            ],
        ];

        if ($request->wantsJson()) {
            return response()->json($props);
        }

        return Inertia::render('company/inventory/index', $props);
    }

    /**
     * Create the default main warehouse idempotently if the company has no warehouses yet.
     */
    public function bootstrapDefaultWarehouse(Request $request, Company $company): JsonResponse|RedirectResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;

        /** @var array{created: bool, warehouse: Warehouse} $result */
        $result = DB::connection('tenant')->transaction(function () use ($effectiveCompany): array {
            $existing = Warehouse::query()
                ->orderByDesc('is_default')
                ->orderBy('id')
                ->first();

            if ($existing !== null) {
                return [
                    'created' => false,
                    'warehouse' => $existing,
                ];
            }

            /** @var CompanyLocation|null $primaryLocation */
            $primaryLocation = CompanyLocation::query()
                ->where('company_id', $effectiveCompany->id)
                ->where('is_active', true)
                ->orderByDesc('is_primary')
                ->orderBy('id')
                ->first();

            $name = $primaryLocation !== null
                ? mb_substr("Almacén {$primaryLocation->name}", 0, 255)
                : 'Almacén Principal';

            $code = 'ALM-01';
            if ($primaryLocation !== null && is_string($primaryLocation->code) && trim($primaryLocation->code) !== '') {
                $sanitized = trim((string) preg_replace('/[^A-Z0-9-]+/', '-', strtoupper(trim($primaryLocation->code))), '-');
                if ($sanitized !== '') {
                    $prefixed = str_starts_with($sanitized, 'ALM') ? $sanitized : "ALM-{$sanitized}";
                    $code = mb_substr($prefixed, 0, 100);
                }
            }

            $warehouse = Warehouse::create([
                'name' => $name,
                'code' => $code,
                'address' => $primaryLocation?->address,
                'is_default' => true,
                'is_active' => true,
            ]);

            return [
                'created' => true,
                'warehouse' => $warehouse,
            ];
        });

        $message = $result['created']
            ? 'Almacén principal inicializado exitosamente.'
            : 'La empresa ya cuenta con un almacén configurado.';

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'created' => $result['created'],
                'message' => $message,
                'warehouse' => $result['warehouse'],
            ], $result['created'] ? 201 : 200);
        }

        return back()->with('success', $message);
    }

    /**
     * Perform an authorized manual inventory adjustment or return movement.
     */
    public function adjust(AdjustStockRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $validated = $request->validated();

        /** @var Product $product */
        $product = Product::findOrFail((int) $validated['product_id']);

        /** @var Warehouse $warehouse */
        $warehouse = Warehouse::findOrFail((int) $validated['warehouse_id']);

        $type = StockMovementType::from($validated['type']);
        $quantity = (float) $validated['quantity'];
        $unitCost = isset($validated['unit_cost']) && $validated['unit_cost'] !== '' ? (float) $validated['unit_cost'] : null;
        $notes = $validated['notes'] ?? null;

        if (in_array($type, [StockMovementType::ReturnIn, StockMovementType::ReturnOut], true)) {
            $movement = $this->stockService->recordReturn(
                product: $product,
                warehouse: $warehouse,
                type: $type,
                quantity: $quantity,
                actor: $request->user(),
                unitCost: $unitCost,
                notes: $notes
            );
            $message = 'Devolución de inventario registrada exitosamente.';
        } else {
            $movement = $this->stockService->recordMovement(
                product: $product,
                warehouse: $warehouse,
                type: $type,
                quantity: $quantity,
                actor: $request->user(),
                unitCost: $unitCost,
                notes: $notes,
                referenceType: 'manual_adjustment'
            );
            $message = 'Ajuste de inventario registrado exitosamente.';
        }

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => $message,
                'movement' => $movement->load(['product', 'warehouse']),
            ], 201);
        }

        return back()->with('success', $message);
    }

    /**
     * Transfer stock atomically between two warehouses.
     */
    public function transfer(TransferStockRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $validated = $request->validated();

        /** @var Product $product */
        $product = Product::findOrFail((int) $validated['product_id']);

        /** @var Warehouse $sourceWarehouse */
        $sourceWarehouse = Warehouse::findOrFail((int) $validated['source_warehouse_id']);

        /** @var Warehouse $destinationWarehouse */
        $destinationWarehouse = Warehouse::findOrFail((int) $validated['destination_warehouse_id']);

        $result = $this->stockService->transfer(
            product: $product,
            sourceWarehouse: $sourceWarehouse,
            destinationWarehouse: $destinationWarehouse,
            quantity: (float) $validated['quantity'],
            actor: $request->user(),
            notes: $validated['notes'] ?? null
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Transferencia entre almacenes completada exitosamente.',
                'movements' => [
                    'out' => $result['out']->load(['product', 'warehouse']),
                    'in' => $result['in']->load(['product', 'warehouse']),
                ],
            ], 201);
        }

        return back()->with('success', 'Transferencia entre almacenes completada exitosamente.');
    }

    /**
     * Configure minimum and maximum stock alert thresholds for a product in a warehouse.
     */
    public function updateThresholds(UpdateStockThresholdsRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $validated = $request->validated();

        /** @var Product $product */
        $product = Product::findOrFail((int) $validated['product_id']);

        /** @var Warehouse $warehouse */
        $warehouse = Warehouse::findOrFail((int) $validated['warehouse_id']);

        $minQty = (float) $validated['min_quantity'];
        $maxQty = isset($validated['max_quantity']) && $validated['max_quantity'] !== ''
            ? (float) $validated['max_quantity']
            : null;

        $stock = $this->stockService->setThresholds($product, $warehouse, $minQty, $maxQty);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Umbrales de alerta actualizados exitosamente.',
                'stock' => [
                    'id' => $stock->id,
                    'product_id' => $stock->product_id,
                    'warehouse_id' => $stock->warehouse_id,
                    'current_quantity' => (float) $stock->current_quantity,
                    'min_quantity' => (float) $stock->min_quantity,
                    'max_quantity' => $stock->max_quantity !== null ? (float) $stock->max_quantity : null,
                    'alert_level' => $stock->alertLevel(),
                ],
            ]);
        }

        return back()->with('success', 'Umbrales de alerta actualizados exitosamente.');
    }

    /**
     * Get the Kardex movements of a specific product with optional filters and consistency report.
     */
    public function kardex(Request $request, Company $company, int|string $product): JsonResponse
    {
        /** @var Product $prod */
        $prod = Product::with('unitOfMeasure')->findOrFail((int) $product);

        $query = StockMovement::where('product_id', $prod->id)
            ->with(['warehouse', 'user']);

        $warehouseId = $request->input('warehouse_id');
        if ($warehouseId && is_numeric($warehouseId)) {
            $query->where('warehouse_id', (int) $warehouseId);
        }

        $typeFilter = $request->string('type')->trim()->toString();
        if ($typeFilter !== '' && $typeFilter !== 'all') {
            $query->where('type', $typeFilter);
        }

        $dateFrom = $request->string('date_from')->trim()->toString();
        if ($dateFrom !== '') {
            $query->whereDate('created_at', '>=', $dateFrom);
        }

        $dateTo = $request->string('date_to')->trim()->toString();
        if ($dateTo !== '') {
            $query->whereDate('created_at', '<=', $dateTo);
        }

        $movements = $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get()
            ->map(fn (StockMovement $m) => [
                'id' => $m->id,
                'type' => $m->type->value,
                'type_label' => $m->type->label(),
                'is_addition' => $m->type->isAddition(),
                'warehouse' => [
                    'id' => $m->warehouse->id,
                    'name' => $m->warehouse->name,
                    'code' => $m->warehouse->code,
                ],
                'quantity' => (float) $m->quantity,
                'previous_quantity' => (float) $m->previous_quantity,
                'new_quantity' => (float) $m->new_quantity,
                'unit_cost' => $m->unit_cost !== null ? (float) $m->unit_cost : null,
                'reference_type' => $m->reference_type,
                'reference_id' => $m->reference_id,
                'notes' => $m->notes,
                'user' => $m->user ? [
                    'id' => $m->user->id,
                    'name' => $m->user->name,
                    'email' => $m->user->email,
                ] : null,
                'created_at' => $m->created_at?->toIso8601String(),
            ]);

        $consistency = $this->stockService->verifyConsistency($prod);

        return response()->json([
            'status' => 'ok',
            'product' => [
                'id' => $prod->id,
                'sku' => $prod->sku,
                'name' => $prod->name,
                'unit_of_measure' => [
                    'code' => $prod->unitOfMeasure->code,
                    'name' => $prod->unitOfMeasure->name,
                ],
                'total_stock' => $prod->total_stock,
            ],
            'consistency' => $consistency,
            'movements' => $movements,
        ]);
    }

    /**
     * Verify mathematical consistency of all inventory movements against stock balances.
     */
    public function consistency(Request $request, Company $company): JsonResponse
    {
        $productId = $request->input('product_id');
        $warehouseId = $request->input('warehouse_id');

        $product = $productId && is_numeric($productId) ? Product::findOrFail((int) $productId) : null;
        $warehouse = $warehouseId && is_numeric($warehouseId) ? Warehouse::findOrFail((int) $warehouseId) : null;

        $report = $this->stockService->verifyConsistency($product, $warehouse);

        return response()->json([
            'status' => 'ok',
            'consistency' => $report,
        ]);
    }

    /**
     * Collect warehouse IDs referenced across operational tenant tables.
     *
     * @return list<int>
     */
    protected function collectReferencedWarehouseIds(): array
    {
        $tables = [
            'inventory_counts',
            'purchase_quotes',
            'purchase_orders',
            'purchase_receipts',
            'sales_orders',
            'sales_quotes',
            'sales_notes',
        ];

        $schema = Schema::connection('tenant');
        $connection = DB::connection('tenant');
        $ids = [];

        foreach ($tables as $table) {
            if (! $schema->hasTable($table)) {
                continue;
            }

            $tableIds = $connection->table($table)
                ->whereNotNull('warehouse_id')
                ->distinct()
                ->pluck('warehouse_id')
                ->map(fn ($id): int => (int) $id)
                ->all();

            foreach ($tableIds as $id) {
                $ids[] = $id;
            }
        }

        return array_values(array_unique($ids));
    }
}
