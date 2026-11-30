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

class StoreProductVariantsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        foreach (['base_name', 'variant_group'] as $textField) {
            $val = $this->input($textField);
            if (is_string($val)) {
                $trimmed = trim($val);
                $this->merge([$textField => $trimmed === '' ? null : $trimmed]);
            }
        }

        if ($this->has('description') && is_string($this->description)) {
            $this->merge(['description' => CatalogNormalizer::normalizeDescription($this->description)]);
        }

        foreach (['brand_id', 'category_id', 'price_list_id'] as $nullableInt) {
            $val = $this->input($nullableInt);
            if ($val === '' || $val === 'null') {
                $this->merge([$nullableInt => null]);
            }
        }

        if ($this->has('price_includes_tax') && ! is_bool($this->input('price_includes_tax'))) {
            $parsed = filter_var($this->input('price_includes_tax'), FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
            if ($parsed !== null) {
                $this->merge(['price_includes_tax' => $parsed]);
            }
        }

        $sharedAttrs = $this->input('shared_attributes');
        if (is_string($sharedAttrs)) {
            $decoded = json_decode($sharedAttrs, true);
            $this->merge([
                'shared_attributes' => is_array($decoded) && $decoded !== [] ? $decoded : null,
            ]);
        } elseif (is_array($sharedAttrs) && $sharedAttrs === []) {
            $this->merge(['shared_attributes' => null]);
        }

        $presentations = $this->input('presentations');
        if (is_string($presentations)) {
            $decodedPres = json_decode($presentations, true);
            $presentations = is_array($decodedPres) ? $decodedPres : [];
        }

        if (is_array($presentations)) {
            $normalizedPres = [];
            foreach ($presentations as $pres) {
                if (! is_array($pres)) {
                    continue;
                }
                if (array_key_exists('unit_price', $pres) && ($pres['unit_price'] === '' || $pres['unit_price'] === 'null')) {
                    $pres['unit_price'] = null;
                }
                if (array_key_exists('is_active', $pres) && ! is_bool($pres['is_active'])) {
                    $parsedActive = filter_var($pres['is_active'], FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
                    $pres['is_active'] = $parsedActive ?? true;
                }
                $normalizedPres[] = $pres;
            }
            $this->merge(['presentations' => $normalizedPres]);
        }

        $variants = $this->input('variants');
        if (is_string($variants)) {
            $decodedVariants = json_decode($variants, true);
            $variants = is_array($decodedVariants) ? $decodedVariants : [];
        }

        if (is_array($variants)) {
            $normalizedVariants = [];
            foreach ($variants as $variant) {
                if (! is_array($variant)) {
                    continue;
                }
                if (isset($variant['sku']) && is_string($variant['sku'])) {
                    $variant['sku'] = CatalogNormalizer::normalizeSku($variant['sku']);
                }
                if (isset($variant['name']) && is_string($variant['name'])) {
                    $variant['name'] = CatalogNormalizer::normalizeName($variant['name']);
                }
                if (array_key_exists('barcode', $variant)) {
                    $variant['barcode'] = CatalogNormalizer::normalizeBarcode(is_string($variant['barcode']) ? $variant['barcode'] : null);
                }
                if (array_key_exists('cost_price', $variant) && ($variant['cost_price'] === '' || $variant['cost_price'] === 'null')) {
                    $variant['cost_price'] = null;
                }
                if (array_key_exists('unit_price', $variant) && ($variant['unit_price'] === '' || $variant['unit_price'] === 'null')) {
                    $variant['unit_price'] = null;
                }
                $normalizedVariants[] = $variant;
            }
            $this->merge(['variants' => $normalizedVariants]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'base_name' => ['required', 'string', 'max:200'],
            'variant_group' => ['nullable', 'string', 'max:120'],
            'item_type' => ['sometimes', Rule::enum(ItemType::class)],
            'tax_classification' => ['sometimes', Rule::enum(TaxClassification::class)],
            'price_includes_tax' => ['sometimes', 'boolean'],
            'description' => ['nullable', 'string'],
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
            'price_list_id' => [
                'nullable',
                'integer',
                Rule::exists(PriceList::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'shared_attributes' => ['nullable', 'array'],
            'presentations' => ['nullable', 'array'],
            'presentations.*.name' => ['required_with:presentations', 'string', 'max:255'],
            'presentations.*.unit_of_measure_id' => [
                'required_with:presentations',
                'integer',
                Rule::exists(UnitOfMeasure::class, 'id')->where(fn ($q) => $q->where('is_active', true)),
            ],
            'presentations.*.conversion_factor' => ['required_with:presentations', 'numeric', 'min:0.0001'],
            'presentations.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'presentations.*.is_active' => ['sometimes', 'boolean'],
            'images' => ['nullable', 'array', 'max:6'],
            'images.*' => ['file', 'image', 'mimes:jpeg,jpg,png,webp', 'max:5120'],
            'primary_image_index' => ['nullable', 'integer', 'min:0'],
            'variants' => ['required', 'array', 'min:1', 'max:50'],
            'variants.*.sku' => ['required', 'string', 'max:100'],
            'variants.*.name' => ['required', 'string', 'max:255'],
            'variants.*.barcode' => ['nullable', 'string', 'max:100'],
            'variants.*.cost_price' => ['nullable', 'numeric', 'min:0'],
            'variants.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'variants.*.attributes' => ['required', 'array', 'min:1'],
        ];
    }

    /**
     * Validate uniqueness of variant SKUs and barcodes inside the batch and against existing catalog records.
     */
    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v): void {
            $variants = $this->input('variants');
            if (! is_array($variants) || $variants === []) {
                return;
            }

            $skus = [];
            $seenSkus = [];
            $barcodes = [];
            $seenBarcodes = [];

            foreach ($variants as $variant) {
                if (! is_array($variant)) {
                    continue;
                }

                $sku = is_string($variant['sku'] ?? null) ? trim($variant['sku']) : '';
                if ($sku !== '') {
                    $upperSku = mb_strtoupper($sku, 'UTF-8');
                    if (isset($seenSkus[$upperSku])) {
                        $v->errors()->add('variants', "El SKU '{$upperSku}' está duplicado dentro del lote de variantes.");

                        return;
                    }
                    $seenSkus[$upperSku] = true;
                    $skus[] = $upperSku;
                }

                $barcode = is_string($variant['barcode'] ?? null) ? trim($variant['barcode']) : '';
                if ($barcode !== '') {
                    $lowerBc = mb_strtolower($barcode);
                    if (isset($seenBarcodes[$lowerBc])) {
                        $v->errors()->add('variants', "El código de barras '{$barcode}' está repetido entre variantes del lote.");

                        return;
                    }
                    $seenBarcodes[$lowerBc] = true;
                    $barcodes[] = $barcode;
                }
            }

            if ($skus !== []) {
                $existingSkus = Product::whereIn('sku', $skus)->pluck('sku')->all();
                if ($existingSkus !== []) {
                    $v->errors()->add('variants', 'Los siguientes SKU ya existen en el catálogo: '.implode(', ', $existingSkus).'.');

                    return;
                }
            }

            if ($barcodes !== [] && (Product::whereIn('barcode', $barcodes)->exists() || ProductPresentation::whereIn('barcode', $barcodes)->exists())) {
                $v->errors()->add('variants', 'Uno o más códigos de barras del lote ya pertenecen a otro producto o presentación.');
            }
        });
    }
}
