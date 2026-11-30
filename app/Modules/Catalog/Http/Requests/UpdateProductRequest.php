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

class UpdateProductRequest extends FormRequest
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

        $presentations = $this->input('presentations');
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
        $productParam = $this->route('product');
        $currentProduct = null;
        if ($productParam instanceof Product) {
            $currentProduct = $productParam;
        } elseif (is_numeric($productParam)) {
            $found = Product::find((int) $productParam);
            if ($found instanceof Product) {
                $currentProduct = $found;
            }
        }

        // Brand validation: allow retaining current inactive brand, but reject assigning a different inactive brand
        $inputBrandId = $this->input('brand_id');
        $brandRule = ['nullable', 'integer'];
        if ($inputBrandId !== null && $inputBrandId !== '') {
            $isSameBrand = $currentProduct instanceof Product && (int) $currentProduct->brand_id === (int) $inputBrandId;
            if ($isSameBrand) {
                $brandRule[] = Rule::exists(Brand::class, 'id');
            } else {
                $brandRule[] = Rule::exists(Brand::class, 'id')->where(fn ($q) => $q->where('is_active', true));
            }
        }

        // Category validation: allow retaining current inactive category, but reject assigning a different inactive category
        $inputCategoryId = $this->input('category_id');
        $categoryRule = ['nullable', 'integer'];
        if ($inputCategoryId !== null && $inputCategoryId !== '') {
            $isSameCategory = $currentProduct instanceof Product && (int) $currentProduct->category_id === (int) $inputCategoryId;
            if ($isSameCategory) {
                $categoryRule[] = Rule::exists(Category::class, 'id');
            } else {
                $categoryRule[] = Rule::exists(Category::class, 'id')->where(fn ($q) => $q->where('is_active', true));
            }
        }

        // Unit of measure validation: allow retaining current inactive unit, but reject assigning a different inactive unit
        $inputUnitId = $this->input('unit_of_measure_id');
        $unitRule = ['required', 'integer'];
        if ($inputUnitId !== null && $inputUnitId !== '') {
            $isSameUnit = $currentProduct instanceof Product && (int) $currentProduct->unit_of_measure_id === (int) $inputUnitId;
            if ($isSameUnit) {
                $unitRule[] = Rule::exists(UnitOfMeasure::class, 'id');
            } else {
                $unitRule[] = Rule::exists(UnitOfMeasure::class, 'id')->where(fn ($q) => $q->where('is_active', true));
            }
        }

        return [
            'sku' => [
                'required',
                'string',
                'max:100',
                Rule::unique(Product::class, 'sku')->ignore($currentProduct?->id),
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
                Rule::unique(Product::class, 'barcode')->ignore($currentProduct?->id),
            ],
            'brand_id' => $brandRule,
            'category_id' => $categoryRule,
            'unit_of_measure_id' => $unitRule,
            'is_active' => ['sometimes', 'boolean'],
            'attributes' => ['nullable', 'array'],
            'presentations' => ['nullable', 'array'],
            'presentations.*.id' => ['nullable', 'integer'],
            'presentations.*.name' => ['required_with:presentations', 'string', 'max:255'],
            'presentations.*.unit_of_measure_id' => ['required_with:presentations', 'integer', Rule::exists(UnitOfMeasure::class, 'id')],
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

            $productParam = $this->route('product');
            $currentProductId = $productParam instanceof Product
                ? $productParam->id
                : (is_numeric($productParam) ? (int) $productParam : null);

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
                $existsInOtherProduct = Product::whereIn('barcode', $presBarcodes)
                    ->when($currentProductId !== null, fn ($q) => $q->where('id', '!=', $currentProductId))
                    ->exists();

                $existsInOtherPres = ProductPresentation::whereIn('barcode', $presBarcodes)
                    ->when($currentProductId !== null, fn ($q) => $q->where('product_id', '!=', $currentProductId))
                    ->exists();

                if ($existsInOtherProduct || $existsInOtherPres) {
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
            'brand_id.exists' => 'La marca seleccionada no existe o se encuentra inactiva. No se permite asignar una referencia inactiva diferente.',
            'category_id.exists' => 'La categoría seleccionada no existe o se encuentra inactiva. No se permite asignar una referencia inactiva diferente.',
            'unit_of_measure_id.exists' => 'La unidad de medida seleccionada no existe o se encuentra inactiva. No se permite asignar una referencia inactiva diferente.',
        ];
    }
}
