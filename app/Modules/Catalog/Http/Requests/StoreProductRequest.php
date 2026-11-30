<?php

namespace App\Modules\Catalog\Http\Requests;

use App\Modules\Catalog\Enums\ItemType;
use App\Modules\Catalog\Enums\TaxClassification;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductPresentation;
use App\Modules\Catalog\Models\UnitOfMeasure;
use App\Modules\Catalog\Services\CatalogNormalizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('sku') && is_string($this->sku)) {
            $this->merge(['sku' => CatalogNormalizer::normalizeSku($this->sku)]);
        }
        if ($this->has('name') && is_string($this->name)) {
            $this->merge(['name' => CatalogNormalizer::normalizeName($this->name)]);
        }
        if ($this->has('description') && is_string($this->description)) {
            $this->merge(['description' => CatalogNormalizer::normalizeDescription($this->description)]);
        }
        if ($this->has('barcode')) {
            $this->merge(['barcode' => CatalogNormalizer::normalizeBarcode($this->barcode)]);
        }
        if ($this->has('brand_id') && ($this->brand_id === '' || $this->brand_id === 'null')) {
            $this->merge(['brand_id' => null]);
        }
        if ($this->has('category_id') && ($this->category_id === '' || $this->category_id === 'null')) {
            $this->merge(['category_id' => null]);
        }
        if ($this->has('cost_price') && ($this->cost_price === '' || $this->cost_price === 'null')) {
            $this->merge(['cost_price' => null]);
        }

        foreach (['price_includes_tax', 'is_active'] as $boolField) {
            if ($this->has($boolField) && ! is_bool($this->input($boolField))) {
                $parsed = filter_var($this->input($boolField), FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
                if ($parsed !== null) {
                    $this->merge([$boolField => $parsed]);
                }
            }
        }

        $attributes = $this->input('attributes');
        if (is_string($attributes)) {
            $decodedAttrs = json_decode($attributes, true);
            $this->merge([
                'attributes' => is_array($decodedAttrs) && $decodedAttrs !== [] ? $decodedAttrs : null,
            ]);
        } elseif (is_array($attributes) && $attributes === []) {
            $this->merge(['attributes' => null]);
        }

        $prices = $this->input('prices');
        if (is_string($prices)) {
            $decodedPrices = json_decode($prices, true);
            $this->merge(['prices' => is_array($decodedPrices) ? $decodedPrices : []]);
        }

        $presentations = $this->input('presentations');
        if (is_string($presentations)) {
            $decodedPresentations = json_decode($presentations, true);
            $presentations = is_array($decodedPresentations) ? $decodedPresentations : [];
        }

        if (is_array($presentations)) {
            $normalizedPresentations = [];
            foreach ($presentations as $pres) {
                if (! is_array($pres)) {
                    continue;
                }
                if (array_key_exists('barcode', $pres)) {
                    $pres['barcode'] = CatalogNormalizer::normalizeBarcode(
                        is_scalar($pres['barcode']) ? (string) $pres['barcode'] : null
                    );
                }
                if (array_key_exists('unit_price', $pres) && ($pres['unit_price'] === '' || $pres['unit_price'] === 'null')) {
                    $pres['unit_price'] = null;
                }
                if (array_key_exists('is_active', $pres) && ! is_bool($pres['is_active'])) {
                    $parsedActive = filter_var($pres['is_active'], FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
                    $pres['is_active'] = $parsedActive ?? true;
                }
                $normalizedPresentations[] = $pres;
            }
            $this->merge(['presentations' => $normalizedPresentations]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'sku' => [
                'required',
                'string',
                'max:100',
                Rule::unique(Product::class, 'sku'),
            ],
            'name' => ['required', 'string', 'max:255'],
            'item_type' => ['sometimes', Rule::enum(ItemType::class)],
            'tax_classification' => ['sometimes', Rule::enum(TaxClassification::class)],
            'price_includes_tax' => ['sometimes', 'boolean'],
            'cost_price' => ['nullable', 'numeric', 'min:0'],
            'description' => ['nullable', 'string'],
            'barcode' => [
                'nullable',
                'string',
                'max:100',
                Rule::unique(Product::class, 'barcode'),
            ],
            'brand_id' => [
                'nullable',
                'integer',
                Rule::exists(Brand::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'category_id' => [
                'nullable',
                'integer',
                Rule::exists(Category::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'unit_of_measure_id' => [
                'required',
                'integer',
                Rule::exists(UnitOfMeasure::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'is_active' => ['sometimes', 'boolean'],
            'attributes' => ['nullable', 'array'],
            'images' => ['nullable', 'array', 'max:8'],
            'images.*' => ['file', 'image', 'mimes:jpeg,jpg,png,webp', 'max:5120'],
            'primary_image_index' => ['nullable', 'integer', 'min:0'],
            'presentations' => ['nullable', 'array'],
            'presentations.*.name' => ['required_with:presentations', 'string', 'max:255'],
            'presentations.*.unit_of_measure_id' => [
                'required_with:presentations',
                'integer',
                Rule::exists(UnitOfMeasure::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'presentations.*.conversion_factor' => ['required_with:presentations', 'numeric', 'min:0.0001'],
            'presentations.*.barcode' => ['nullable', 'string', 'max:100'],
            'presentations.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'presentations.*.is_active' => ['sometimes', 'boolean'],
            'prices' => ['nullable', 'array'],
            'prices.*.price_list_id' => ['required_with:prices', 'integer', Rule::exists(PriceList::class, 'id')],
            'prices.*.min_quantity' => ['required_with:prices', 'numeric', 'min:0.0001'],
            'prices.*.unit_price' => ['required_with:prices', 'numeric', 'min:0'],
        ];
    }

    /**
     * Configure the validator instance to detect duplicate (price_list_id, min_quantity) tiers and presentation barcodes.
     */
    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v): void {
            $prices = $this->input('prices');
            if (is_array($prices)) {
                $seen = [];
                foreach ($prices as $entry) {
                    if (! is_array($entry) || empty($entry['price_list_id']) || ! isset($entry['min_quantity']) || ! is_numeric($entry['min_quantity'])) {
                        continue;
                    }

                    $key = ((int) $entry['price_list_id']).':'.number_format((float) $entry['min_quantity'], 4, '.', '');
                    if (isset($seen[$key])) {
                        $v->errors()->add('prices', 'Existen escalas de precio duplicadas para la misma lista y cantidad mínima.');

                        return;
                    }

                    $seen[$key] = true;
                }
            }

            $presentations = $this->input('presentations');
            if (! is_array($presentations)) {
                return;
            }

            $mainBarcode = $this->input('barcode');
            $seenBarcodes = [];
            $presBarcodes = [];

            foreach ($presentations as $pres) {
                if (! is_array($pres) || empty($pres['barcode']) || ! is_string($pres['barcode'])) {
                    continue;
                }
                $bc = trim($pres['barcode']);
                if ($bc === '') {
                    continue;
                }
                if (is_string($mainBarcode) && $mainBarcode !== '' && strcasecmp($bc, $mainBarcode) === 0) {
                    $v->errors()->add('presentations', "El código de barras '{$bc}' de una presentación coincide con el código principal del producto.");

                    return;
                }
                $lower = mb_strtolower($bc);
                if (isset($seenBarcodes[$lower])) {
                    $v->errors()->add('presentations', "El código de barras '{$bc}' está repetido entre las presentaciones.");

                    return;
                }
                $seenBarcodes[$lower] = true;
                $presBarcodes[] = $bc;
            }

            if ($presBarcodes !== []) {
                if (Product::whereIn('barcode', $presBarcodes)->exists() || ProductPresentation::whereIn('barcode', $presBarcodes)->exists()) {
                    $v->errors()->add('presentations', 'Uno de los códigos de barras de presentación ya pertenece a otro producto o empaque.');
                }
            }
        });
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'sku.unique' => 'El SKU ya se encuentra registrado para otro producto en esta empresa.',
            'barcode.unique' => 'El código de barras ya se encuentra registrado para otro producto en esta empresa.',
            'brand_id.exists' => 'La marca seleccionada no existe o se encuentra inactiva.',
            'category_id.exists' => 'La categoría seleccionada no existe o se encuentra inactiva.',
            'unit_of_measure_id.exists' => 'La unidad de medida seleccionada no existe o se encuentra inactiva.',
        ];
    }
}
