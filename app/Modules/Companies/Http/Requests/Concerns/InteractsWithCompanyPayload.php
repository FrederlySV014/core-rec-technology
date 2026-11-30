<?php

namespace App\Modules\Companies\Http\Requests\Concerns;

use App\Modules\Companies\Rules\ValidPhoneNumber;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Companies\Support\InputSanitizer;
use Closure;
use Illuminate\Validation\Rule;

trait InteractsWithCompanyPayload
{
    /**
     * Sanitize common company attributes before validation.
     *
     * @return array<string, mixed>
     */
    protected function sanitizeCommonCompanyInputs(): array
    {
        $merges = [];

        $textFields = [
            'legal_name',
            'trade_name',
            'fiscal_address',
            'state_region',
            'city_province',
            'district',
            'postal_code',
            'legal_rep_name',
            'legal_rep_position',
            'economic_activity',
            'owner_name',
        ];

        foreach ($textFields as $field) {
            if ($this->has($field) && is_string($this->input($field))) {
                $cleaned = InputSanitizer::cleanText($this->input($field));
                $merges[$field] = $field === 'legal_name' ? ($cleaned ?? '') : $cleaned;
            }
        }

        if ($this->has('notes') && is_string($this->input('notes'))) {
            $merges['notes'] = InputSanitizer::cleanMultiline($this->input('notes'));
        }

        if ($this->has('country_code') && is_string($this->input('country_code'))) {
            $merges['country_code'] = strtoupper(InputSanitizer::cleanText($this->input('country_code')) ?? '');
        }

        if ($this->has('tax_id_type') && is_string($this->input('tax_id_type'))) {
            $merges['tax_id_type'] = strtoupper(InputSanitizer::cleanText($this->input('tax_id_type')) ?? '');
        }

        if ($this->has('tax_id') && is_string($this->input('tax_id'))) {
            $merges['tax_id'] = InputSanitizer::cleanTaxId($this->input('tax_id'));
        }

        $upperCodeFields = ['legal_entity_type', 'tax_regime', 'tax_status', 'tax_condition', 'legal_rep_doc_type'];
        foreach ($upperCodeFields as $field) {
            if ($this->has($field) && is_string($this->input($field))) {
                $cleaned = InputSanitizer::cleanText($this->input($field));
                $merges[$field] = $cleaned !== null ? strtoupper($cleaned) : null;
            }
        }

        if ($this->has('ubigeo') && is_string($this->input('ubigeo'))) {
            $merges['ubigeo'] = InputSanitizer::cleanDigits($this->input('ubigeo'));
        }

        if ($this->has('legal_rep_doc_number') && is_string($this->input('legal_rep_doc_number'))) {
            $cleanedDoc = InputSanitizer::cleanTaxId($this->input('legal_rep_doc_number'));
            $merges['legal_rep_doc_number'] = $cleanedDoc !== '' ? $cleanedDoc : null;
        }

        if ($this->has('contact_email') && is_string($this->input('contact_email'))) {
            $merges['contact_email'] = InputSanitizer::cleanEmail($this->input('contact_email')) ?? '';
        }

        if ($this->has('owner_email') && is_string($this->input('owner_email'))) {
            $merges['owner_email'] = InputSanitizer::cleanEmail($this->input('owner_email'));
        }

        if ($this->has('contact_phone') && is_string($this->input('contact_phone'))) {
            $merges['contact_phone'] = InputSanitizer::cleanPhone($this->input('contact_phone'));
        }

        if ($this->has('website_url') && is_string($this->input('website_url'))) {
            $merges['website_url'] = InputSanitizer::cleanUrl($this->input('website_url'));
        }

        foreach (['remove_logo', 'remove_cover_image', 'remove_legal_rep_photo', 'locations_present'] as $boolField) {
            if ($this->has($boolField)) {
                $merges[$boolField] = filter_var($this->input($boolField), FILTER_VALIDATE_BOOLEAN);
            }
        }

        if ($this->has('locations') && is_array($this->input('locations'))) {
            $cleanedLocations = [];
            $hasPrimary = false;

            foreach ($this->input('locations') as $rawLoc) {
                if (! is_array($rawLoc)) {
                    continue;
                }

                $isPrimary = filter_var($rawLoc['is_primary'] ?? false, FILTER_VALIDATE_BOOLEAN);
                if ($isPrimary) {
                    $hasPrimary = true;
                }

                $rawId = $rawLoc['id'] ?? null;
                $rawLat = $rawLoc['latitude'] ?? null;
                $rawLng = $rawLoc['longitude'] ?? null;
                $rawCode = isset($rawLoc['code']) && is_string($rawLoc['code']) ? InputSanitizer::cleanText($rawLoc['code']) : null;
                $rawUbigeo = isset($rawLoc['ubigeo']) && is_string($rawLoc['ubigeo']) ? InputSanitizer::cleanDigits($rawLoc['ubigeo']) : null;

                $cleanedLocations[] = [
                    'id' => is_numeric($rawId) ? (int) $rawId : null,
                    'name' => isset($rawLoc['name']) && is_string($rawLoc['name']) ? (InputSanitizer::cleanText($rawLoc['name']) ?? '') : '',
                    'code' => $rawCode !== null ? strtoupper($rawCode) : null,
                    'is_primary' => $isPrimary,
                    'address' => isset($rawLoc['address']) && is_string($rawLoc['address']) ? (InputSanitizer::cleanText($rawLoc['address']) ?? '') : '',
                    'reference' => isset($rawLoc['reference']) && is_string($rawLoc['reference']) ? InputSanitizer::cleanText($rawLoc['reference']) : null,
                    'ubigeo' => $rawUbigeo !== '' ? $rawUbigeo : null,
                    'state_region' => isset($rawLoc['state_region']) && is_string($rawLoc['state_region']) ? InputSanitizer::cleanText($rawLoc['state_region']) : null,
                    'city_province' => isset($rawLoc['city_province']) && is_string($rawLoc['city_province']) ? InputSanitizer::cleanText($rawLoc['city_province']) : null,
                    'district' => isset($rawLoc['district']) && is_string($rawLoc['district']) ? InputSanitizer::cleanText($rawLoc['district']) : null,
                    'postal_code' => isset($rawLoc['postal_code']) && is_string($rawLoc['postal_code']) ? InputSanitizer::cleanText($rawLoc['postal_code']) : null,
                    'phone' => isset($rawLoc['phone']) && is_string($rawLoc['phone']) ? InputSanitizer::cleanPhone($rawLoc['phone']) : null,
                    'latitude' => ($rawLat !== '' && $rawLat !== null) ? $rawLat : null,
                    'longitude' => ($rawLng !== '' && $rawLng !== null) ? $rawLng : null,
                    'is_active' => array_key_exists('is_active', $rawLoc)
                        ? filter_var($rawLoc['is_active'], FILTER_VALIDATE_BOOLEAN)
                        : true,
                ];
            }

            if ($cleanedLocations !== [] && ! $hasPrimary) {
                $cleanedLocations[0]['is_primary'] = true;
            }

            $merges['locations'] = $cleanedLocations;
        }

        return $merges;
    }

