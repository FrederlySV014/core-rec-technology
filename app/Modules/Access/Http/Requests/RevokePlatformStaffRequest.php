<?php

namespace App\Modules\Access\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class RevokePlatformStaffRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Prepare the data for validation.
     */
    protected function prepareForValidation(): void
    {
        $reason = $this->input('reason');

        if (is_string($reason)) {
            $cleanReason = trim((string) preg_replace('/\s+/', ' ', strip_tags($reason)));
            $this->merge(['reason' => $cleanReason === '' ? null : $cleanReason]);
        }
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ];
    }

    /**
     * Custom Spanish validation messages.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'reason.required' => 'Debe indicar el motivo obligatorio de revocación para el registro de auditoría.',
            'reason.min' => 'El motivo de revocación debe tener al menos 5 caracteres.',
            'reason.max' => 'El motivo de revocación no puede exceder los 500 caracteres.',
        ];
    }
}
