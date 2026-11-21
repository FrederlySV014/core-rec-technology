<?php

namespace App\Modules\Purchases\Http\Requests;

use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchases\Models\PurchaseOrderItem;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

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
}
