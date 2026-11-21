<?php

namespace App\Modules\Licensing\Http\Requests;

use App\Modules\Licensing\Models\SubscriptionPlan;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveSubscriptionPlanRequest extends FormRequest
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
        /** @var SubscriptionPlan|null $plan */
        $plan = $this->route('plan');
        $planId = $plan?->id;

        return [
            'name' => ['required', 'string', 'max:100'],
            'code' => [
                'required',
                'string',
                'max:50',
                'regex:/^[a-z0-9_-]+$/i',
                Rule::unique('central.subscription_plans', 'code')->ignore($planId),
            ],
            'description' => ['nullable', 'string', 'max:1000'],
            'billing_cycle' => ['required', 'string', Rule::in(['monthly', 'annual'])],
            'currency_code' => ['required', 'string', Rule::in(['PEN', 'USD'])],
            'price' => ['required', 'numeric', 'min:0', 'max:9999999'],
            'default_max_users' => ['required', 'integer', 'min:1', 'max:10000'],
            'default_max_branches' => ['required', 'integer', 'min:1', 'max:1000'],
            'default_grace_days' => ['required', 'integer', 'min:0', 'max:365'],
            'is_active' => ['nullable', 'boolean'],
            'module_ids' => ['nullable', 'array'],
            'module_ids.*' => ['integer', Rule::exists('central.modules', 'id')],
        ];
    }
}
