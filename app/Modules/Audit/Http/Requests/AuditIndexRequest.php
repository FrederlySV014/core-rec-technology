<?php

namespace App\Modules\Audit\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class AuditIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Prepare and normalize query parameters for filtering and CSV export.
     */
    protected function prepareForValidation(): void
    {
        $search = $this->input('search');
        $category = $this->input('category', 'all');
        $severity = $this->input('severity', 'all');
        $companyId = $this->input('company_id', 'all');
        $userId = $this->input('user_id', 'all');
        $dateFrom = $this->input('date_from');
        $dateTo = $this->input('date_to');

        $this->merge([
            'search' => is_string($search) ? trim($search) : null,
            'category' => is_string($category) && $category !== '' ? trim($category) : 'all',
            'severity' => is_string($severity) && $severity !== '' ? trim($severity) : 'all',
            'company_id' => is_string($companyId) && $companyId !== '' ? trim($companyId) : 'all',
            'user_id' => is_string($userId) && $userId !== '' ? trim($userId) : 'all',
            'date_from' => is_string($dateFrom) && trim($dateFrom) !== '' ? trim($dateFrom) : null,
            'date_to' => is_string($dateTo) && trim($dateTo) !== '' ? trim($dateTo) : null,
        ]);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:120'],
            'category' => ['nullable', 'string', 'in:all,platform,tenant,company,auth'],
            'severity' => ['nullable', 'string', 'in:all,critical,warning,info'],
            'company_id' => ['nullable', 'string', 'max:20'],
            'user_id' => ['nullable', 'string', 'max:20'],
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from'],
        ];
    }

    /**
     * Return validated, normalized filter defaults.
     *
     * @return array{
     *     search: string,
     *     category: string,
     *     severity: string,
     *     company_id: string,
     *     user_id: string,
     *     date_from: string,
     *     date_to: string
     * }
     */
    public function normalizedFilters(): array
    {
        $validated = $this->validated();

        return [
            'search' => isset($validated['search']) && is_string($validated['search']) ? $validated['search'] : '',
            'category' => isset($validated['category']) && is_string($validated['category']) ? $validated['category'] : 'all',
            'severity' => isset($validated['severity']) && is_string($validated['severity']) ? $validated['severity'] : 'all',
            'company_id' => isset($validated['company_id']) && is_string($validated['company_id']) ? $validated['company_id'] : 'all',
            'user_id' => isset($validated['user_id']) && is_string($validated['user_id']) ? $validated['user_id'] : 'all',
            'date_from' => isset($validated['date_from']) && is_string($validated['date_from']) ? $validated['date_from'] : '',
            'date_to' => isset($validated['date_to']) && is_string($validated['date_to']) ? $validated['date_to'] : '',
        ];
    }
}
