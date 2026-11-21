<?php

namespace App\Modules\Catalog\Http\Requests;

use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Services\CatalogNormalizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class UpdateBrandRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('name') && is_string($this->name)) {
            $normalizedName = CatalogNormalizer::normalizeName($this->name);
            $this->merge(['name' => $normalizedName]);

            if (! $this->filled('slug')) {
                $this->merge(['slug' => Str::slug($normalizedName)]);
            }
        }

        if ($this->has('slug') && is_string($this->slug)) {
            $this->merge(['slug' => Str::slug($this->slug)]);
        }

        if ($this->has('description') && is_string($this->description)) {
            $this->merge(['description' => CatalogNormalizer::normalizeDescription($this->description)]);
        }

        if ($this->has('website') && is_string($this->website)) {
            $website = trim($this->website);
            $this->merge(['website' => $website === '' ? null : $website]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $brandParam = $this->route('brand');
        $currentBrandId = $brandParam instanceof Brand ? $brandParam->id : (is_numeric($brandParam) ? (int) $brandParam : null);

        return [
            'name' => ['required', 'string', 'max:255'],
            'slug' => [
                'nullable',
                'string',
                'max:255',
                Rule::unique(Brand::class, 'slug')->ignore($currentBrandId),
            ],
            'description' => ['nullable', 'string'],
            'website' => ['nullable', 'string', 'max:255', 'url'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'El nombre de la marca es obligatorio.',
            'slug.unique' => 'El slug de la marca ya existe para otra marca en esta empresa.',
            'website.url' => 'El sitio web debe ser una URL válida (ej. https://ejemplo.com).',
        ];
    }
}
