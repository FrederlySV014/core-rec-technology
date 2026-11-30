<?php

namespace App\Modules\Companies\Http\Requests;

use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Rules\ValidPhoneNumber;
use App\Modules\Companies\Support\InputSanitizer;
use Illuminate\Foundation\Http\FormRequest;

class UpdateCompanyProfileRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Prepare inputs for validation.
     */
    protected function prepareForValidation(): void
    {
        $merges = [];

        $textFields = [
            'trade_name',
            'economic_activity',
            'fiscal_address',
            'state_region',
            'city_province',
            'district',
            'postal_code',
        ];

        foreach ($textFields as $field) {
            if ($this->has($field) && is_string($this->input($field))) {
                $merges[$field] = InputSanitizer::cleanText($this->input($field));
            }
        }

        if ($this->has('ubigeo') && is_string($this->input('ubigeo'))) {
            $merges['ubigeo'] = InputSanitizer::cleanDigits($this->input('ubigeo'));
        }

        if ($this->has('contact_email') && is_string($this->input('contact_email'))) {
            $merges['contact_email'] = InputSanitizer::cleanEmail($this->input('contact_email')) ?? '';
        }

        if ($this->has('contact_phone') && is_string($this->input('contact_phone'))) {
            $merges['contact_phone'] = InputSanitizer::cleanPhone($this->input('contact_phone'));
        }

        if ($this->has('website_url') && is_string($this->input('website_url'))) {
            $merges['website_url'] = InputSanitizer::cleanUrl($this->input('website_url'));
        }

        foreach (['remove_logo', 'remove_cover_image'] as $boolField) {
            if ($this->has($boolField)) {
                $merges[$boolField] = filter_var($this->input($boolField), FILTER_VALIDATE_BOOLEAN);
            }
        }

        $this->merge($merges);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $countryCode = $this->resolveCompanyCountryCode();

        return [
            'trade_name' => ['nullable', 'string', 'max:180'],
            'contact_email' => ['required', 'email', 'max:180'],
            'contact_phone' => ['nullable', 'string', 'max:50', new ValidPhoneNumber($countryCode)],
            'website_url' => ['nullable', 'url', 'max:255'],
            'economic_activity' => ['nullable', 'string', 'max:255'],
            'fiscal_address' => ['nullable', 'string', 'max:300'],
            'ubigeo' => ['nullable', 'string', 'max:12'],
            'state_region' => ['nullable', 'string', 'max:100'],
            'city_province' => ['nullable', 'string', 'max:100'],
            'district' => ['nullable', 'string', 'max:100'],
            'postal_code' => ['nullable', 'string', 'max:20'],
            'logo' => ['nullable', 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048'],
            'cover_image' => ['nullable', 'image', 'mimes:png,jpg,jpeg,webp', 'max:4096'],
            'remove_logo' => ['nullable', 'boolean'],
            'remove_cover_image' => ['nullable', 'boolean'],
        ];
    }

    /**
     * Resolve the company's country code from context or route binding.
     */
    protected function resolveCompanyCountryCode(): string
    {
        /** @var CompanyContext|null $context */
        $context = $this->attributes->get('company_context');
        if ($context instanceof CompanyContext) {
            return $context->company->country_code;
        }

        $routeCompany = $this->route('company');
        if ($routeCompany instanceof Company) {
            return $routeCompany->country_code;
        }

        return 'PE';
    }
}
