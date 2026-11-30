<?php

namespace App\Modules\Companies\Http\Requests;

use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Http\Requests\Concerns\InteractsWithCompanyPayload;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Rules\ValidTaxId;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class StoreCompanyRequest extends FormRequest
{
    use InteractsWithCompanyPayload;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merges = $this->sanitizeCommonCompanyInputs();

        if ($this->has('slug') && is_string($this->slug) && trim($this->slug) !== '') {
            $merges['slug'] = Str::slug($this->slug);
        } elseif ($this->has('legal_name') && is_string($this->legal_name) && ! $this->filled('slug')) {
            $base = $this->filled('trade_name') && is_string($this->trade_name)
                ? $this->trade_name
                : $this->legal_name;
            $merges['slug'] = Str::slug($base);
        }

        if ($merges !== []) {
            $this->merge($merges);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $countryCode = (string) $this->input('country_code', 'PE');
        $taxIdType = (string) $this->input('tax_id_type', 'RUC');
        $allowedTaxIdTypes = CountryFiscalRegistry::taxIdTypesForCountry($countryCode);

        return array_merge($this->commonLegalAndContactRules($countryCode), [
            'country_code' => ['required', 'string', 'size:2', Rule::in(CountryFiscalRegistry::countryCodes())],
            'tax_id_type' => ['required', 'string', 'max:10', Rule::in($allowedTaxIdTypes)],
            'tax_id' => [
                'required',
                'string',
                'max:20',
                new ValidTaxId($countryCode, $taxIdType),
                Rule::unique(Company::class, 'tax_id')
                    ->where(fn ($q) => $q->where('country_code', $countryCode)->where('tax_id_type', $taxIdType)),
            ],
            'slug' => [
                'required',
                'string',
                'min:2',
                'max:100',
                'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/',
                Rule::notIn(CountryFiscalRegistry::RESERVED_SLUGS),
                Rule::unique(Company::class, 'slug'),
            ],
            'administrative_status' => [
                'nullable',
                'string',
                Rule::in([CompanyStatus::Active->value, CompanyStatus::Pending->value]),
            ],
        ]);
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return array_merge($this->commonValidationMessages(), [
            'tax_id.unique' => 'Ya existe una empresa registrada con esta identificación fiscal (país, tipo y número de documento).',
            'slug.unique' => 'El identificador de ruta (slug) ya está siendo utilizado por otra empresa.',
            'slug.not_in' => 'El identificador de ruta (slug) utiliza una palabra reservada del sistema.',
            'slug.regex' => 'El identificador (slug) solo puede contener letras minúsculas, números y guiones.',
        ]);
    }
}
