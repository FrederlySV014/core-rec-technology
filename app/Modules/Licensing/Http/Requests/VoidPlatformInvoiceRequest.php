<?php

namespace App\Modules\Licensing\Http\Requests;

use App\Modules\Companies\Support\InputSanitizer;
use Illuminate\Foundation\Http\FormRequest;

class VoidPlatformInvoiceRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Sanitize void reason before validation.
     */
    protected function prepareForValidation(): void
    {
        if ($this->has('reason') && is_string($this->input('reason'))) {
            $this->merge([
                'reason' => InputSanitizer::cleanText($this->input('reason')) ?? '',
            ]);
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
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'reason.required' => 'Debe indicar el motivo contable u operativo para anular el comprobante.',
            'reason.min' => 'El motivo de anulación debe tener al menos 5 caracteres.',
            'reason.max' => 'El motivo de anulación no puede superar los 500 caracteres.',
        ];
    }
}
