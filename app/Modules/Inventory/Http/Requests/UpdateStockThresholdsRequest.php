<?php

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Catalog\Models\Product;
use App\Modules\Inventory\Models\Warehouse;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateStockThresholdsRequest extends FormRequest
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
            'warehouse_id' => [
                'required',
                'integer',
                Rule::exists(Warehouse::class, 'id'),
            ],
            'min_quantity' => ['required', 'numeric', 'min:0'],
            'max_quantity' => ['nullable', 'numeric', 'min:0', 'gte:min_quantity'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'product_id.required' => 'Debe seleccionar un producto.',
            'warehouse_id.required' => 'Debe seleccionar un almacén.',
            'min_quantity.required' => 'El stock mínimo es obligatorio.',
            'min_quantity.min' => 'El stock mínimo no puede ser negativo.',
            'max_quantity.gte' => 'El stock máximo debe ser mayor o igual al stock mínimo.',
        ];
    }
}
