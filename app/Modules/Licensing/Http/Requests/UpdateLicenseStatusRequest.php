<?php

namespace App\Modules\Licensing\Http\Requests;

use App\Modules\Companies\Support\InputSanitizer;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Models\License;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateLicenseStatusRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Sanitize inputs before running validation rules.
     */
    protected function prepareForValidation(): void
    {
        $merges = [];

        if ($this->has('administrative_status') && is_string($this->input('administrative_status'))) {
            $cleanedStatus = InputSanitizer::cleanText($this->input('administrative_status'));
            $merges['administrative_status'] = $cleanedStatus !== null ? strtolower($cleanedStatus) : '';
        }

        if ($this->has('reason') && is_string($this->input('reason'))) {
            $merges['reason'] = InputSanitizer::cleanText($this->input('reason'));
        }

        if ($this->has('confirm_license_key') && is_string($this->input('confirm_license_key'))) {
            $cleanedKey = strtoupper(preg_replace('/\s+/', '', strip_tags(trim($this->input('confirm_license_key')))) ?? '');
            $merges['confirm_license_key'] = $cleanedKey !== '' ? $cleanedKey : null;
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
        /** @var License|null $license */
        $license = $this->route('license');
        $targetStatus = (string) $this->input('administrative_status', '');
        $requiresReason = in_array($targetStatus, [
            LicenseAdministrativeStatus::Suspended->value,
            LicenseAdministrativeStatus::Cancelled->value,
        ], true);

        return [
            'administrative_status' => ['required', 'string', Rule::enum(LicenseAdministrativeStatus::class)],
            'reason' => [
                $requiresReason ? 'required' : 'nullable',
                'string',
                'min:5',
                'max:500',
            ],
            'confirm_license_key' => [
                $targetStatus === LicenseAdministrativeStatus::Cancelled->value ? 'required' : 'nullable',
                'string',
                function (string $attribute, mixed $value, Closure $fail) use ($license, $targetStatus): void {
                    if (
                        $targetStatus === LicenseAdministrativeStatus::Cancelled->value
                        && ($license === null || strtoupper((string) $value) !== strtoupper($license->license_key))
                    ) {
                        $fail('Debe escribir exactamente la clave de la licencia para confirmar la cancelación definitiva.');
                    }
                },
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'administrative_status.required' => 'Debe seleccionar un estado administrativo válido.',
            'administrative_status.enum' => 'El estado administrativo indicado no es válido.',
            'reason.required' => 'Debe indicar el motivo operativo o administrativo para suspender o cancelar la licencia.',
            'reason.min' => 'El motivo debe tener al menos 5 caracteres.',
            'reason.max' => 'El motivo no puede superar los 500 caracteres.',
            'confirm_license_key.required' => 'Debe confirmar la clave exacta de la licencia para cancelarla.',
        ];
    }
}
