<?php

namespace App\Modules\Access\Http\Requests;

use App\Models\User;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class TogglePlatformStaffSuspensionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Prepare the data for validation.
     */
    protected function prepareForValidation(): void
    {
        $reason = $this->input('reason');

        if (is_string($reason)) {
            $cleanReason = trim((string) preg_replace('/\s+/', ' ', strip_tags($reason)));
            $this->merge(['reason' => $cleanReason === '' ? null : $cleanReason]);
        }
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'reason' => ['nullable', 'string', 'min:5', 'max:500'],
        ];
    }

    /**
     * Require a documented justification when suspending an active operator.
     *
     * @return list<Closure(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $target = $this->route('user');
                if (! $target instanceof User) {
                    return;
                }

                $isCurrentlySuspended = $target->platformRoles()
                    ->wherePivotNull('suspended_at')
                    ->doesntExist();

                if (! $isCurrentlySuspended) {
                    $reason = $this->input('reason');
                    if (! is_string($reason) || strlen($reason) < 5) {
                        $validator->errors()->add(
                            'reason',
                            'Debe indicar un motivo de auditoría (mínimo 5 caracteres) para suspender el acceso.'
                        );
                    }
                }
            },
        ];
    }

    /**
     * Custom Spanish validation messages.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'reason.min' => 'El motivo debe tener al menos 5 caracteres.',
            'reason.max' => 'El motivo no puede exceder los 500 caracteres.',
        ];
    }
}
