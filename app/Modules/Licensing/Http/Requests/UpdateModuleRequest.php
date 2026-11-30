<?php

namespace App\Modules\Licensing\Http\Requests;

use App\Modules\Companies\Support\InputSanitizer;
use App\Modules\Licensing\Models\Module;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateModuleRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Sanitize module catalog metadata before validation.
     */
    protected function prepareForValidation(): void
    {
        $merges = [];

        if ($this->has('name') && is_string($this->input('name'))) {
            $cleanedName = InputSanitizer::cleanText($this->input('name'));
            $merges['name'] = $cleanedName ?? '';
        }

        if ($this->has('description') && is_string($this->input('description'))) {
            $merges['description'] = InputSanitizer::cleanMultiline($this->input('description'));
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
        /** @var Module|null $module */
        $module = $this->route('module');

        return [
            'name' => [
                'required',
                'string',
                'min:2',
                'max:100',
                'regex:/(?=.*[\p{L}\p{N}])/u',
                Rule::unique('central.modules', 'name')->ignore($module?->id),
            ],
            'description' => ['nullable', 'string', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'El nombre visible del módulo es obligatorio.',
            'name.min' => 'El nombre del módulo debe tener al menos 2 caracteres.',
            'name.max' => 'El nombre del módulo no puede superar los 100 caracteres.',
            'name.regex' => 'El nombre del módulo debe contener caracteres alfanuméricos válidos.',
            'name.unique' => 'Ya existe otro módulo comercial con ese nombre.',
            'description.max' => 'La descripción del módulo no puede superar los 500 caracteres.',
        ];
    }
}
