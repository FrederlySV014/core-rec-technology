<?php

namespace App\Modules\Licensing\Http\Requests;

use App\Modules\Companies\Support\InputSanitizer;
use App\Modules\Licensing\Models\PlatformInvoice;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StorePlatformInvoiceRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Sanitize and normalize extraordinary charge inputs before validation.
     */
    protected function prepareForValidation(): void
    {
        $merges = [];

        if ($this->has('invoice_number')) {
            $rawNumber = $this->input('invoice_number');
            if (is_string($rawNumber)) {
                $cleanedNumber = strtoupper(preg_replace('/\s+/', '', strip_tags(trim($rawNumber))) ?? '');
                $merges['invoice_number'] = $cleanedNumber !== '' ? $cleanedNumber : null;
            }
        }

        if ($this->has('extraordinary_category') && is_string($this->input('extraordinary_category'))) {
            $cleanedCat = InputSanitizer::cleanText($this->input('extraordinary_category'));
            $merges['extraordinary_category'] = $cleanedCat !== null ? strtolower($cleanedCat) : '';
        }

        if ($this->has('concept') && is_string($this->input('concept'))) {
            $cleanedConcept = InputSanitizer::cleanText($this->input('concept'));
            $merges['concept'] = $cleanedConcept ?? '';
        }

        if ($this->has('currency_code') && is_string($this->input('currency_code'))) {
            $cleanedCurrency = InputSanitizer::cleanText($this->input('currency_code'));
            $merges['currency_code'] = $cleanedCurrency !== null ? strtoupper($cleanedCurrency) : null;
        }

        if ($this->has('notes') && is_string($this->input('notes'))) {
            $merges['notes'] = InputSanitizer::cleanMultiline($this->input('notes'));
        }

        foreach (['license_id', 'issued_at', 'due_at'] as $nullableField) {
            if ($this->has($nullableField) && $this->input($nullableField) === '') {
                $merges[$nullableField] = null;
            }
        }

        if ($this->has('include_igv')) {
            $merges['include_igv'] = filter_var($this->input('include_igv'), FILTER_VALIDATE_BOOLEAN);
        }

        if ($merges !== []) {
            $this->merge($merges);
        }
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $companyId = (int) $this->input('company_id');

        return [
            'company_id' => ['required', 'integer', Rule::exists('central.companies', 'id')->whereNull('deleted_at')],
            'license_id' => [
                'nullable',
                'integer',
                Rule::exists('central.licenses', 'id')->where(fn ($query) => $query->where('company_id', $companyId)),
            ],
            'invoice_number' => [
                'nullable',
                'string',
                'min:3',
                'max:50',
                'regex:/^[A-Z0-9][A-Z0-9\-]{2,49}$/',
                Rule::unique('central.platform_invoices', 'invoice_number'),
            ],
            'extraordinary_category' => [
                'required',
                'string',
                Rule::in(array_keys(PlatformInvoice::EXTRAORDINARY_CATEGORIES)),
            ],
            'concept' => ['required', 'string', 'min:3', 'max:200', 'regex:/(?=.*[\p{L}\p{N}])/u'],
            'currency_code' => ['nullable', 'string', Rule::in(['PEN', 'USD'])],
            'total_amount' => ['required', 'numeric', 'gt:0', 'max:9999999'],
            'include_igv' => ['nullable', 'boolean'],
            'issued_at' => ['nullable', 'date'],
            'due_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /**
     * Configure cross-field validation rules.
     *
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->hasAny(['issued_at', 'due_at'])) {
                    return;
                }

                if ($this->filled('due_at')) {
                    $effectiveIssuedAt = $this->filled('issued_at')
                        ? Carbon::parse((string) $this->input('issued_at'))->startOfDay()
                        : Carbon::now()->startOfDay();

                    $dueAt = Carbon::parse((string) $this->input('due_at'))->startOfDay();

                    if ($dueAt->lessThan($effectiveIssuedAt)) {
                        $validator->errors()->add(
                            'due_at',
                            'La fecha de vencimiento debe ser igual o posterior a la fecha de emisión.'
                        );
                    }
                }
            },
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'company_id.required' => 'Debe seleccionar la empresa cliente a facturar.',
            'company_id.exists' => 'La empresa cliente seleccionada no existe o fue eliminada.',
            'license_id.exists' => 'La licencia seleccionada no existe o no pertenece a la empresa cliente indicada.',
            'invoice_number.min' => 'El número de comprobante debe tener al menos 3 caracteres.',
            'invoice_number.max' => 'El número de comprobante no puede superar los 50 caracteres.',
            'invoice_number.regex' => 'El número de comprobante solo admite letras, números y guiones.',
            'invoice_number.unique' => 'Ya existe un comprobante registrado con ese número.',
            'extraordinary_category.required' => 'Debe indicar la categoría del cargo extraordinario.',
            'extraordinary_category.in' => 'La categoría de cargo extraordinario seleccionada no es válida.',
            'concept.required' => 'El concepto de facturación es obligatorio.',
            'concept.min' => 'El concepto debe tener al menos 3 caracteres.',
            'concept.max' => 'El concepto no puede superar los 200 caracteres.',
            'concept.regex' => 'El concepto debe contener caracteres alfanuméricos válidos.',
            'currency_code.in' => 'La moneda del comprobante debe ser PEN o USD.',
            'total_amount.required' => 'El importe total del comprobante es obligatorio.',
            'total_amount.numeric' => 'El importe total debe ser un monto numérico válido.',
            'total_amount.gt' => 'El importe total del comprobante debe ser mayor a 0.',
            'total_amount.max' => 'El importe total excede el límite permitido.',
            'issued_at.date' => 'La fecha de emisión no tiene un formato válido.',
            'due_at.date' => 'La fecha de vencimiento no tiene un formato válido.',
            'notes.max' => 'Las notas no pueden superar los 1,000 caracteres.',
        ];
    }
}
