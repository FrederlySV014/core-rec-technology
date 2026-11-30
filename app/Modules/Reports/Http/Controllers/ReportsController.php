<?php

namespace App\Modules\Reports\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Reports\Http\Requests\ReportFilterRequest;
use App\Modules\Reports\Services\ReportsAnalyticsService;
use App\Modules\Reports\Services\ReportsCsvExportService;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportsController extends Controller
{
    public function __construct(
        protected ReportsAnalyticsService $analyticsService,
        protected ReportsCsvExportService $csvExportService
    ) {}

    /**
     * Display the executive analytics & fiscal reporting dashboard.
     */
    public function index(ReportFilterRequest $request, Company $company): Response
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;

        $canViewSales = $context instanceof CompanyContext && $context->hasPermission('reports.sales.view');
        $canViewInventory = $context instanceof CompanyContext && $context->hasPermission('reports.inventory.view');

        $filters = $request->resolvedFilters($canViewSales, $canViewInventory);
        $from = $filters['from'];
        $to = $filters['to'];
        $warehouseId = $filters['warehouse_id'];
        $channel = $filters['channel'];

        $salesReport = null;
        $profitabilityReport = null;
        $purchasesReport = null;
        $sunatReport = null;

        if ($canViewSales) {
            $salesReport = $this->analyticsService->salesAnalytics($from, $to, $warehouseId, $channel);
            $profitabilityReport = $this->analyticsService->profitabilityAnalytics($from, $to, $warehouseId, $channel);
            $purchasesReport = $this->analyticsService->purchasesAnalytics(
                $from,
                $to,
                $warehouseId,
                $salesReport['summary']['gross_sales']
            );
            $sunatReport = $this->analyticsService->sunatFiscalLedger($from, $to);
        }

        $inventoryReport = $canViewInventory
            ? $this->analyticsService->inventoryAnalytics($from, $to, $warehouseId)
            : null;

        $warehouses = Warehouse::orderByDesc('is_default')
            ->orderBy('name')
            ->get(['id', 'name', 'code', 'is_active'])
            ->map(fn (Warehouse $warehouse): array => [
                'id' => $warehouse->id,
                'name' => $warehouse->name,
                'code' => $warehouse->code,
                'is_active' => (bool) $warehouse->is_active,
            ])
            ->values()
            ->all();

        return Inertia::render('company/reports/index', [
            'company' => [
                'id' => $effectiveCompany->id,
                'legal_name' => $effectiveCompany->legal_name,
                'trade_name' => $effectiveCompany->trade_name,
                'slug' => $effectiveCompany->slug,
                'tax_id' => $effectiveCompany->tax_id,
                'currency' => CountryFiscalRegistry::currencyForCountry($effectiveCompany->country_code),
            ],
            'filters' => [
                'date_from' => $filters['date_from'],
                'date_to' => $filters['date_to'],
                'warehouse_id' => $filters['warehouse_id'],
                'channel' => $filters['channel'],
                'tab' => $filters['tab'],
            ],
            'warehouses' => $warehouses,
            'permissions' => [
                'can_view_sales_reports' => $canViewSales,
                'can_view_inventory_reports' => $canViewInventory,
            ],
            'sales_report' => $salesReport,
            'profitability_report' => $profitabilityReport,
            'inventory_report' => $inventoryReport,
            'purchases_report' => $purchasesReport,
            'sunat_report' => $sunatReport,
            'is_read_only' => $context instanceof CompanyContext ? $context->isReadOnly : false,
        ]);
    }

    /**
     * Stream an Excel-safe UTF-8 CSV export for a permitted reporting dataset.
     */
    public function exportCsv(ReportFilterRequest $request, Company $company, string $dataset): StreamedResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;

        $requiredPermission = match ($dataset) {
            'sales', 'profitability', 'purchases', 'sunat_ledger' => 'reports.sales.view',
            'inventory_valuation', 'stock_movements' => 'reports.inventory.view',
            default => null,
        };

        if ($requiredPermission === null) {
            abort(404, 'Tipo de reporte no soportado.');
        }

        if (! ($context instanceof CompanyContext) || ! $context->hasPermission($requiredPermission)) {
            abort(403, 'Permiso insuficiente para exportar este reporte.');
        }

        $filters = $request->resolvedFilters(
            $context->hasPermission('reports.sales.view'),
            $context->hasPermission('reports.inventory.view')
        );

        $from = $filters['from'];
        $to = $filters['to'];
        $warehouseId = $filters['warehouse_id'];
        $channel = $filters['channel'];
        $dateRangeSuffix = "{$filters['date_from']}_a_{$filters['date_to']}";

        return match ($dataset) {
            'sales' => $this->csvExportService->streamCsv(
                "ventas_{$effectiveCompany->slug}_{$dateRangeSuffix}.csv",
                ['N° Orden', 'Fecha', 'Estado', 'Canal', 'Método Pago', 'Almacén', 'Cliente', 'Doc. Cliente', 'Moneda', 'Descuento', 'Subtotal Neto', 'IGV / Impuesto', 'Total'],
                $this->analyticsService->salesExportRows($from, $to, $warehouseId, $channel)
            ),
            'profitability' => $this->csvExportService->streamCsv(
                "rentabilidad_{$effectiveCompany->slug}_{$dateRangeSuffix}.csv",
                ['SKU', 'Producto', 'Categoría', 'Unidades Vendidas', 'Venta Neta (Sin IGV)', 'Costo Estimado', 'Utilidad Bruta', 'Margen %'],
                $this->analyticsService->profitabilityExportRows($from, $to, $warehouseId, $channel)
            ),
            'inventory_valuation' => $this->csvExportService->streamCsv(
                "valorizacion_inventario_{$effectiveCompany->slug}_{$filters['date_to']}.csv",
                ['Almacén', 'SKU', 'Producto', 'Categoría', 'Unidad', 'Stock Actual', 'Stock Mínimo', 'Stock Máximo', 'Costo Unitario', 'Valorización Total'],
                $this->analyticsService->inventoryValuationExportRows($warehouseId)
            ),
            'stock_movements' => $this->csvExportService->streamCsv(
                "movimientos_kardex_{$effectiveCompany->slug}_{$dateRangeSuffix}.csv",
                ['Fecha', 'Almacén', 'SKU', 'Producto', 'Tipo Movimiento', 'Cantidad', 'Stock Anterior', 'Stock Nuevo', 'Costo Unitario', 'Notas'],
                $this->analyticsService->stockMovementsExportRows($from, $to, $warehouseId)
            ),
            'purchases' => $this->csvExportService->streamCsv(
                "compras_{$effectiveCompany->slug}_{$dateRangeSuffix}.csv",
                ['N° Orden Compra', 'Fecha', 'Estado', 'Proveedor', 'RUC / Doc.', 'Almacén Destino', 'Moneda', 'Subtotal Neto', 'IGV Crédito Fiscal', 'Total'],
                $this->analyticsService->purchasesExportRows($from, $to, $warehouseId)
            ),
            'sunat_ledger' => $this->csvExportService->streamCsv(
                "registro_ventas_sunat_{$effectiveCompany->slug}_{$dateRangeSuffix}.csv",
                ['Fecha Emisión', 'Cód. Tipo', 'Tipo Comprobante', 'Serie', 'Correlativo', 'Número Completo', 'Tipo Doc. Cliente', 'N° Doc. Cliente', 'Cliente', 'Moneda', 'Base Imponible', 'IGV', 'Importe Total', 'Estado SUNAT', 'Código Respuesta'],
                $this->analyticsService->sunatLedgerExportRows($from, $to)
            ),
        };
    }
}
