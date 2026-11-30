<?php

namespace App\Modules\Licensing\Http\Requests;

use App\Modules\Companies\Support\InputSanitizer;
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
     * Sanitize and normalize plan inputs before validation.
     */
    protected function prepareForValidation(): void
    {
        $merges = [];

        if ($this->has('name') && is_string($this->input('name'))) {
            $cleanedName = InputSanitizer::cleanText($this->input('name'));
            $merges['name'] = $cleanedName ?? '';
        }

        if ($this->has('code') && is_string($this->input('code'))) {
            $cleanedCode = strtolower(preg_replace('/\s+/', '', strip_tags(trim($this->input('code')))) ?? '');
            $merges['code'] = $cleanedCode;
        }

        if ($this->has('description') && is_string($this->input('description'))) {
            $merges['description'] = InputSanitizer::cleanMultiline($this->input('description'));
        }

        if ($this->has('billing_cycle') && is_string($this->input('billing_cycle'))) {
            $cleanedCycle = InputSanitizer::cleanText($this->input('billing_cycle'));
            $merges['billing_cycle'] = $cleanedCycle !== null ? strtolower($cleanedCycle) : '';
        }

        if ($this->has('currency_code') && is_string($this->input('currency_code'))) {
            $cleanedCurrency = InputSanitizer::cleanText($this->input('currency_code'));
            $merges['currency_code'] = $cleanedCurrency !== null ? strtoupper($cleanedCurrency) : '';
        }

        if ($this->has('is_active')) {
            $merges['is_active'] = filter_var($this->input('is_active'), FILTER_VALIDATE_BOOLEAN);
        }

        if ($this->has('module_ids') && is_array($this->input('module_ids'))) {
            $merges['module_ids'] = array_values(array_unique(array_map(
                static fn (mixed $id): int => (int) $id,
                array_filter($this->input('module_ids'), static fn (mixed $id): bool => is_numeric($id))
            )));
        }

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
        /** @var SubscriptionPlan|null $plan */
        $plan = $this->route('plan');
        $planId = $plan?->id;

        return [
            'name' => ['required', 'string', 'min:2', 'max:100', 'regex:/(?=.*[\p{L}\p{N}])/u'],
            'code' => [
                'required',
                'string',
                'min:2',
                'max:50',
                'regex:/^[a-z0-9][a-z0-9_-]{1,49}$/',
                Rule::unique('central.subscription_plans', 'code')->ignore($planId),
            ],
            'description' => ['nullable', 'string', 'max:1000'],
            'billing_cycle' => ['required', 'string', Rule::in(['monthly', 'annual', 'one_time'])],
            'currency_code' => ['required', 'string', Rule::in(['PEN', 'USD'])],
            'price' => ['required', 'numeric', 'min:0', 'max:9999999'],
            'default_max_users' => ['required', 'integer', 'min:1', 'max:10000'],
            'default_max_branches' => ['required', 'integer', 'min:1', 'max:1000'],
            'default_grace_days' => ['required', 'integer', 'min:0', 'max:365'],
            'is_active' => ['nullable', 'boolean'],
            'module_ids' => ['nullable', 'array', 'max:100'],
            'module_ids.*' => ['integer', Rule::exists('central.modules', 'id')],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'El nombre comercial del plan es obligatorio.',
            'name.min' => 'El nombre comercial del plan debe tener al menos 2 caracteres.',
            'name.max' => 'El nombre comercial del plan no puede superar los 100 caracteres.',
            'name.regex' => 'El nombre del plan debe contener texto o números válidos.',
            'code.required' => 'El código técnico del plan es obligatorio.',
            'code.min' => 'El código técnico debe tener al menos 2 caracteres.',
            'code.max' => 'El código técnico no puede superar los 50 caracteres.',
            'code.regex' => 'El código técnico solo admite letras minúsculas, números, guiones y guion bajo (iniciando con letra o número).',
            'code.unique' => 'Ya existe otro plan tarifario registrado con ese código técnico.',
            'description.max' => 'La descripción del plan no puede superar los 1,000 caracteres.',
            'billing_cycle.required' => 'El ciclo de facturación es obligatorio.',
            'billing_cycle.in' => 'El ciclo de facturación debe ser mensual, anual o pago único.',
            'currency_code.required' => 'La moneda del plan es obligatoria.',
            'currency_code.in' => 'La moneda del plan debe ser PEN o USD.',
            'price.required' => 'El precio del plan es obligatorio.',
            'price.numeric' => 'El precio del plan debe ser un valor numérico válido.',
            'price.min' => 'El precio del plan no puede ser negativo.',
            'price.max' => 'El precio del plan excede el límite permitido.',
            'default_max_users.required' => 'El cupo predeterminado de usuarios es obligatorio.',
            'default_max_users.integer' => 'El cupo predeterminado de usuarios debe ser un número entero.',
            'default_max_users.min' => 'El cupo predeterminado de usuarios debe ser al menos 1.',
            'default_max_users.max' => 'El cupo predeterminado de usuarios no puede superar 10,000.',
            'default_max_branches.required' => 'El cupo predeterminado de sedes es obligatorio.',
            'default_max_branches.integer' => 'El cupo predeterminado de sedes debe ser un número entero.',
            'default_max_branches.min' => 'El cupo predeterminado de sedes debe ser al menos 1.',
            'default_max_branches.max' => 'El cupo predeterminado de sedes no puede superar 1,000.',
            'default_grace_days.required' => 'Los días de gracia predeterminados son obligatorios.',
            'default_grace_days.integer' => 'Los días de gracia deben ser un número entero.',
            'default_grace_days.min' => 'Los días de gracia no pueden ser negativos.',
            'default_grace_days.max' => 'Los días de gracia no pueden superar los 365 días.',
            'module_ids.*.exists' => 'Uno de los módulos seleccionados no existe en el catálogo central.',
        ];
    }
}
