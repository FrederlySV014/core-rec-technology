<?php

namespace App\Modules\Companies\Http\Requests;

use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Rules\ValidPhoneNumber;
use App\Modules\Companies\Support\InputSanitizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class SaveCompanyLocationRequest extends FormRequest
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
            'name',
            'address',
            'reference',
            'state_region',
            'city_province',
            'district',
            'postal_code',
            'manager_name',
            'opening_hours',
        ];

        foreach ($textFields as $field) {
            if ($this->has($field) && is_string($this->input($field))) {
                $cleaned = InputSanitizer::cleanText($this->input($field));
                $merges[$field] = in_array($field, ['name', 'address'], true) ? ($cleaned ?? '') : $cleaned;
            }
        }

        foreach (['code', 'sunat_establishment_code'] as $codeField) {
            if ($this->has($codeField) && is_string($this->input($codeField))) {
                $cleaned = InputSanitizer::cleanText($this->input($codeField));
                $merges[$codeField] = $cleaned !== null ? strtoupper($cleaned) : null;
            }
        }

        if ($this->has('ubigeo') && is_string($this->input('ubigeo'))) {
            $merges['ubigeo'] = InputSanitizer::cleanDigits($this->input('ubigeo'));
        }

        if ($this->has('phone') && is_string($this->input('phone'))) {
            $merges['phone'] = InputSanitizer::cleanPhone($this->input('phone'));
        }

        if ($this->has('email') && is_string($this->input('email'))) {
            $merges['email'] = InputSanitizer::cleanEmail($this->input('email'));
        }

        if ($this->has('manager_user_id')) {
            $rawManagerId = $this->input('manager_user_id');
            $merges['manager_user_id'] = ($rawManagerId === '' || $rawManagerId === null || (string) $rawManagerId === '0')
                ? null
                : (is_numeric($rawManagerId) ? (int) $rawManagerId : $rawManagerId);
        }

        foreach (['latitude', 'longitude'] as $coordField) {
            if ($this->has($coordField)) {
                $rawCoord = $this->input($coordField);
                $merges[$coordField] = ($rawCoord === '' || $rawCoord === null) ? null : $rawCoord;
            }
        }

        foreach (['is_primary', 'is_active'] as $boolField) {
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
            'name' => ['required', 'string', 'max:120'],
            'code' => ['nullable', 'string', 'max:30'],
            'sunat_establishment_code' => ['nullable', 'string', 'max:10', 'regex:/^[A-Za-z0-9\-]+$/'],
            'is_primary' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
            'address' => ['required', 'string', 'max:300'],
            'reference' => ['nullable', 'string', 'max:255'],
            'ubigeo' => ['nullable', 'string', 'max:12'],
            'state_region' => ['nullable', 'string', 'max:100'],
            'city_province' => ['nullable', 'string', 'max:100'],
            'district' => ['nullable', 'string', 'max:100'],
            'postal_code' => ['nullable', 'string', 'max:20'],
            'phone' => ['nullable', 'string', 'max:50', new ValidPhoneNumber($countryCode)],
            'email' => ['nullable', 'email', 'max:180'],
            'manager_user_id' => ['nullable', 'integer'],
            'manager_name' => ['nullable', 'string', 'max:150'],
            'opening_hours' => ['nullable', 'string', 'max:255'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
        ];
    }

    /**
     * Configure the validator instance.
     */
    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v): void {
            $lat = $this->input('latitude');
            $lng = $this->input('longitude');

            if (($lat !== null && $lng === null) || ($lat === null && $lng !== null)) {
                $v->errors()->add('latitude', 'Debe indicar tanto la latitud como la longitud si fija coordenadas en el mapa.');
            }
        });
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
