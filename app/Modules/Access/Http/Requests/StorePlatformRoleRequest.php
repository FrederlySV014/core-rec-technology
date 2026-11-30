<?php

namespace App\Modules\Access\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class StorePlatformRoleRequest extends FormRequest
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
        $name = $this->input('name');
        $slug = $this->input('slug');
        $description = $this->input('description');
        $permissionIds = $this->input('permission_ids');

        $cleanName = is_string($name)
            ? trim((string) preg_replace('/\s+/', ' ', strip_tags($name)))
            : $name;

        $cleanSlug = is_string($slug)
            ? strtolower(trim((string) preg_replace('/[\s-]+/', '_', strip_tags($slug))))
            : $slug;

        $cleanDescription = is_string($description)
            ? trim((string) preg_replace('/\s+/', ' ', strip_tags($description)))
            : null;

        $normalizedPermissions = is_array($permissionIds)
            ? array_values(array_unique(array_filter(array_map(
                static fn (mixed $id): ?int => is_numeric($id) ? (int) $id : null,
                $permissionIds
            ), static fn (?int $id): bool => $id !== null && $id > 0)))
            : $permissionIds;

        $this->merge([
            'name' => $cleanName,
            'slug' => $cleanSlug,
            'description' => $cleanDescription === '' ? null : $cleanDescription,
            'permission_ids' => $normalizedPermissions,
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
            'name' => ['required', 'string', 'min:3', 'max:100'],
            'slug' => ['required', 'string', 'min:3', 'max:50', 'regex:/^[a-z][a-z0-9_]*$/'],
            'description' => ['nullable', 'string', 'max:500'],
            'permission_ids' => ['required', 'array', 'min:1'],
            'permission_ids.*' => ['integer', 'exists:central.permissions,id'],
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
            'name.required' => 'El nombre del rol es obligatorio.',
            'name.min' => 'El nombre del rol debe tener al menos 3 caracteres.',
            'slug.required' => 'El identificador técnico (slug) es obligatorio.',
            'slug.regex' => 'El slug debe iniciar con letra minúscula y contener solo letras minúsculas, números o guion bajo.',
            'permission_ids.required' => 'Debe asignar al menos un permiso de plataforma.',
            'permission_ids.min' => 'Debe asignar al menos un permiso de plataforma.',
            'permission_ids.*.exists' => 'Uno o más permisos seleccionados no existen.',
        ];
    }
}
