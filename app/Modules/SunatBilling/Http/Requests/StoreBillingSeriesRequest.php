<?php

namespace App\Modules\SunatBilling\Http\Requests;

use App\Modules\SunatBilling\Enums\ElectronicDocumentType;
use App\Modules\SunatBilling\Models\BillingSeries;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreBillingSeriesRequest extends FormRequest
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
            'document_type' => ['required', Rule::enum(ElectronicDocumentType::class)],
            'series' => ['required', 'string', 'size:4', 'alpha_num', Rule::unique(BillingSeries::class, 'series')],
            'current_correlative' => ['nullable', 'integer', 'min:0'],
            'is_default' => ['nullable', 'boolean'],
        ];
    }
}
