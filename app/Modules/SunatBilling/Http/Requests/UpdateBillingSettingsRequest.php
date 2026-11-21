<?php

namespace App\Modules\SunatBilling\Http\Requests;

use App\Modules\SunatBilling\Enums\BillingEnvironment;
use App\Modules\SunatBilling\Enums\BillingProvider;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateBillingSettingsRequest extends FormRequest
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
            'provider' => ['required', Rule::enum(BillingProvider::class)],
            'environment' => ['required', Rule::enum(BillingEnvironment::class)],
            'issuer_ruc' => ['required', 'string', 'regex:/^\d{11}$/'],
            'issuer_legal_name' => ['required', 'string', 'max:255'],
            'issuer_trade_name' => ['nullable', 'string', 'max:255'],
            'issuer_address' => ['nullable', 'string', 'max:255'],
            'ubigeo' => ['nullable', 'string', 'max:10'],
            'sol_user' => ['nullable', 'string', 'max:100'],
            'sol_password' => ['nullable', 'string', 'max:255'],
            'certificate_pem' => ['nullable', 'string'],
            'certificate_password' => ['nullable', 'string', 'max:255'],
            'pse_endpoint_url' => ['nullable', 'url', 'max:255'],
            'pse_api_token' => ['nullable', 'string', 'max:500'],
            'is_active' => ['nullable', 'boolean'],
        ];
    }
}
