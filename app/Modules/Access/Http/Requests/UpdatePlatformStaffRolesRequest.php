<?php

namespace App\Modules\Access\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class UpdatePlatformStaffRolesRequest extends FormRequest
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
        $roleIds = $this->input('role_ids');

        if (is_array($roleIds)) {
            $normalizedRoles = array_values(array_unique(array_filter(array_map(
                static fn (mixed $id): ?int => is_numeric($id) ? (int) $id : null,
                $roleIds
            ), static fn (?int $id): bool => $id !== null && $id > 0)));

            $this->merge(['role_ids' => $normalizedRoles]);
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
            'role_ids' => ['required', 'array', 'min:1'],
            'role_ids.*' => ['integer', 'exists:central.platform_roles,id'],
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
            'role_ids.required' => 'El operador debe mantener al menos un rol de plataforma.',
            'role_ids.min' => 'El operador debe mantener al menos un rol de plataforma.',
            'role_ids.*.exists' => 'Uno o más roles seleccionados no existen en el Core Administrativo.',
        ];
    }
}
