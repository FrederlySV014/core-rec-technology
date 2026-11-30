<?php

namespace App\Modules\Purchases\Http\Requests;

use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchases\Models\PurchaseOrderItem;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StorePurchaseReceiptRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'warehouse_id' => [
                'nullable',
                'integer',
                Rule::exists(Warehouse::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'supplier_document_number' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.purchase_order_item_id' => [
                'required',
                'integer',
                Rule::exists(PurchaseOrderItem::class, 'id'),
            ],
            'items.*.received_quantity' => ['required', 'numeric', 'min:0.0001'],
            'items.*.unit_cost' => ['nullable', 'numeric', 'min:0'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'items.required' => 'Debe indicar al menos un ítem recibido.',
            'items.*.received_quantity.min' => 'La cantidad recibida debe ser mayor a cero.',
        ];
    }

    /**
     * Reject duplicate purchase order item IDs within the same receipt payload.
     */
    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $items = $this->input('items', []);
            if (! is_array($items)) {
                return;
            }

            $seenItemIds = [];
            foreach ($items as $idx => $line) {
                if (! is_array($line) || ! isset($line['purchase_order_item_id']) || ! is_numeric($line['purchase_order_item_id'])) {
                    continue;
                }

                $itemId = (int) $line['purchase_order_item_id'];
                if (in_array($itemId, $seenItemIds, true)) {
                    $validator->errors()->add(
                        "items.{$idx}.purchase_order_item_id",
                        'No se puede repetir la misma línea de orden de compra dentro de una misma recepción.'
                    );

                    continue;
                }

                $seenItemIds[] = $itemId;
            }
        });
    }
}
