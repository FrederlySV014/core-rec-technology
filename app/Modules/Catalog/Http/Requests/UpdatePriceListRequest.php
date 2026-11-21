<?php

namespace App\Modules\Catalog\Http\Requests;

use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Services\CatalogNormalizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class UpdatePriceListRequest extends FormRequest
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
            $this->merge(['code' => Str::upper(trim($this->code))]);
        }

        if ($this->has('currency_code') && is_string($this->currency_code)) {
            $this->merge(['currency_code' => Str::upper(trim($this->currency_code))]);
        }

        if ($this->has('description') && is_string($this->description)) {
            $this->merge(['description' => CatalogNormalizer::normalizeDescription($this->description)]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $priceListParam = $this->route('price_list');
        $currentId = $priceListParam instanceof PriceList ? $priceListParam->id : (is_numeric($priceListParam) ? (int) $priceListParam : null);

        return [
            'name' => ['required', 'string', 'max:255'],
            'code' => [
                'required',
                'string',
                'max:50',
                Rule::unique(PriceList::class, 'code')->ignore($currentId),
            ],
            'currency_code' => ['required', 'string', 'size:3'],
            'description' => ['nullable', 'string'],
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
            'name.required' => 'El nombre de la lista de precios es obligatorio.',
            'code.required' => 'El código de la lista de precios es obligatorio.',
            'code.unique' => 'El código de lista de precios ya está en uso en esta empresa.',
            'currency_code.size' => 'El código de moneda debe tener 3 caracteres (ej. PEN, USD).',
        ];
    }
}
