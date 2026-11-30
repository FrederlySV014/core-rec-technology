<?php

namespace App\Modules\Purchases\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Companies\Models\Company;
use App\Modules\Purchases\Http\Requests\StoreSupplierRequest;
use App\Modules\Purchases\Http\Requests\UpdateSupplierRequest;
use App\Modules\Purchases\Models\Supplier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SupplierController extends Controller
{
    public function store(StoreSupplierRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $validated = $request->validated();

        $supplier = Supplier::create([
            'document_type' => $validated['document_type'],
            'document_number' => $validated['document_number'] ?? null,
            'name' => trim((string) $validated['name']),
            'trade_name' => isset($validated['trade_name']) ? trim((string) $validated['trade_name']) : null,
            'email' => $validated['email'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'address' => $validated['address'] ?? null,
            'contact_name' => $validated['contact_name'] ?? null,
            'payment_terms_days' => (int) ($validated['payment_terms_days'] ?? 0),
            'is_active' => $validated['is_active'] ?? true,
        ]);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Proveedor registrado exitosamente.',
                'supplier' => $supplier,
            ], 201);
        }

        return back()->with('success', 'Proveedor registrado exitosamente.');
    }

    public function update(UpdateSupplierRequest $request, Company $company, int|string $supplier): JsonResponse|RedirectResponse
    {
        /** @var Supplier $record */
        $record = Supplier::findOrFail((int) $supplier);
        $validated = $request->validated();

        $record->update([
            'document_type' => $validated['document_type'],
            'document_number' => $validated['document_number'] ?? null,
            'name' => trim((string) $validated['name']),
            'trade_name' => isset($validated['trade_name']) ? trim((string) $validated['trade_name']) : null,
            'email' => $validated['email'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'address' => $validated['address'] ?? null,
            'contact_name' => $validated['contact_name'] ?? null,
            'payment_terms_days' => (int) ($validated['payment_terms_days'] ?? 0),
            'is_active' => $validated['is_active'] ?? $record->is_active,
        ]);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Proveedor actualizado exitosamente.',
                'supplier' => $record->fresh(),
            ]);
        }

        return back()->with('success', 'Proveedor actualizado exitosamente.');
    }

    public function setStatus(Request $request, Company $company, int|string $supplier): JsonResponse|RedirectResponse
    {
        /** @var Supplier $record */
        $record = Supplier::findOrFail((int) $supplier);
        $validated = $request->validate([
            'is_active' => ['required', 'boolean'],
        ]);

        $record->update([
            'is_active' => (bool) $validated['is_active'],
        ]);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'supplier' => $record->fresh(),
            ]);
        }

        return back()->with('success', 'Estado del proveedor actualizado.');
    }

    public function destroy(Request $request, Company $company, int|string $supplier): JsonResponse|RedirectResponse
    {
        /** @var Supplier $record */
        $record = Supplier::findOrFail((int) $supplier);

        DB::connection('tenant')->transaction(function () use ($record): void {
            if ($record->orders()->exists() || $record->quotes()->exists()) {
                throw ValidationException::withMessages([
                    'supplier' => 'No se puede eliminar un proveedor con cotizaciones u órdenes de compra asociadas. Desactívelo en su lugar.',
                ]);
            }

            $record->delete();
        });

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Proveedor eliminado exitosamente.',
            ]);
        }

        return back()->with('success', 'Proveedor eliminado exitosamente.');
    }
}
