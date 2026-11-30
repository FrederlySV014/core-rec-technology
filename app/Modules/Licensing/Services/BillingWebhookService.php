<?php

namespace App\Modules\Licensing\Services;

use App\Modules\Licensing\Models\PlatformInvoice;
use Carbon\Carbon;
use Illuminate\Validation\ValidationException;

class BillingWebhookService
{
    public function __construct(
        protected PlatformBillingService $billingService,
    ) {}

    /**
     * Validate HMAC-SHA256 gateway signature against configured secret and replay tolerance window.
     *
     * @return array{valid: bool, error: string|null, status: int}
     */
    public function verifySignature(
        string $gateway,
        string $rawBody,
        ?string $signatureHeader,
        ?string $timestampHeader,
    ): array {
        $gatewayKey = strtolower(trim($gateway));
        $gateways = config('services.billing_webhooks.gateways', []);
        $allowedGateways = array_keys($gateways);

        if (! in_array($gatewayKey, $allowedGateways, true)) {
            return [
                'valid' => false,
                'error' => "Pasarela [{$gatewayKey}] no soportada para webhooks.",
                'status' => 404,
            ];
        }

        $gatewaySecret = $gateways[$gatewayKey] ?? null;
        $secret = (is_string($gatewaySecret) && $gatewaySecret !== '')
            ? $gatewaySecret
            : config('services.billing_webhooks.default_secret');

        if (! is_string($secret) || $secret === '') {
            return [
                'valid' => false,
                'error' => 'La clave secreta HMAC para webhooks no está configurada.',
                'status' => 503,
            ];
        }

        $timestamp = is_string($timestampHeader) ? trim($timestampHeader) : '';
        if ($timestamp === '' || ! ctype_digit($timestamp)) {
            return [
                'valid' => false,
                'error' => 'Encabezado X-Webhook-Timestamp ausente o inválido.',
                'status' => 401,
            ];
        }

        $tolerance = max(30, (int) config('services.billing_webhooks.tolerance_seconds', 300));
        if (abs(time() - (int) $timestamp) > $tolerance) {
            return [
                'valid' => false,
                'error' => 'El timestamp del webhook excedió la ventana de tolerancia anti-replay.',
                'status' => 401,
            ];
        }

        $provided = is_string($signatureHeader) ? trim($signatureHeader) : '';
        if (str_starts_with(strtolower($provided), 'sha256=')) {
            $provided = substr($provided, 7);
        }

        $expected = hash_hmac('sha256', "{$timestamp}.{$rawBody}", $secret);
        if ($provided === '' || ! hash_equals($expected, strtolower($provided))) {
            return [
                'valid' => false,
                'error' => 'Firma criptográfica HMAC inválida.',
                'status' => 401,
            ];
        }

        return [
            'valid' => true,
            'error' => null,
            'status' => 200,
        ];
    }

    /**
     * Match payment_token, verify currency & amount integrity, and settle invoice idempotently.
     *
     * @param  array{
     *     payment_token: string,
     *     transaction_id: string,
     *     payment_method?: string|null,
     *     amount?: float|int|string|null,
     *     currency_code?: string|null,
     *     paid_at?: string|null
     * }  $payload
     *
     * @throws ValidationException
     */
    public function processVerifiedPayload(string $gateway, array $payload): PlatformInvoice
    {
        $token = trim($payload['payment_token']);
        $invoice = PlatformInvoice::where('payment_token', $token)->first();

        if (! $invoice instanceof PlatformInvoice) {
            throw ValidationException::withMessages([
                'payment_token' => 'No se encontró ningún comprobante B2B asociado al payment_token recibido.',
            ]);
        }

        if (isset($payload['currency_code']) && $payload['currency_code'] !== '') {
            if (strtoupper(trim($payload['currency_code'])) !== strtoupper($invoice->currency_code)) {
                throw ValidationException::withMessages([
                    'currency_code' => 'La moneda reportada por la pasarela no coincide con el comprobante.',
                ]);
            }
        }

        if (isset($payload['amount']) && is_numeric($payload['amount'])) {
            if (abs((float) $payload['amount'] - (float) $invoice->total_amount) > 0.01) {
                throw ValidationException::withMessages([
                    'amount' => 'El importe reportado por la pasarela no coincide con el total del comprobante.',
                ]);
            }
        }

        $paymentMethod = isset($payload['payment_method']) && $payload['payment_method'] !== ''
            ? trim($payload['payment_method'])
            : 'card';

        $paidAt = isset($payload['paid_at']) && $payload['paid_at'] !== ''
            ? Carbon::parse($payload['paid_at'])
            : null;

        return $this->billingService->confirmGatewayPayment(
            invoice: $invoice,
            gateway: strtolower(trim($gateway)),
            transactionId: trim($payload['transaction_id']),
            paymentMethod: $paymentMethod,
            paidAt: $paidAt,
        );
    }
}
