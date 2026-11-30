<?php

namespace App\Modules\Purchases\Http\Requests;

use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Catalog\Models\Product;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchases\Models\Supplier;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePurchaseOrderRequest extends FormRequest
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
        $context = $this->attributes->get('company_context');
        $routeCompany = $this->route('company');
        $company = $context instanceof CompanyContext
            ? $context->company
            : ($routeCompany instanceof Company ? $routeCompany : null);

        $allowedCurrencies = ['PEN', 'USD'];
        if ($company !== null) {
            $companyCurrency = CountryFiscalRegistry::currencyForCountry($company->country_code);
            $allowedCurrencies = array_values(array_unique(['PEN', 'USD', $companyCurrency['code']]));
        }

        return [
            'supplier_id' => [
                'required',
                'integer',
                Rule::exists(Supplier::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'warehouse_id' => [
                'required',
                'integer',
                Rule::exists(Warehouse::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'currency_code' => ['nullable', 'string', Rule::in($allowedCurrencies)],
            'expected_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => [
                'required',
                'integer',
                Rule::exists(Product::class, 'id'),
            ],
            'items.*.quantity' => ['required', 'numeric', 'min:0.0001'],
            'items.*.unit_cost' => ['required', 'numeric', 'min:0'],
        ];
    }
}
