<?php

namespace App\Modules\Purchases\Http\Requests;

use App\Modules\Purchases\Models\Supplier;
use App\Modules\Sales\Enums\DocumentType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateSupplierRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $nullableStrings = ['document_number', 'trade_name', 'email', 'phone', 'address', 'contact_name'];
        foreach ($nullableStrings as $field) {
            if ($this->has($field) && is_string($this->input($field))) {
                $trimmed = trim($this->input($field));
                $this->merge([$field => $trimmed !== '' ? $trimmed : null]);
            }
        }

        if ($this->has('name') && is_string($this->input('name'))) {
            $this->merge(['name' => trim($this->input('name'))]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $supplierParam = $this->route('supplier');
        $supplierId = $supplierParam instanceof Supplier ? $supplierParam->id : (int) $supplierParam;
        $docType = (string) $this->input('document_type', DocumentType::Ruc->value);

        return [
            'document_type' => ['required', 'string', Rule::in(array_column(DocumentType::cases(), 'value'))],
            'document_number' => [
                'nullable',
                'string',
                'max:25',
                Rule::unique(Supplier::class, 'document_number')
                    ->ignore($supplierId)
                    ->where(fn ($q) => $q->where('document_type', $docType)->whereNotNull('document_number')->where('document_number', '!=', '')),
            ],
            'name' => ['required', 'string', 'max:255'],
            'trade_name' => ['nullable', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string', 'max:255'],
            'contact_name' => ['nullable', 'string', 'max:150'],
            'payment_terms_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'is_active' => ['nullable', 'boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'La razón social o nombre del proveedor es obligatorio.',
            'document_number.unique' => 'Ya existe otro proveedor registrado con ese tipo y número de documento.',
        ];
    }
}
