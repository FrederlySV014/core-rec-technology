<?php

namespace App\Modules\Sales\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Sales\Enums\DiscountType;
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\Sales\Http\Requests\StoreSalesOrderRequest;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesNote;
use App\Modules\Sales\Models\SalesNoteItem;
use App\Modules\Sales\Services\SalesNoteService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class SalesNoteController extends Controller
{
    public function __construct(
        protected SalesNoteService $noteService
    ) {}

    public function store(StoreSalesOrderRequest $request, Company $company): JsonResponse|RedirectResponse
    {
        $data = $request->validated();

        /** @var CompanyContext|null $context */
        $context = $request->attributes->get('company_context');
        $effectiveCompany = $context instanceof CompanyContext ? $context->company : $company;
        $companyCurrency = CountryFiscalRegistry::currencyForCountry($effectiveCompany->country_code);

        /** @var Warehouse $warehouse */
        $warehouse = Warehouse::findOrFail((int) $data['warehouse_id']);
        $customer = ! empty($data['customer_id']) ? Customer::find((int) $data['customer_id']) : null;
        $priceList = ! empty($data['price_list_id']) ? PriceList::find((int) $data['price_list_id']) : null;
        $paymentMethod = PaymentMethod::from($data['payment_method']);
        $discountType = isset($data['discount_type'])
            ? DiscountType::from((string) $data['discount_type'])
            : DiscountType::None;
        $discountValue = isset($data['discount_value']) ? (float) $data['discount_value'] : 0.0;

        /** @var array<int, array{product_id: int, quantity: float, unit_price?: float|null, discount_percent?: float|null, discount_amount?: float|null}> $itemsData */
        $itemsData = $data['items'];

        $note = $this->noteService->createNote(
            warehouse: $warehouse,
            itemsData: $itemsData,
            customer: $customer,
            priceList: $priceList,
            paymentMethod: $paymentMethod,
            actor: $request->user(),
            notes: $data['notes'] ?? null,
            discountType: $discountType,
            discountValue: $discountValue,
            defaultCurrency: $companyCurrency['code']
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Nota de venta {$note->note_number} emitida exitosamente.",
                'note' => [
                    'id' => $note->id,
                    'note_number' => $note->note_number,
                    'status' => $note->status->value,
                    'stock_deducted' => $note->stock_deducted,
                    'total_amount' => (float) $note->total_amount,
                ],
            ], 201);
        }

        return back()->with('success', "Nota de venta {$note->note_number} emitida exitosamente.");
    }

    /**
     * Get detail receipt for a sales note.
     */
    public function show(Request $request, Company $company, int|string $note): JsonResponse
    {
        /** @var SalesNote $sn */
        $sn = SalesNote::with(['customer', 'warehouse', 'priceList', 'items.unitOfMeasure', 'user'])
            ->findOrFail((int) $note);

        return response()->json([
            'status' => 'ok',
            'note' => [
                'id' => $sn->id,
                'document_number' => $sn->note_number,
                'note_number' => $sn->note_number,
                'created_at' => $sn->created_at?->format('d/m/Y H:i:s'),
                'customer' => $sn->customer ? [
                    'id' => $sn->customer->id,
                    'name' => $sn->customer->name,
                    'document_type' => $sn->customer->document_type->label(),
                    'document_number' => $sn->customer->document_number,
                    'address' => $sn->customer->address,
                ] : null,
                'warehouse' => [
                    'name' => $sn->warehouse->name,
                    'code' => $sn->warehouse->code,
                    'address' => $sn->warehouse->address,
                ],
                'price_list' => $sn->priceList?->name,
                'currency_code' => $sn->currency_code,
                'discount_type' => $sn->discount_type->value,
                'discount_amount' => (float) $sn->discount_amount,
                'subtotal' => (float) $sn->subtotal,
                'tax_amount' => (float) $sn->tax_amount,
                'total_amount' => (float) $sn->total_amount,
                'payment_method' => $sn->payment_method->label(),
                'status' => $sn->status->value,
                'status_label' => $sn->status->label(),
                'stock_deducted' => $sn->stock_deducted,
                'notes' => $sn->notes,
                'cancellation_reason' => $sn->cancellation_reason,
                'user_name' => $sn->user ? $sn->user->name : 'Sistema',
                'items' => $sn->items->map(fn (SalesNoteItem $item) => [
                    'id' => $item->id,
                    'product_sku' => $item->product_sku,
                    'product_name' => $item->product_name,
                    'unit_code' => $item->unitOfMeasure->code,
                    'quantity' => (float) $item->quantity,
                    'unit_price' => (float) $item->unit_price,
                    'discount_percent' => (float) $item->discount_percent,
                    'discount_amount' => (float) $item->discount_amount,
                    'subtotal' => (float) $item->subtotal,
                    'tax_amount' => (float) $item->tax_amount,
                    'total_amount' => (float) $item->total_amount,
                ]),
            ],
        ]);
    }

    public function cancel(Request $request, Company $company, int|string $note): JsonResponse|RedirectResponse
    {
        /** @var SalesNote $record */
        $record = SalesNote::findOrFail((int) $note);
        $reason = $request->string('reason')->trim()->toString() ?: null;

        $cancelled = $this->noteService->cancelNote($record, $request->user(), $reason);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => "Nota de venta {$cancelled->note_number} anulada.",
                'note' => [
                    'id' => $cancelled->id,
                    'status' => $cancelled->status->value,
                    'stock_deducted' => $cancelled->stock_deducted,
                ],
            ]);
        }

        return back()->with('success', "Nota de venta {$cancelled->note_number} anulada.");
    }
}
