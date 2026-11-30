<?php

namespace App\Modules\Sales\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Catalog\Http\Requests\SetStatusRequest;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Sales\Enums\SalesNoteStatus;
use App\Modules\Sales\Enums\SalesOrderStatus;
use App\Modules\Sales\Http\Requests\StoreCustomerRequest;
use App\Modules\Sales\Http\Requests\UpdateCustomerRequest;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesNote;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Sales\Models\SalesQuote;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class CustomerController extends Controller
{
    /**
     * Display the directory of commercial customers.
     */
    public function index(Request $request, Company $company): Response|JsonResponse
    {
        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;
        $companyCurrency = CountryFiscalRegistry::currencyForCountry($effectiveCompany->country_code);

        $search = $request->string('search')->trim()->toString();
        $docType = $request->input('document_type');
        $status = $request->string('status', 'all')->toString();

        $schema = Schema::connection('tenant');
        $hasQuotesTable = $schema->hasTable('sales_quotes');
        $hasNotesTable = $schema->hasTable('sales_notes');

        $countRelations = ['salesOrders'];
        if ($hasQuotesTable) {
            $countRelations[] = 'salesQuotes';
        }
        if ($hasNotesTable) {
            $countRelations[] = 'salesNotes';
        }

        $query = Customer::query()
            ->withCount($countRelations)
            ->orderBy('name');

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'ilike', "%{$search}%")
                    ->orWhere('document_number', 'ilike', "%{$search}%")
                    ->orWhere('trade_name', 'ilike', "%{$search}%")
                    ->orWhere('phone', 'ilike', "%{$search}%")
                    ->orWhere('email', 'ilike', "%{$search}%");
            });
        }

        if (! empty($docType) && $docType !== 'all') {
            $query->where('document_type', $docType);
        }

        if ($status === 'active') {
            $query->where('is_active', true);
        } elseif ($status === 'inactive') {
            $query->where('is_active', false);
        }

        $customerModels = $query->get();
        $customerIds = $customerModels->pluck('id')->map(fn ($id): int => (int) $id)->all();

        /** @var array<int, float> $spentByCustomer */
        $spentByCustomer = [];
        if ($customerIds !== []) {
            $connection = DB::connection('tenant');
            $orderTotals = $connection->table('sales_orders')
                ->selectRaw('customer_id, COALESCE(SUM(total_amount), 0) as total')
                ->whereIn('customer_id', $customerIds)
                ->where('status', '!=', SalesOrderStatus::Cancelled->value)
                ->groupBy('customer_id')
                ->pluck('total', 'customer_id');

            foreach ($orderTotals as $cid => $amt) {
                $spentByCustomer[(int) $cid] = ($spentByCustomer[(int) $cid] ?? 0.0) + (float) $amt;
            }

            if ($hasNotesTable) {
                $noteTotals = $connection->table('sales_notes')
                    ->selectRaw('customer_id, COALESCE(SUM(total_amount), 0) as total')
                    ->whereIn('customer_id', $customerIds)
                    ->where('status', '!=', SalesNoteStatus::Cancelled->value)
                    ->groupBy('customer_id')
                    ->pluck('total', 'customer_id');

                foreach ($noteTotals as $cid => $amt) {
                    $spentByCustomer[(int) $cid] = ($spentByCustomer[(int) $cid] ?? 0.0) + (float) $amt;
                }
            }
        }

        $customers = $customerModels->map(function (Customer $c) use ($spentByCustomer): array {
            $ordersCount = (int) ($c->getAttribute('sales_orders_count') ?? 0);
            $quotesCount = (int) ($c->getAttribute('sales_quotes_count') ?? 0);
            $notesCount = (int) ($c->getAttribute('sales_notes_count') ?? 0);

            return [
                'id' => $c->id,
                'document_type' => $c->document_type->value,
                'document_type_label' => $c->document_type->label(),
                'document_number' => $c->document_number,
                'name' => $c->name,
                'trade_name' => $c->trade_name,
                'email' => $c->email,
                'phone' => $c->phone,
                'address' => $c->address,
                'is_active' => $c->is_active,
                'sales_orders_count' => $ordersCount,
                'sales_quotes_count' => $quotesCount,
                'sales_notes_count' => $notesCount,
                'total_spent' => round((float) ($spentByCustomer[$c->id] ?? 0.0), 2),
                'can_delete' => $ordersCount === 0 && $quotesCount === 0 && $notesCount === 0,
                'created_at' => $c->created_at?->format('d/m/Y'),
            ];
        })->values()->all();

        $canManageCustomers = $context instanceof CompanyContext
            ? $context->hasPermission('sales.customers.manage')
            : false;

        $withOrdersCount = Customer::query()
            ->where(function ($q) use ($hasNotesTable): void {
                $q->has('salesOrders');
                if ($hasNotesTable) {
                    $q->orHas('salesNotes');
                }
            })
            ->count();

        $props = [
            'company' => [
                'legal_name' => $effectiveCompany->legal_name,
                'trade_name' => $effectiveCompany->trade_name,
                'slug' => $effectiveCompany->slug,
                'currency' => $companyCurrency,
            ],
            'customers' => $customers,
            'filters' => [
                'search' => $search,
                'document_type' => $docType,
                'status' => $status,
            ],
            'stats' => [
                'total_customers' => Customer::query()->count(),
                'active_customers' => Customer::query()->where('is_active', true)->count(),
                'with_orders_count' => $withOrdersCount,
            ],
            'permissions' => [
                'can_manage_customers' => $canManageCustomers,
            ],
            'is_read_only' => $context instanceof CompanyContext ? $context->isReadOnly : false,
        ];

        if ($request->wantsJson()) {
            return response()->json($props);
        }

        return Inertia::render('company/customers/index', $props);
    }

    /**
     * Show 360-degree commercial profile and recent document history for a customer.
     */
    public function show(Request $request, Company $company, int|string $customer): JsonResponse
    {
        $schema = Schema::connection('tenant');
        $hasQuotesTable = $schema->hasTable('sales_quotes');
        $hasNotesTable = $schema->hasTable('sales_notes');

        $countRelations = ['salesOrders'];
        if ($hasQuotesTable) {
            $countRelations[] = 'salesQuotes';
        }
        if ($hasNotesTable) {
            $countRelations[] = 'salesNotes';
        }

        /** @var Customer $cust */
        $cust = Customer::query()
            ->withCount($countRelations)
            ->findOrFail((int) $customer);

        $recentOrders = SalesOrder::query()
            ->with('warehouse')
            ->where('customer_id', $cust->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(15)
            ->get()
            ->map(fn (SalesOrder $o): array => [
                'id' => $o->id,
                'number' => $o->order_number,
                'warehouse_name' => $o->warehouse->name,
                'currency_code' => $o->currency_code,
                'total_amount' => (float) $o->total_amount,
                'status' => $o->status->value,
                'status_label' => $o->status->label(),
                'created_at' => $o->created_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        $recentQuotes = $hasQuotesTable
            ? SalesQuote::query()
                ->with('warehouse')
                ->where('customer_id', $cust->id)
                ->orderByDesc('created_at')
                ->orderByDesc('id')
                ->limit(15)
                ->get()
                ->map(fn (SalesQuote $q): array => [
                    'id' => $q->id,
                    'number' => $q->quote_number,
                    'warehouse_name' => $q->warehouse->name,
                    'currency_code' => $q->currency_code,
                    'total_amount' => (float) $q->total_amount,
                    'status' => $q->status->value,
                    'status_label' => $q->status->label(),
                    'created_at' => $q->created_at?->toIso8601String(),
                ])
                ->values()
                ->all()
            : [];

        $recentNotes = $hasNotesTable
            ? SalesNote::query()
                ->with('warehouse')
                ->where('customer_id', $cust->id)
                ->orderByDesc('created_at')
                ->orderByDesc('id')
                ->limit(15)
                ->get()
                ->map(fn (SalesNote $n): array => [
                    'id' => $n->id,
                    'number' => $n->note_number,
                    'warehouse_name' => $n->warehouse->name,
                    'currency_code' => $n->currency_code,
                    'total_amount' => (float) $n->total_amount,
                    'status' => $n->status->value,
                    'status_label' => $n->status->label(),
                    'created_at' => $n->created_at?->toIso8601String(),
                ])
                ->values()
                ->all()
            : [];

        $ordersTotal = (float) SalesOrder::query()
            ->where('customer_id', $cust->id)
            ->where('status', '!=', SalesOrderStatus::Cancelled->value)
            ->sum('total_amount');

        $notesTotal = $hasNotesTable
            ? (float) SalesNote::query()
                ->where('customer_id', $cust->id)
                ->where('status', '!=', SalesNoteStatus::Cancelled->value)
                ->sum('total_amount')
            : 0.0;

        return response()->json([
            'status' => 'ok',
            'customer' => [
                'id' => $cust->id,
                'document_type' => $cust->document_type->value,
                'document_type_label' => $cust->document_type->label(),
                'document_number' => $cust->document_number,
                'name' => $cust->name,
                'trade_name' => $cust->trade_name,
                'email' => $cust->email,
                'phone' => $cust->phone,
                'address' => $cust->address,
                'is_active' => $cust->is_active,
                'sales_orders_count' => (int) ($cust->getAttribute('sales_orders_count') ?? 0),
                'sales_quotes_count' => (int) ($cust->getAttribute('sales_quotes_count') ?? 0),
                'sales_notes_count' => (int) ($cust->getAttribute('sales_notes_count') ?? 0),
                'total_spent' => round($ordersTotal + $notesTotal, 2),
                'created_at' => $cust->created_at?->format('d/m/Y'),
            ],
            'recent_orders' => $recentOrders,
            'recent_quotes' => $recentQuotes,
            'recent_notes' => $recentNotes,
        ]);
    }

    /**
     * Store a newly created commercial customer.
     */
    public function store(StoreCustomerRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $data = $request->validated();
        if (! isset($data['is_active'])) {
            $data['is_active'] = true;
        }

        $customer = Customer::create($data);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Cliente comercial registrado exitosamente.',
                'customer' => $customer,
            ], 201);
        }

        return back()->with('success', 'Cliente registrado exitosamente.');
    }

    /**
     * Update an existing commercial customer.
     */
    public function update(UpdateCustomerRequest $request, Company $company, int|string $customer): JsonResponse|RedirectResponse
    {
        /** @var Customer $cust */
        $cust = Customer::findOrFail((int) $customer);
        $cust->update($request->validated());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Cliente comercial actualizado exitosamente.',
                'customer' => $cust->fresh(),
            ]);
        }

        return back()->with('success', 'Cliente actualizado exitosamente.');
    }

    /**
     * Update customer active status.
     */
    public function setStatus(SetStatusRequest $request, Company $company, int|string $customer): JsonResponse|RedirectResponse
    {
        /** @var Customer $cust */
        $cust = Customer::findOrFail((int) $customer);
        $cust->update(['is_active' => (bool) $request->validated('is_active')]);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Estado del cliente actualizado exitosamente.',
                'customer' => $cust->fresh(),
            ]);
        }

        return back()->with('success', 'Estado del cliente actualizado.');
    }

    /**
     * Remove the customer if no sales orders, quotes, or notes exist.
     */
    public function destroy(Request $request, Company $company, int|string $customer): JsonResponse|RedirectResponse
    {
        /** @var Customer $cust */
        $cust = Customer::findOrFail((int) $customer);
        $schema = Schema::connection('tenant');

        DB::connection('tenant')->transaction(function () use ($cust, $schema): void {
            $hasReferences = $cust->salesOrders()->exists()
                || ($schema->hasTable('sales_quotes') && $cust->salesQuotes()->exists())
                || ($schema->hasTable('sales_notes') && $cust->salesNotes()->exists());

            if ($hasReferences) {
                throw ValidationException::withMessages([
                    'customer' => "No se puede eliminar el cliente '{$cust->name}' porque registra documentos comerciales asociados (ventas, cotizaciones o notas de venta). Puede desactivarlo en su lugar.",
                ]);
            }

            $cust->delete();
        });

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Cliente eliminado exitosamente.',
            ]);
        }

        return back()->with('success', 'Cliente eliminado exitosamente.');
    }
}
