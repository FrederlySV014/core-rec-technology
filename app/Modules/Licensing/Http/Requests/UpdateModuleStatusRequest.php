<?php

namespace App\Modules\Licensing\Http\Requests;

use App\Modules\Companies\Support\InputSanitizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateModuleStatusRequest extends FormRequest
{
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
        $merges = [];

        if ($this->has('status') && is_string($this->input('status'))) {
            $cleanedStatus = InputSanitizer::cleanText($this->input('status'));
            $merges['status'] = $cleanedStatus !== null ? strtolower($cleanedStatus) : '';
        }

        if ($this->has('reason') && is_string($this->input('reason'))) {
            $merges['reason'] = InputSanitizer::cleanText($this->input('reason'));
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
        return [
            'status' => ['required', 'string', Rule::in(['active', 'inactive'])],
            'reason' => ['nullable', 'string', 'min:5', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'status.required' => 'Debe indicar el nuevo estado del módulo.',
            'status.in' => 'El estado del módulo debe ser active o inactive.',
            'reason.min' => 'El motivo debe tener al menos 5 caracteres.',
            'reason.max' => 'El motivo no puede superar los 500 caracteres.',
        ];
    }
}
