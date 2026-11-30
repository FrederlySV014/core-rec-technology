<?php

namespace App\Modules\Companies\Http\Requests;

use App\Models\User;
use App\Modules\Access\Services\PlatformAuthorizationService;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Rules\ValidTaxId;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Companies\Support\InputSanitizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CorrectCompanyFiscalIdentityRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();
        if (! $user instanceof User) {
            return false;
        }

        return app(PlatformAuthorizationService::class)->isSuperAdmin($user);
    }

    protected function prepareForValidation(): void
    {
        $merges = [];

        if ($this->has('country_code') && is_string($this->country_code)) {
            $merges['country_code'] = strtoupper(InputSanitizer::cleanText($this->country_code) ?? '');
        }

        if ($this->has('tax_id_type') && is_string($this->tax_id_type)) {
            $merges['tax_id_type'] = strtoupper(InputSanitizer::cleanText($this->tax_id_type) ?? '');
        }

        if ($this->has('tax_id') && is_string($this->tax_id)) {
            $merges['tax_id'] = InputSanitizer::cleanTaxId($this->tax_id);
        }

        if ($this->has('confirm_slug') && is_string($this->confirm_slug)) {
            $merges['confirm_slug'] = strtolower(trim(strip_tags($this->confirm_slug)));
        }

        if ($this->has('reason') && is_string($this->reason)) {
            $merges['reason'] = InputSanitizer::cleanText($this->reason) ?? '';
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

        return [
            'country_code' => ['required', 'string', 'size:2', Rule::in(CountryFiscalRegistry::countryCodes())],
            'tax_id_type' => ['required', 'string', 'max:10', Rule::in($allowedTaxIdTypes)],
            'tax_id' => [
                'required',
                'string',
                'max:20',
                new ValidTaxId($countryCode, $taxIdType),
                Rule::unique(Company::class, 'tax_id')
                    ->ignore($companyId)
                    ->where(fn ($q) => $q->where('country_code', $countryCode)->where('tax_id_type', $taxIdType)),
            ],
            'confirm_slug' => [
                'required',
                'string',
                function (string $attribute, mixed $value, \Closure $fail) use ($company): void {
                    if ($company === null || $value !== $company->slug) {
                        $fail('Debe escribir exactamente el slug de la empresa para confirmar la corrección fiscal extraordinaria.');
                    }
                },
            ],
            'reason' => ['required', 'string', 'min:10', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'country_code.in' => 'El país seleccionado no pertenece al catálogo fiscal soportado.',
            'tax_id_type.in' => 'El tipo de documento fiscal no es válido para el país seleccionado.',
            'tax_id.unique' => 'Ya existe otra empresa registrada con esta identificación fiscal.',
            'reason.required' => 'Debe indicar el sustento o motivo auditado de la corrección fiscal.',
            'reason.min' => 'El motivo de la corrección fiscal debe tener al menos 10 caracteres.',
        ];
    }
}