    /**
     * Shared validation rules for legal, fiscal, territorial, and representative fields.
     *
     * @return array<string, mixed>
     */
    protected function commonLegalAndContactRules(string $countryCode): array
    {
        $allowedRegimes = CountryFiscalRegistry::taxRegimeCodesForCountry($countryCode);
        $allowedEntityTypes = array_column(CountryFiscalRegistry::LEGAL_ENTITY_TYPES, 'code');
        $allowedTaxStatuses = array_column(CountryFiscalRegistry::TAX_STATUSES, 'code');
        $allowedTaxConditions = array_column(CountryFiscalRegistry::TAX_CONDITIONS, 'code');
        $allowedRepDocTypes = array_column(CountryFiscalRegistry::REP_DOC_TYPES, 'code');
        $repDocType = strtoupper((string) $this->input('legal_rep_doc_type', ''));

        $ubigeoRules = ['nullable', 'string', 'max:12'];
        $postalCodeRules = ['nullable', 'string'];
        if (strtoupper($countryCode) === 'PE') {
            $ubigeoRules[] = 'regex:/^\d{6}$/';
            $postalCodeRules[] = 'regex:/^\d{5}$/';
        } else {
            $ubigeoRules[] = 'regex:/^[A-Za-z0-9\-]{2,12}$/';
            $postalCodeRules[] = 'max:12';
            $postalCodeRules[] = 'regex:/^[A-Za-z0-9\-\s]{3,12}$/';
        }

        $repDocNumberRules = ['nullable', 'required_with:legal_rep_doc_type', 'string', 'max:20'];
        $repDocRegex = match ($repDocType) {
            'DNI' => 'regex:/^\d{8}$/',
            'CE' => 'regex:/^\d{9,12}$/',
            'PASAPORTE' => 'regex:/^[A-Z0-9]{6,12}$/',
            'CEDULA' => 'regex:/^\d{6,15}$/',
            default => 'regex:/^[A-Z0-9\-]{4,20}$/',
        };
        $repDocNumberRules[] = $repDocRegex;

        $territorialNameRules = ['nullable', 'string', 'min:2', 'max:100', 'regex:/^(?=.*\p{L})[\p{L}\p{N}\s.\'\-]{2,100}$/u'];
        $personNameRules = ['nullable', 'string', 'min:2', 'max:200', 'regex:/^(?=.*\p{L})[\p{L}\s.\'\-]{2,200}$/u'];

        return [
            'legal_name' => ['required', 'string', 'min:2', 'max:200', 'regex:/(?=.*[\p{L}\p{N}])/u'],
            'trade_name' => ['nullable', 'string', 'min:2', 'max:200', 'regex:/(?=.*[\p{L}\p{N}])/u'],
            'legal_entity_type' => ['nullable', 'string', 'max:40', Rule::in($allowedEntityTypes)],
            'tax_regime' => ['nullable', 'string', 'max:40', Rule::in($allowedRegimes)],
            'tax_status' => ['nullable', 'string', 'max:30', Rule::in($allowedTaxStatuses)],
            'tax_condition' => ['nullable', 'string', 'max:30', Rule::in($allowedTaxConditions)],
            'fiscal_address' => ['nullable', 'string', 'min:5', 'max:300', 'regex:/(?=.*[\p{L}\p{N}])/u'],
            'ubigeo' => $ubigeoRules,
            'state_region' => $territorialNameRules,
            'city_province' => $territorialNameRules,
            'district' => $territorialNameRules,
            'postal_code' => $postalCodeRules,
            'legal_rep_doc_type' => ['nullable', 'required_with:legal_rep_doc_number', 'string', 'max:20', Rule::in($allowedRepDocTypes)],
            'legal_rep_doc_number' => $repDocNumberRules,
            'legal_rep_name' => $personNameRules,
            'legal_rep_position' => ['nullable', 'string', 'min:2', 'max:100', 'regex:/^(?=.*\p{L})[\p{L}\s.,\/\-()]{2,100}$/u'],
            'economic_activity' => ['nullable', 'string', 'min:3', 'max:255', 'regex:/(?=.*\p{L})/u'],
            'website_url' => ['nullable', 'string', 'url:http,https', 'max:255'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'fiscal_metadata' => ['nullable', 'array'],
            'contact_email' => ['required', 'string', 'email:rfc', 'max:255'],
            'contact_phone' => ['nullable', 'string', 'max:50', new ValidPhoneNumber($countryCode)],
            'owner_email' => ['nullable', 'required_with:owner_name', 'string', 'email:rfc', 'max:255'],
            'owner_name' => ['nullable', 'string', 'min:2', 'max:255', 'regex:/^(?=.*\p{L})[\p{L}\s.\'\-]{2,255}$/u'],
            'logo' => ['nullable', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'cover_image' => ['nullable', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
            'legal_rep_photo' => ['nullable', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'remove_logo' => ['nullable', 'boolean'],
            'remove_cover_image' => ['nullable', 'boolean'],
            'remove_legal_rep_photo' => ['nullable', 'boolean'],
            'locations_present' => ['nullable', 'boolean'],
            'locations' => [
                'nullable',
                'array',
                'max:50',
                function (string $attribute, mixed $value, Closure $fail): void {
                    if (! is_array($value) || $value === []) {
                        return;
                    }

                    $primaryCount = 0;
                    $seenCodes = [];

                    foreach ($value as $item) {
                        if (! is_array($item)) {
                            continue;
                        }

                        if (filter_var($item['is_primary'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
                            $primaryCount++;
                        }

                        $code = strtoupper(trim((string) ($item['code'] ?? '')));
                        if ($code !== '') {
                            if (isset($seenCodes[$code])) {
                                $fail("El código de establecimiento [{$code}] está duplicado entre las sedes.");

                                return;
                            }
                            $seenCodes[$code] = true;
                        }
                    }

                    if ($primaryCount > 1) {
                        $fail('Solo puede designarse una Sede Principal por empresa.');
                    }
                },
            ],
            'locations.*.id' => ['nullable', 'integer'],
            'locations.*.name' => ['required', 'string', 'min:2', 'max:120', 'regex:/(?=.*[\p{L}\p{N}])/u'],
            'locations.*.code' => ['nullable', 'string', 'max:30', 'regex:/^[A-Za-z0-9\-_]+$/'],
            'locations.*.is_primary' => ['boolean'],
            'locations.*.address' => ['required', 'string', 'min:5', 'max:300', 'regex:/(?=.*[\p{L}\p{N}])/u'],
            'locations.*.reference' => ['nullable', 'string', 'min:2', 'max:255', 'regex:/(?=.*[\p{L}\p{N}])/u'],
            'locations.*.ubigeo' => $ubigeoRules,
            'locations.*.state_region' => $territorialNameRules,
            'locations.*.city_province' => $territorialNameRules,
            'locations.*.district' => $territorialNameRules,
            'locations.*.postal_code' => $postalCodeRules,
            'locations.*.phone' => ['nullable', 'string', 'max:50', new ValidPhoneNumber($countryCode)],
            'locations.*.latitude' => ['nullable', 'numeric', 'between:-90,90', 'required_with:locations.*.longitude'],
            'locations.*.longitude' => ['nullable', 'numeric', 'between:-180,180', 'required_with:locations.*.latitude'],
            'locations.*.is_active' => ['boolean'],
        ];
    }

    /**
     * Shared custom validation error messages.
     *
     * @return array<string, string>
     */
    protected function commonValidationMessages(): array
    {
        return [
            'country_code.in' => 'El país seleccionado no pertenece al catálogo fiscal soportado.',
            'tax_id_type.in' => 'El tipo de documento fiscal no es válido para el país seleccionado.',
            'legal_name.regex' => 'La razón social debe contener letras o números válidos.',
            'trade_name.min' => 'El nombre comercial debe tener al menos 2 caracteres.',
            'trade_name.regex' => 'El nombre comercial debe contener letras o números válidos.',
            'fiscal_address.min' => 'El domicilio fiscal debe tener al menos 5 caracteres.',
            'fiscal_address.regex' => 'El domicilio fiscal debe contener letras o números válidos.',
            'ubigeo.regex' => 'El Ubigeo para Perú debe tener exactamente 6 dígitos numéricos INEI (ej. 150101).',
            'state_region.regex' => 'El departamento/región debe contener letras válidas (no solo números ni símbolos).',
            'city_province.regex' => 'La provincia/ciudad debe contener letras válidas (no solo números ni símbolos).',
            'district.regex' => 'El distrito/localidad debe contener letras válidas (no solo números ni símbolos).',
            'postal_code.regex' => 'El código postal para Perú debe tener 5 dígitos numéricos (o 3–12 alfanuméricos en otros países).',
            'legal_rep_doc_type.required_with' => 'Debe seleccionar el tipo de documento del representante legal.',
            'legal_rep_doc_number.required_with' => 'Debe ingresar el número de documento del representante legal.',
            'legal_rep_doc_number.regex' => 'El número de documento del representante legal no cumple el formato o longitud del documento seleccionado.',
            'legal_rep_name.regex' => 'El nombre del representante legal solo admite letras y espacios (sin números ni símbolos).',
            'legal_rep_position.regex' => 'El cargo legal debe contener letras válidas y no incluir números.',
            'economic_activity.regex' => 'La actividad económica debe describir el giro del negocio con texto válido.',
            'website_url.url' => 'El sitio web debe ser una URL válida iniciando con http:// o https://.',
            'owner_email.required_with' => 'Debe indicar el correo electrónico del propietario cuando ingresa su nombre.',
            'owner_name.regex' => 'El nombre del propietario solo admite letras y espacios (sin números ni símbolos).',
            'logo.image' => 'El logo debe ser una imagen válida (PNG, JPG o WEBP).',
            'logo.mimes' => 'El logo solo acepta formatos PNG, JPG, JPEG o WEBP.',
            'logo.max' => 'El logo no debe superar los 2 MB.',
            'cover_image.image' => 'La imagen de la empresa debe ser válida (PNG, JPG o WEBP).',
            'cover_image.mimes' => 'La imagen de la empresa solo acepta formatos PNG, JPG, JPEG o WEBP.',
            'cover_image.max' => 'La imagen de la empresa no debe superar los 4 MB.',
            'legal_rep_photo.image' => 'La foto del representante debe ser una imagen válida (PNG, JPG o WEBP).',
            'legal_rep_photo.mimes' => 'La foto del representante solo acepta formatos PNG, JPG, JPEG o WEBP.',
            'legal_rep_photo.max' => 'La foto del representante no debe superar los 2 MB.',
            'locations.*.name.required' => 'El nombre de la sede es obligatorio.',
            'locations.*.name.regex' => 'El nombre de la sede debe contener letras o números válidos.',
            'locations.*.address.required' => 'La dirección de la sede es obligatoria.',
            'locations.*.address.min' => 'La dirección de la sede debe tener al menos 5 caracteres.',
            'locations.*.address.regex' => 'La dirección de la sede debe contener letras o números válidos.',
            'locations.*.reference.regex' => 'La referencia de la sede debe contener texto válido.',
            'locations.*.code.regex' => 'El código de sede solo permite letras, números, guiones y guion bajo.',
            'locations.*.ubigeo.regex' => 'El Ubigeo de la sede debe tener 6 dígitos numéricos en Perú.',
            'locations.*.state_region.regex' => 'El departamento/región de la sede debe contener letras válidas.',
            'locations.*.city_province.regex' => 'La provincia/ciudad de la sede debe contener letras válidas.',
            'locations.*.district.regex' => 'El distrito/localidad de la sede debe contener letras válidas.',
            'locations.*.postal_code.regex' => 'El código postal de la sede debe tener 5 dígitos en Perú (o 3–12 alfanuméricos).',
            'locations.*.latitude.between' => 'La latitud debe estar entre -90 y 90 grados.',
            'locations.*.longitude.between' => 'La longitud debe estar entre -180 y 180 grados.',
            'locations.*.latitude.required_with' => 'La latitud es obligatoria cuando indica longitud.',
            'locations.*.longitude.required_with' => 'La longitud es obligatoria cuando indica latitud.',
        ];
    }
}
