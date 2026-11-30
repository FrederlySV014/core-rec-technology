<?php

namespace App\Modules\Licensing\Http\Requests;

use App\Modules\Companies\Support\InputSanitizer;
use App\Modules\Licensing\Enums\InvoiceStatus;
use App\Modules\Licensing\Enums\PaymentSource;
use App\Modules\Licensing\Models\PlatformInvoice;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class RecordInvoicePaymentRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Sanitize and normalize manual reconciliation inputs before validation.
     */
    protected function prepareForValidation(): void
    {
        $merges = [];

        if ($this->has('payment_method') && is_string($this->input('payment_method'))) {
            $cleanedMethod = InputSanitizer::cleanText($this->input('payment_method'));
            $merges['payment_method'] = $cleanedMethod !== null ? strtolower($cleanedMethod) : '';
        }

        if ($this->has('payment_reference') && is_string($this->input('payment_reference'))) {
            $cleanedRef = InputSanitizer::cleanText($this->input('payment_reference'));
            $merges['payment_reference'] = $cleanedRef ?? '';
        }

        if ($this->has('paid_at') && is_string($this->input('paid_at'))) {
            $trimmed = trim(strip_tags($this->input('paid_at')));
            $merges['paid_at'] = $trimmed !== '' ? $trimmed : null;
        }

        if ($this->has('notes') && is_string($this->input('notes'))) {
            $merges['notes'] = InputSanitizer::cleanMultiline($this->input('notes'));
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
        return [
            'payment_method' => ['required', 'string', Rule::in(['transfer', 'card', 'yape_plin', 'cash', 'other'])],
            'payment_reference' => ['required', 'string', 'min:4', 'max:100'],
            'paid_at' => ['nullable', 'date'],
            'evidence' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:5120'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /**
     * Validate payment date consistency and unique bank operation reference across paid invoices.
     *
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                /** @var PlatformInvoice|null $invoice */
                $invoice = $this->route('invoice');

                if (! $validator->errors()->has('payment_reference')) {
                    $reference = trim((string) $this->input('payment_reference', ''));
                    if ($reference !== '') {
                        $duplicate = PlatformInvoice::query()
                            ->when($invoice !== null, fn ($q) => $q->where('id', '!=', $invoice->id))
                            ->where('payment_source', PaymentSource::ManualReconciliation->value)
                            ->where('status', InvoiceStatus::Paid->value)
                            ->whereRaw('LOWER(payment_reference) = ?', [strtolower($reference)])
                            ->exists();

                        if ($duplicate) {
                            $validator->errors()->add(
                                'payment_reference',
                                "El número de operación [{$reference}] ya fue utilizado para conciliar otro comprobante."
                            );
                        }
                    }
                }

                if ($validator->errors()->has('paid_at') || ! $this->filled('paid_at')) {
                    return;
                }

                $paidAt = Carbon::parse((string) $this->input('paid_at'))->startOfDay();

                if ($invoice !== null && $paidAt->lessThan($invoice->issued_at->copy()->startOfDay())) {
                    $validator->errors()->add(
                        'paid_at',
                        'La fecha de pago no puede ser anterior a la fecha de emisión del comprobante.'
                    );

                    return;
                }

                if ($paidAt->greaterThan(Carbon::now()->addDay()->endOfDay())) {
                    $validator->errors()->add(
                        'paid_at',
                        'La fecha de pago no puede ser una fecha futura.'
                    );
                }
            },
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'payment_method.required' => 'Debe seleccionar el método de pago utilizado por el cliente.',
            'payment_method.in' => 'El método de pago seleccionado no es válido.',
            'payment_reference.required' => 'El número de operación bancaria es obligatorio para conciliar manualmente.',
            'payment_reference.min' => 'El número de operación debe tener al menos 4 caracteres.',
            'payment_reference.max' => 'La referencia bancaria no puede superar los 100 caracteres.',
            'paid_at.date' => 'La fecha de pago no tiene un formato válido.',
            'evidence.required' => 'Debe adjuntar el voucher o constancia bancaria de respaldo (PDF, JPG, PNG o WEBP).',
            'evidence.file' => 'La evidencia adjunta no es un archivo válido.',
            'evidence.mimes' => 'La evidencia solo acepta formatos PDF, JPG, JPEG, PNG o WEBP.',
            'evidence.max' => 'El archivo de evidencia no debe superar los 5 MB.',
            'notes.max' => 'Las notas no pueden superar los 1,000 caracteres.',
        ];
    }
}
