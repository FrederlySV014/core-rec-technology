<?php

namespace App\Modules\Access\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class StorePlatformStaffRequest extends FormRequest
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
        $email = $this->input('email');
        $name = $this->input('name');
        $roleIds = $this->input('role_ids');

        $cleanName = is_string($name)
            ? trim((string) preg_replace('/\s+/', ' ', strip_tags($name)))
            : null;

        $normalizedRoles = is_array($roleIds)
            ? array_values(array_unique(array_filter(array_map(
                static fn (mixed $id): ?int => is_numeric($id) ? (int) $id : null,
                $roleIds
            ), static fn (?int $id): bool => $id !== null && $id > 0)))
            : $roleIds;

        $this->merge([
            'email' => is_string($email) ? strtolower(trim($email)) : $email,
            'name' => $cleanName === '' ? null : $cleanName,
            'role_ids' => $normalizedRoles,
        ]);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'email' => ['required', 'string', 'email:rfc', 'max:255'],
            'name' => ['nullable', 'string', 'min:2', 'max:120'],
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
            'email.required' => 'El correo electrónico del operador es obligatorio.',
            'email.email' => 'Ingrese un correo electrónico válido.',
            'name.min' => 'El nombre del operador debe tener al menos 2 caracteres.',
            'role_ids.required' => 'Debe asignar al menos un rol de plataforma.',
            'role_ids.min' => 'Debe asignar al menos un rol de plataforma.',
            'role_ids.*.exists' => 'Uno o más roles seleccionados no existen en el Core Administrativo.',
        ];
    }
}
