<?php

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Catalog\Models\Product;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\Warehouse;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class AdjustStockRequest extends FormRequest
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
                Rule::exists(Warehouse::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'type' => [
                'required',
                Rule::in([
                    StockMovementType::Initial->value,
                    StockMovementType::AdjustmentIn->value,
                    StockMovementType::AdjustmentOut->value,
                    StockMovementType::ReturnIn->value,
                    StockMovementType::ReturnOut->value,
                ]),
            ],
            'quantity' => ['required', 'numeric', 'min:0.0001'],
            'unit_cost' => ['nullable', 'numeric', 'min:0'],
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
            'warehouse_id.required' => 'Debe seleccionar un almacén activo.',
            'warehouse_id.exists' => 'El almacén seleccionado no existe o se encuentra inactivo.',
            'type.required' => 'Debe especificar el tipo de movimiento de inventario.',
            'type.in' => 'El tipo de movimiento debe ser Saldo Inicial, Ajuste Positivo, Ajuste Negativo o Devolución.',
            'quantity.required' => 'La cantidad es obligatoria.',
            'quantity.min' => 'La cantidad debe ser mayor a cero.',
        ];
    }

    /**
     * Reject physical stock adjustments for intangible service products.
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
                    'Los servicios intangibles no gestionan stock físico ni Kardex.'
                );
            }
        });
    }
}
