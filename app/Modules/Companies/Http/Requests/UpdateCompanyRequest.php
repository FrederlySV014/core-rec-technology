<?php

namespace App\Modules\Companies\Http\Requests;

use App\Modules\Companies\Http\Requests\Concerns\InteractsWithCompanyPayload;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Rules\ValidTaxId;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Identity\Enums\MembershipStatus;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class UpdateCompanyRequest extends FormRequest
{
    use InteractsWithCompanyPayload;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merges = $this->sanitizeCommonCompanyInputs();

        if ($this->has('slug') && is_string($this->slug)) {
            $merges['slug'] = Str::slug($this->slug);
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
        $companyParam = $this->route('company');
        $company = $companyParam instanceof Company ? $companyParam : null;
        $companyId = $company?->id;

        $countryCode = (string) $this->input('country_code', $company->country_code ?? 'PE');
        $taxIdType = (string) $this->input('tax_id_type', $company->tax_id_type ?? 'RUC');
        $allowedTaxIdTypes = CountryFiscalRegistry::taxIdTypesForCountry($countryCode);
        $canEditFiscal = $company?->canEditFiscalIdentity() ?? false;

        return array_merge($this->commonLegalAndContactRules($countryCode), [
            'country_code' => [
                'required',
                'string',
                'size:2',
                Rule::in(CountryFiscalRegistry::countryCodes()),
                function (string $attribute, mixed $value, Closure $fail) use ($company, $canEditFiscal): void {
                    if ($company !== null && ! $canEditFiscal && strtoupper((string) $value) !== strtoupper($company->country_code)) {
                        $fail('El país fiscal está protegido. Utilice la Corrección Fiscal Extraordinaria (Superadministrador) si requiere modificarlo.');
                    }
                },
            ],
            'tax_id_type' => [
                'required',
                'string',
                'max:10',
                Rule::in($allowedTaxIdTypes),
                function (string $attribute, mixed $value, Closure $fail) use ($company, $canEditFiscal): void {
                    if ($company !== null && ! $canEditFiscal && strtoupper((string) $value) !== strtoupper($company->tax_id_type)) {
                        $fail('El tipo de documento fiscal está protegido. Utilice la Corrección Fiscal Extraordinaria (Superadministrador).');
                    }
                },
            ],
            'tax_id' => [
                'required',
                'string',
                'max:20',
                new ValidTaxId($countryCode, $taxIdType),
                Rule::unique(Company::class, 'tax_id')
                    ->ignore($companyId)
                    ->where(fn ($q) => $q->where('country_code', $countryCode)->where('tax_id_type', $taxIdType)),
                function (string $attribute, mixed $value, Closure $fail) use ($company, $canEditFiscal): void {
                    if ($company !== null && ! $canEditFiscal && (string) $value !== $company->tax_id) {
                        $fail('La identidad fiscal está protegida (empresa activa, aprovisionada o con facturas B2B). Use la Corrección Fiscal Extraordinaria.');
                    }
                },
            ],
            'slug' => [
                'sometimes',
                'string',
                'max:100',
                function (string $attribute, mixed $value, Closure $fail) use ($company): void {
                    if ($company !== null && is_string($value) && $value !== '' && $value !== $company->slug) {
                        $fail('El identificador de ruta (slug) es estrictamente inmutable después del registro de la empresa.');
                    }
                },
            ],
            'owner_email' => [
                'nullable',
                'required_with:owner_name',
                'string',
                'email:rfc',
                'max:255',
                function (string $attribute, mixed $value, Closure $fail) use ($company): void {
                    if ($company === null || ! is_string($value) || trim($value) === '') {
                        return;
                    }

                    $hasActiveOwner = $company->memberships()
                        ->where('is_owner', true)
                        ->where('status', MembershipStatus::Active)
                        ->exists();

                    if ($hasActiveOwner) {
                        $fail('La empresa ya cuenta con un titular activo. Para cambiarlo utilice la transferencia de titularidad.');
                    }
                },
            ],
        ]);
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return array_merge($this->commonValidationMessages(), [
            'tax_id.unique' => 'Ya existe otra empresa registrada con esta identificación fiscal.',
        ]);
    }
}
