<?php

namespace App\Modules\Licensing\Http\Requests;

use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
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
     * Get the validation rules that apply to the request.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'administrative_status' => ['required', 'string', Rule::enum(LicenseAdministrativeStatus::class)],
        ];
    }
}
