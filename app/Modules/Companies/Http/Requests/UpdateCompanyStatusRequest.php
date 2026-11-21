<?php

namespace App\Modules\Companies\Http\Requests;

use App\Modules\Companies\Enums\CompanyStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCompanyStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'administrative_status' => [
                'required',
                'string',
                Rule::in(array_map(fn (CompanyStatus $s): string => $s->value, CompanyStatus::cases())),
            ],
        ];
    }
}
