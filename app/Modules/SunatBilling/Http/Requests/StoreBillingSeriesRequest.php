<?php

namespace App\Modules\SunatBilling\Http\Requests;

use App\Modules\SunatBilling\Enums\ElectronicDocumentType;
use App\Modules\SunatBilling\Models\BillingSeries;
use App\Modules\SunatBilling\Support\SunatCatalogs;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreBillingSeriesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('series')) {
            $this->merge([
                'series' => strtoupper(trim((string) $this->input('series'))),
            ]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'document_type' => ['required', Rule::enum(ElectronicDocumentType::class)],
            'series' => [
                'required',
                'string',
                'size:4',
                'alpha_num',
                Rule::unique(BillingSeries::class, 'series'),
                function (string $attribute, mixed $value, \Closure $fail): void {
                    $type = ElectronicDocumentType::tryFrom((string) $this->input('document_type'));
                    if ($type && ! SunatCatalogs::isValidSeriesForType($type, (string) $value)) {
                        $expected = match ($type) {
                            ElectronicDocumentType::Invoice => 'con "F" (ej. F001)',
                            ElectronicDocumentType::Receipt => 'con "B" (ej. B001)',
                            ElectronicDocumentType::CreditNote,
                            ElectronicDocumentType::DebitNote => 'con "F" o "B" según el comprobante origen (ej. FC01, BC01)',
                        };
                        $fail("Según normativa SUNAT, las series para {$type->label()} deben iniciar {$expected}.");
                    }
                },
            ],
            'current_correlative' => ['nullable', 'integer', 'min:0'],
            'is_default' => ['nullable', 'boolean'],
        ];
    }
}
