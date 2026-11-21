<?php

namespace App\Modules\Licensing\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePlatformInvoiceRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'company_id' => ['required', 'integer', Rule::exists('central.companies', 'id')->whereNull('deleted_at')],
            'license_id' => ['nullable', 'integer', Rule::exists('central.licenses', 'id')],
            'invoice_number' => ['nullable', 'string', 'max:50', Rule::unique('central.platform_invoices', 'invoice_number')],
            'concept' => ['required', 'string', 'max:200'],
            'currency_code' => ['nullable', 'string', Rule::in(['PEN', 'USD'])],
            'total_amount' => ['required', 'numeric', 'min:0', 'max:9999999'],
            'include_igv' => ['nullable', 'boolean'],
            'issued_at' => ['nullable', 'date'],
            'due_at' => ['nullable', 'date'],
            'mark_as_paid' => ['nullable', 'boolean'],
            'payment_method' => ['nullable', 'string', Rule::in(['transfer', 'card', 'yape_plin', 'cash', 'other'])],
            'payment_reference' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
