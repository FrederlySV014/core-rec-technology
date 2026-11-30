<?php

namespace App\Modules\Companies\Http\Requests;

use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Support\InputSanitizer;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCompanyStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merges = [];

        if ($this->has('reason') && is_string($this->reason)) {
            $merges['reason'] = InputSanitizer::cleanText($this->reason);
        }

        if ($this->has('confirm_slug') && is_string($this->confirm_slug)) {
            $merges['confirm_slug'] = strtolower(trim(strip_tags($this->confirm_slug)));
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
        $targetStatus = (string) $this->input('administrative_status', '');
        $requiresReason = in_array($targetStatus, [CompanyStatus::Suspended->value, CompanyStatus::Cancelled->value], true);

        return [
            'administrative_status' => [
                'required',
                'string',
                Rule::in(array_map(fn (CompanyStatus $s): string => $s->value, CompanyStatus::cases())),
            ],
            'reason' => [
                $requiresReason ? 'required' : 'nullable',
                'string',
                'min:5',
                'max:500',
            ],
            'confirm_slug' => [
                $targetStatus === CompanyStatus::Cancelled->value ? 'required' : 'nullable',
                'string',
                function (string $attribute, mixed $value, Closure $fail) use ($company, $targetStatus): void {
                    if ($targetStatus === CompanyStatus::Cancelled->value && ($company === null || $value !== $company->slug)) {
                        $fail('Debe confirmar la cancelación escribiendo exactamente el slug de la empresa.');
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
            'reason.required' => 'Debe indicar el motivo operativo o administrativo para suspender o cancelar la empresa.',
            'reason.min' => 'El motivo debe tener al menos 5 caracteres.',
        ];
    }
}
