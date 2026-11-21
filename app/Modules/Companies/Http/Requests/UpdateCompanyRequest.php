<?php

namespace App\Modules\Companies\Http\Requests;

use App\Modules\Companies\Models\Company;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class UpdateCompanyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merges = [];

        if ($this->has('legal_name') && is_string($this->legal_name)) {
            $merges['legal_name'] = trim($this->legal_name);
        }

        if ($this->has('trade_name') && is_string($this->trade_name)) {
            $trimmedTrade = trim($this->trade_name);
            $merges['trade_name'] = $trimmedTrade !== '' ? $trimmedTrade : null;
        }

        if ($this->has('country_code') && is_string($this->country_code)) {
            $merges['country_code'] = strtoupper(trim($this->country_code));
        }

        if ($this->has('tax_id_type') && is_string($this->tax_id_type)) {
            $merges['tax_id_type'] = strtoupper(trim($this->tax_id_type));
        }

        if ($this->has('tax_id') && is_string($this->tax_id)) {
            $merges['tax_id'] = trim($this->tax_id);
        }

        if ($this->has('slug') && is_string($this->slug)) {
            $merges['slug'] = Str::slug($this->slug);
        }

        if ($this->has('contact_email') && is_string($this->contact_email)) {
            $merges['contact_email'] = strtolower(trim($this->contact_email));
        }

        if ($this->has('owner_email') && is_string($this->owner_email)) {
            $trimmedOwnerEmail = strtolower(trim($this->owner_email));
            $merges['owner_email'] = $trimmedOwnerEmail !== '' ? $trimmedOwnerEmail : null;
        }

        if (! empty($merges)) {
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

        return [
            'legal_name' => ['required', 'string', 'max:200'],
            'trade_name' => ['nullable', 'string', 'max:200'],
            'country_code' => ['required', 'string', 'size:2'],
            'tax_id_type' => ['required', 'string', 'max:10'],
            'tax_id' => [
                'required',
                'string',
                'max:20',
                Rule::unique(Company::class, 'tax_id')
                    ->ignore($companyId)
                    ->where(fn ($q) => $q->where('country_code', $countryCode)->where('tax_id_type', $taxIdType)),
            ],
            'slug' => [
                'required',
                'string',
                'max:100',
                'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/',
                Rule::unique(Company::class, 'slug')->ignore($companyId),
            ],
            'contact_email' => ['required', 'string', 'email', 'max:255'],
            'contact_phone' => ['nullable', 'string', 'max:50'],
            'owner_email' => ['nullable', 'string', 'email', 'max:255'],
            'owner_name' => ['nullable', 'string', 'max:255'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'tax_id.unique' => 'Ya existe otra empresa registrada con esta identificación fiscal.',
            'slug.unique' => 'El identificador de ruta (slug) ya está siendo utilizado por otra empresa.',
            'slug.regex' => 'El identificador (slug) solo puede contener letras minúsculas, números y guiones.',
        ];
    }
}
