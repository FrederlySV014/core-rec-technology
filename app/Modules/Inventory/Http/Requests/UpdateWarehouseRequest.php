<?php

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Catalog\Services\CatalogNormalizer;
use App\Modules\Inventory\Models\Warehouse;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateWarehouseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('name') && is_string($this->name)) {
            $this->merge(['name' => CatalogNormalizer::normalizeName($this->name)]);
        }
        if ($this->has('code') && is_string($this->code)) {
            $this->merge(['code' => CatalogNormalizer::normalizeSku($this->code)]);
        }
        if ($this->has('address') && is_string($this->address)) {
            $this->merge(['address' => trim($this->address)]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $warehouseParam = $this->route('warehouse');
        $warehouseId = $warehouseParam instanceof Warehouse ? $warehouseParam->id : (int) $warehouseParam;

        return [
            'name' => ['required', 'string', 'max:255'],
            'code' => [
                'required',
                'string',
                'max:100',
                Rule::unique(Warehouse::class, 'code')->ignore($warehouseId),
            ],
            'address' => ['nullable', 'string', 'max:255'],
            'is_default' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'El nombre del almacén es obligatorio.',
            'code.required' => 'El código del almacén es obligatorio.',
            'code.unique' => 'El código de almacén ya se encuentra registrado en esta empresa.',
        ];
    }
}
