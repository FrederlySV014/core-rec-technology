<?php

namespace App\Modules\Sales\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Catalog\Http\Requests\SetStatusRequest;
use App\Modules\Companies\Models\Company;
use App\Modules\Sales\Http\Requests\StoreCustomerRequest;
use App\Modules\Sales\Http\Requests\UpdateCustomerRequest;
use App\Modules\Sales\Models\Customer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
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

        $search = $request->string('search')->trim()->toString();
        $docType = $request->input('document_type');
        $status = $request->string('status', 'all')->toString();

        $query = Customer::withCount('salesOrders')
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

        $customers = $query->get()->map(fn (Customer $c) => [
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
            'sales_orders_count' => $c->sales_orders_count ?? 0,
            'created_at' => $c->created_at?->format('d/m/Y'),
        ]);

        $canManageCustomers = $context instanceof CompanyContext
            ? $context->hasPermission('sales.customers.manage')
            : false;

        $props = [
            'company' => [
                'legal_name' => $effectiveCompany->legal_name,
                'trade_name' => $effectiveCompany->trade_name,
                'slug' => $effectiveCompany->slug,
            ],
            'customers' => $customers,
            'filters' => [
                'search' => $search,
                'document_type' => $docType,
                'status' => $status,
            ],
            'stats' => [
                'total_customers' => Customer::count(),
                'active_customers' => Customer::where('is_active', true)->count(),
                'with_orders_count' => Customer::has('salesOrders')->count(),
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
     * Remove the customer if no sales orders exist.
     */
    public function destroy(Request $request, Company $company, int|string $customer): JsonResponse|RedirectResponse
    {
        /** @var Customer $cust */
        $cust = Customer::findOrFail((int) $customer);

        if ($cust->salesOrders()->exists()) {
            throw ValidationException::withMessages([
                'customer' => "No se puede eliminar el cliente '{$cust->name}' porque registra ventas asociadas en el sistema.",
            ]);
        }

        $cust->delete();

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Cliente eliminado exitosamente.',
            ]);
        }

        return back()->with('success', 'Cliente eliminado exitosamente.');
    }
}
