<?php

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Catalog\Models\Product;
use App\Modules\Inventory\Models\Warehouse;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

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

    /**
     * Reject stock threshold configuration for intangible service products.
     */
    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            if ($validator->errors()->has('product_id')) {
                return;
            }

            $product = Product::find((int) $this->input('product_id'));
            if ($product !== null && ! $product->item_type->isPhysical()) {
                $validator->errors()->add(
                    'product_id',
                    'Los servicios intangibles no admiten umbrales de stock físico.'
                );
            }
        });
    }
}
