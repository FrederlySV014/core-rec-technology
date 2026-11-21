<?php

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Catalog\Models\Product;
use App\Modules\Inventory\Models\Warehouse;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class TransferStockRequest extends FormRequest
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
            'product_id' => [
                'required',
                'integer',
                Rule::exists(Product::class, 'id'),
            ],
            'source_warehouse_id' => [
                'required',
                'integer',
                Rule::exists(Warehouse::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'destination_warehouse_id' => [
                'required',
                'integer',
                'different:source_warehouse_id',
                Rule::exists(Warehouse::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'quantity' => ['required', 'numeric', 'min:0.0001'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'product_id.required' => 'Debe seleccionar un producto.',
            'product_id.exists' => 'El producto seleccionado no existe.',
            'source_warehouse_id.required' => 'Debe seleccionar el almacén de origen.',
            'source_warehouse_id.exists' => 'El almacén de origen no existe o está inactivo.',
            'destination_warehouse_id.required' => 'Debe seleccionar el almacén de destino.',
            'destination_warehouse_id.different' => 'El almacén de destino debe ser diferente al de origen.',
            'destination_warehouse_id.exists' => 'El almacén de destino no existe o está inactivo.',
            'quantity.required' => 'La cantidad a transferir es obligatoria.',
            'quantity.min' => 'La cantidad a transferir debe ser mayor a cero.',
        ];
    }
}
