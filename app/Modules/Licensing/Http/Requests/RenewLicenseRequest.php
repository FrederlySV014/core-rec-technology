<?php

namespace App\Modules\Licensing\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RenewLicenseRequest extends FormRequest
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
            'subscription_plan_id' => ['nullable', 'integer', Rule::exists('central.subscription_plans', 'id')],
            'license_key' => ['nullable', 'string', 'max:64', Rule::unique('central.licenses', 'license_key')],
            'plan_name' => ['nullable', 'string', 'max:100'],
            'billing_cycle' => ['nullable', 'string', Rule::in(['monthly', 'annual', 'custom'])],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'price' => ['nullable', 'numeric', 'min:0', 'max:9999999'],
            'discount_amount' => ['nullable', 'numeric', 'min:0', 'max:9999999'],
            'generate_invoice' => ['nullable', 'boolean'],
            'mark_invoice_paid' => ['nullable', 'boolean'],
            'starts_at' => ['nullable', 'date'],
            'expires_at' => ['nullable', 'date', 'after:starts_at'],
            'grace_period_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'max_users' => ['nullable', 'integer', 'min:1', 'max:10000'],
            'max_branches' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'module_ids' => ['nullable', 'array'],
            'module_ids.*' => ['integer', Rule::exists('central.modules', 'id')],
        ];
    }
}
