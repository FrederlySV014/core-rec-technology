<?php

namespace App\Modules\Licensing\Http\Requests;

use App\Modules\Licensing\Enums\BillingCycle;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Http\Requests\Concerns\InteractsWithLicensePayload;
use App\Modules\Licensing\Models\SubscriptionPlan;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreLicenseRequest extends FormRequest
{
    use InteractsWithLicensePayload;

    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Sanitize inputs before running validation rules.
     */
    protected function prepareForValidation(): void
    {
        $merges = $this->sanitizeLicenseInputs();

        if ($merges !== []) {
            $this->merge($merges);
        }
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
            'subscription_plan_id' => ['nullable', 'integer', Rule::exists('central.subscription_plans', 'id')->where('is_active', true)],
            'license_key' => ['nullable', 'string', 'min:4', 'max:64', 'regex:/^[A-Z0-9][A-Z0-9\-]{3,63}$/', Rule::unique('central.licenses', 'license_key')],
            'plan_name' => ['required', 'string', 'min:2', 'max:100', 'regex:/(?=.*[\p{L}\p{N}])/u'],
            'billing_cycle' => ['nullable', 'string', Rule::enum(BillingCycle::class)],
            'currency_code' => ['nullable', 'string', Rule::in(['PEN', 'USD'])],
            'price' => ['nullable', 'numeric', 'min:0', 'max:9999999'],
            'discount_amount' => ['nullable', 'numeric', 'min:0', 'max:9999999'],
            'generate_invoice' => ['nullable', 'boolean'],
            'mark_invoice_paid' => ['nullable', 'boolean'],
            'administrative_status' => [
                'nullable',
                'string',
                Rule::in([
                    LicenseAdministrativeStatus::Active->value,
                    LicenseAdministrativeStatus::Draft->value,
                ]),
            ],
            'starts_at' => ['required', 'date'],
            'expires_at' => ['nullable', 'date', 'after:starts_at'],
            'grace_period_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'max_users' => ['required', 'integer', 'min:1', 'max:10000'],
            'max_branches' => ['required', 'integer', 'min:1', 'max:1000'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'module_ids' => ['nullable', 'array', 'max:100'],
            'module_ids.*' => ['integer', Rule::exists('central.modules', 'id')],
        ];
    }

    /**
     * Configure cross-field validation rules.
     *
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $fallbackPrice = 0.0;
                $planId = $this->input('subscription_plan_id');

                if (is_numeric($planId)) {
                    $planPrice = SubscriptionPlan::where('id', (int) $planId)->value('price');
                    if ($planPrice !== null) {
                        $fallbackPrice = (float) $planPrice;
                    }
                }

                $this->validateDiscountAgainstPrice($validator, $fallbackPrice);
            },
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return $this->commonLicenseMessages();
    }
}
