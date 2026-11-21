<?php

namespace App\Modules\Inventory\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Catalog\Models\Product;
use App\Modules\Companies\Models\Company;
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
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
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

        $warehouses = Warehouse::orderBy('is_default', 'desc')
            ->orderBy('name')
            ->get();

        $productsQuery = Product::query()
            ->with(['unitOfMeasure', 'category', 'stocks.warehouse'])
            ->orderBy('name');

        if ($search !== '') {
            $productsQuery->search($search);
        }

        $allProducts = $productsQuery->get();

        $stockItems = $allProducts->map(function (Product $p) {
            $totalQty = (float) $p->stocks->sum(fn ($s) => (float) $s->current_quantity);
            $hasLowStock = $p->stocks->contains(fn ($s) => $s->isLowStock());
            $hasOverStock = $p->stocks->contains(fn ($s) => $s->isOverStock());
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
                'stocks' => $p->stocks->map(fn (ProductStock $s) => [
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
                ]),
                'is_active' => $p->is_active,
            ];
        });

        // Filter stock items by status or warehouse if requested
        if ($warehouseFilter && is_numeric($warehouseFilter)) {
            $wId = (int) $warehouseFilter;
            $stockItems = $stockItems->filter(fn ($item) => collect($item['stocks'])->contains('warehouse_id', $wId));
        }

        if ($statusFilter === 'low_stock') {
            $stockItems = $stockItems->filter(fn ($item) => $item['has_low_stock']);
        } elseif ($statusFilter === 'out_of_stock') {
            $stockItems = $stockItems->filter(fn ($item) => $item['is_out_of_stock']);
        } elseif ($statusFilter === 'over_stock') {
            $stockItems = $stockItems->filter(fn ($item) => $item['has_over_stock']);
        } elseif ($statusFilter === 'in_stock') {
            $stockItems = $stockItems->filter(fn ($item) => ! $item['is_out_of_stock']);
        }

        // Summary metrics & Stock Alerts
        $allStocks = ProductStock::with(['product.unitOfMeasure', 'warehouse'])->get();
        $totalQuantity = (float) $allStocks->sum('current_quantity');
        $lowStockCount = $allStocks->filter(fn ($s) => $s->isLowStock())->count();
        $overStockCount = $allStocks->filter(fn ($s) => $s->isOverStock())->count();
        $outOfStockCount = $allProducts->filter(fn ($p) => (float) $p->stocks->sum('current_quantity') <= 0)->count();
        $inventoryValuation = (float) $allStocks->sum(function ($s) {
            $cost = $s->product->cost_price ? (float) $s->product->cost_price : 0.0;

            return (float) $s->current_quantity * $cost;
        });

        $alerts = $allStocks
            ->filter(fn (ProductStock $s) => $s->alertLevel() !== null)
            ->map(fn (ProductStock $s) => [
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

        $counts = InventoryCount::query()
            ->with(['warehouse'])
            ->withCount('items')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(25)
            ->get()
            ->map(fn (InventoryCount $c) => [
                'id' => $c->id,
                'count_number' => $c->count_number,
                'warehouse' => [
                    'id' => $c->warehouse->id,
                    'name' => $c->warehouse->name,
                    'code' => $c->warehouse->code,
                ],
                'status' => $c->status->value,
                'status_label' => $c->status->label(),
                'items_count' => (int) ($c->items_count ?? 0),
                'notes' => $c->notes,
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
            ],
            'warehouses' => $warehouses->map(fn (Warehouse $w) => [
                'id' => $w->id,
                'name' => $w->name,
                'code' => $w->code,
                'address' => $w->address,
                'is_default' => $w->is_default,
                'is_active' => $w->is_active,
                'stocks_count' => $w->stocks()->count(),
            ]),
            'stock_items' => $stockItems->values(),
            'alerts' => $alerts,
            'counts' => $counts,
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
}
