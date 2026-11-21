<?php

namespace App\Modules\Sales\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Companies\Models\Company;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Sales\Enums\DiscountType;
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\Sales\Http\Requests\StoreSalesOrderRequest;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesNote;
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
            discountValue: $discountValue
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
