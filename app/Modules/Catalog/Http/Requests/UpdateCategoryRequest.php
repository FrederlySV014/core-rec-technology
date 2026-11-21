<?php

namespace App\Modules\Catalog\Http\Requests;

use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Services\CatalogNormalizer;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCategoryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('name') && is_string($this->name)) {
            $this->merge(['name' => CatalogNormalizer::normalizeName($this->name)]);
        }
        if ($this->has('description') && is_string($this->description)) {
            $this->merge(['description' => CatalogNormalizer::normalizeDescription($this->description)]);
        }
        if ($this->has('parent_id') && ($this->parent_id === '' || $this->parent_id === 'null')) {
            $this->merge(['parent_id' => null]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $categoryParam = $this->route('category');
        $currentCategory = null;
        if ($categoryParam instanceof Category) {
            $currentCategory = $categoryParam;
        } elseif (is_numeric($categoryParam)) {
            $found = Category::find((int) $categoryParam);
            if ($found instanceof Category) {
                $currentCategory = $found;
            }
        }

        return [
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'parent_id' => [
                'nullable',
                'integer',
                Rule::exists(Category::class, 'id'),
                function (string $attribute, mixed $value, Closure $fail) use ($currentCategory): void {
                    if ($value === null || ! $currentCategory instanceof Category) {
                        return;
                    }

                    $parentId = (int) $value;

                    if ($parentId === $currentCategory->id) {
                        $fail('Una categoría no puede tenerse a sí misma como categoría superior.');

                        return;
                    }

                    if (in_array($parentId, $currentCategory->getDescendantIds(), true)) {
                        $fail('No se puede asignar como categoría superior a una subcategoría descendiente (evita ciclos jerárquicos).');
                    }
                },
            ],
            'sort_order' => ['sometimes', 'integer', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'El nombre de la categoría es obligatorio.',
            'parent_id.exists' => 'La categoría superior seleccionada no existe en esta empresa.',
        ];
    }
}
