<?php

namespace App\Modules\Sales\Http\Requests;

use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Models\Product;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Sales\Enums\DiscountType;
use App\Modules\Sales\Models\Customer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreSalesQuoteRequest extends FormRequest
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
                'required',
                'integer',
                Rule::exists(Warehouse::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'customer_id' => [
                'nullable',
                'integer',
                Rule::exists(Customer::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'price_list_id' => [
                'nullable',
                'integer',
                Rule::exists(PriceList::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'valid_until' => ['nullable', 'date'],
            'discount_type' => ['nullable', Rule::enum(DiscountType::class)],
            'discount_value' => ['nullable', 'numeric', 'gte:0'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => [
                'required',
                'integer',
                Rule::exists(Product::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_price' => ['nullable', 'numeric', 'gte:0'],
            'items.*.discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'items.*.discount_amount' => ['nullable', 'numeric', 'gte:0'],
        ];
    }
}
