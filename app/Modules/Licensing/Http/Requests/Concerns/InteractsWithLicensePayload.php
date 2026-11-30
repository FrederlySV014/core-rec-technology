<?php

namespace App\Modules\Licensing\Http\Requests\Concerns;

use App\Modules\Companies\Support\InputSanitizer;
use Illuminate\Validation\Validator;

trait InteractsWithLicensePayload
{
    /**
     * Sanitize common licensing inputs before validation.
     *
     * @return array<string, mixed>
     */
    protected function sanitizeLicenseInputs(): array
    {
        $merges = [];

        if ($this->has('plan_name') && is_string($this->input('plan_name'))) {
            $cleanedPlan = InputSanitizer::cleanText($this->input('plan_name'));
            $merges['plan_name'] = $cleanedPlan ?? '';
        }

        if ($this->has('license_key')) {
            $rawKey = $this->input('license_key');
            if (is_string($rawKey)) {
                $cleanedKey = strtoupper(preg_replace('/\s+/', '', strip_tags(trim($rawKey))) ?? '');
                $merges['license_key'] = $cleanedKey !== '' ? $cleanedKey : null;
            }
        }

        if ($this->has('currency_code') && is_string($this->input('currency_code'))) {
            $cleanedCurrency = InputSanitizer::cleanText($this->input('currency_code'));
            $merges['currency_code'] = $cleanedCurrency !== null ? strtoupper($cleanedCurrency) : null;
        }

        if ($this->has('billing_cycle') && is_string($this->input('billing_cycle'))) {
            $cleanedCycle = InputSanitizer::cleanText($this->input('billing_cycle'));
            $merges['billing_cycle'] = $cleanedCycle !== null ? strtolower($cleanedCycle) : null;
        }

        if ($this->has('administrative_status') && is_string($this->input('administrative_status'))) {
            $cleanedStatus = InputSanitizer::cleanText($this->input('administrative_status'));
            $merges['administrative_status'] = $cleanedStatus !== null ? strtolower($cleanedStatus) : null;
        }

        if ($this->has('notes') && is_string($this->input('notes'))) {
            $merges['notes'] = InputSanitizer::cleanMultiline($this->input('notes'));
        }

        foreach (['starts_at', 'expires_at', 'subscription_plan_id'] as $trimmedField) {
            if ($this->has($trimmedField) && is_string($this->input($trimmedField))) {
                $trimmed = trim(strip_tags($this->input($trimmedField)));
                $merges[$trimmedField] = $trimmed !== '' ? $trimmed : null;
            }
        }

        foreach (['price', 'discount_amount', 'grace_period_days', 'max_users', 'max_branches'] as $numericField) {
            if ($this->has($numericField) && $this->input($numericField) === '') {
                $merges[$numericField] = null;
            }
        }

        foreach (['generate_invoice', 'mark_invoice_paid'] as $boolField) {
            if ($this->has($boolField)) {
                $merges[$boolField] = filter_var($this->input($boolField), FILTER_VALIDATE_BOOLEAN);
            }
        }

        if ($this->has('module_ids') && is_array($this->input('module_ids'))) {
            $merges['module_ids'] = array_values(array_unique(array_map(
                static fn (mixed $id): int => (int) $id,
                array_filter($this->input('module_ids'), static fn (mixed $id): bool => is_numeric($id))
            )));
        }

        return $merges;
    }

    /**
     * Validate that discount_amount never exceeds the effective base price.
     */
    protected function validateDiscountAgainstPrice(Validator $validator, ?float $fallbackPrice = null): void
    {
        if ($validator->errors()->hasAny(['price', 'discount_amount'])) {
            return;
        }

        $rawDiscount = $this->input('discount_amount');
        if ($rawDiscount === null || $rawDiscount === '') {
            return;
        }

        $rawPrice = $this->input('price');
        $effectivePrice = ($rawPrice !== null && $rawPrice !== '')
            ? (float) $rawPrice
            : ($fallbackPrice ?? 0.0);

        $discount = (float) $rawDiscount;
        if ($discount > $effectivePrice) {
            $validator->errors()->add(
                'discount_amount',
                'El descuento no puede superar el precio base de la licencia.'
            );
        }
    }

    /**
     * Shared custom Spanish validation messages for license requests.
     *
     * @return array<string, string>
     */
    protected function commonLicenseMessages(): array
    {
        return [
            'company_id.required' => 'Debe seleccionar una empresa cliente.',
            'company_id.exists' => 'La empresa seleccionada no existe o se encuentra eliminada.',
            'subscription_plan_id.exists' => 'La plantilla de plan seleccionada no existe o se encuentra inactiva.',
            'license_key.min' => 'La clave de licencia debe tener al menos 4 caracteres.',
            'license_key.max' => 'La clave de licencia no puede superar los 64 caracteres.',
            'license_key.regex' => 'La clave de licencia solo permite letras, números y guiones (sin espacios ni símbolos especiales).',
            'license_key.unique' => 'Ya existe otra licencia registrada con esa misma clave.',
            'plan_name.required' => 'El nombre del plan comercial es obligatorio.',
            'plan_name.min' => 'El nombre del plan comercial debe tener al menos 2 caracteres.',
            'plan_name.max' => 'El nombre del plan comercial no puede superar los 100 caracteres.',
            'plan_name.regex' => 'El nombre del plan comercial debe contener texto o números válidos.',
            'billing_cycle.enum' => 'El ciclo de facturación seleccionado no es válido.',
            'currency_code.in' => 'La moneda seleccionada debe ser PEN o USD.',
            'price.numeric' => 'El precio base debe ser un monto numérico válido.',
            'price.min' => 'El precio base no puede ser negativo.',
            'price.max' => 'El precio base excede el límite permitido.',
            'discount_amount.numeric' => 'El descuento debe ser un monto numérico válido.',
            'discount_amount.min' => 'El descuento no puede ser negativo.',
            'discount_amount.max' => 'El descuento excede el límite permitido.',
            'administrative_status.in' => 'El estado administrativo inicial seleccionado no es válido.',
            'starts_at.required' => 'La fecha de inicio de vigencia es obligatoria.',
            'starts_at.date' => 'La fecha de inicio no tiene un formato válido.',
            'expires_at.date' => 'La fecha de vencimiento no tiene un formato válido.',
            'expires_at.after' => 'La fecha de vencimiento debe ser posterior a la fecha de inicio.',
            'grace_period_days.integer' => 'Los días de gracia deben ser un número entero.',
            'grace_period_days.min' => 'Los días de gracia no pueden ser negativos.',
            'grace_period_days.max' => 'Los días de gracia no pueden superar los 365 días.',
            'max_users.required' => 'El límite máximo de usuarios es obligatorio.',
            'max_users.integer' => 'El máximo de usuarios debe ser un número entero.',
            'max_users.min' => 'La licencia debe permitir al menos 1 usuario.',
            'max_users.max' => 'El límite máximo de usuarios no puede superar 10,000.',
            'max_branches.required' => 'El límite máximo de sedes es obligatorio.',
            'max_branches.integer' => 'El máximo de sedes debe ser un número entero.',
            'max_branches.min' => 'La licencia debe permitir al menos 1 sede.',
            'max_branches.max' => 'El límite máximo de sedes no puede superar 1,000.',
            'notes.max' => 'Las notas del contrato no pueden superar los 1,000 caracteres.',
            'module_ids.array' => 'El formato de los módulos seleccionados no es válido.',
            'module_ids.*.exists' => 'Uno de los módulos seleccionados no existe en el catálogo SaaS.',
        ];
    }
}
