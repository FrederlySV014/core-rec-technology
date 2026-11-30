<?php

namespace App\Modules\Sales\Http\Requests;

use App\Modules\Sales\Enums\DocumentType;
use App\Modules\Sales\Models\Customer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCustomerRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Normalize customer inputs before validation.
     */
    protected function prepareForValidation(): void
    {
        $nullableFields = ['document_number', 'trade_name', 'email', 'phone', 'address'];
        foreach ($nullableFields as $field) {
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
     * Get the validation rules that apply to the request.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $customerParam = $this->route('customer');
        $customerId = $customerParam instanceof Customer ? $customerParam->id : (int) $customerParam;
        $docType = (string) ($this->input('document_type') ?: DocumentType::Dni->value);

        return [
            'document_type' => ['required', Rule::enum(DocumentType::class)],
            'document_number' => [
                'nullable',
                'string',
                'max:25',
                Rule::unique(Customer::class, 'document_number')
                    ->ignore($customerId)
                    ->where(fn ($q) => $q->where('document_type', $docType)->whereNotNull('document_number')->where('document_number', '!=', '')),
            ],
            'name' => ['required', 'string', 'max:255'],
            'trade_name' => ['nullable', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string', 'max:255'],
            'is_active' => ['nullable', 'boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'La razón social o nombre completo del cliente es obligatorio.',
            'document_number.unique' => 'Ya existe otro cliente registrado con ese tipo y número de documento.',
            'email.email' => 'El correo electrónico ingresado no tiene un formato válido.',
        ];
    }
}
