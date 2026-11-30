<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Licensing\Models\PlatformInvoice;
use App\Modules\Licensing\Services\BillingWebhookService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BillingWebhookController extends Controller
{
    public function __construct(
        protected BillingWebhookService $webhookService,
    ) {}

    /**
     * Receive HMAC-signed payment confirmation webhooks from digital payment gateways.
     */
    public function handle(Request $request, string $gateway): JsonResponse
    {
        $rawBody = $request->getContent();
        $signatureHeader = $request->header('X-Webhook-Signature') ?? $request->header('X-Signature');
        $timestampHeader = $request->header('X-Webhook-Timestamp') ?? $request->header('X-Timestamp');

        $verification = $this->webhookService->verifySignature(
            gateway: $gateway,
            rawBody: $rawBody,
            signatureHeader: $signatureHeader,
            timestampHeader: $timestampHeader,
        );

        if (! $verification['valid']) {
            CentralAuditLog::create([
                'user_id' => null,
                'company_id' => null,
                'action' => 'platform.billing.webhook_rejected',
                'auditable_type' => PlatformInvoice::class,
                'auditable_id' => strtolower(trim($gateway)),
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'new_values' => [
                    'gateway' => strtolower(trim($gateway)),
                    'reason' => $verification['error'],
                    'http_status' => $verification['status'],
                ],
                'created_at' => now(),
            ]);

            return response()->json([
                'status' => 'error',
                'message' => $verification['error'],
            ], $verification['status']);
        }

        $validated = $request->validate([
            'payment_token' => ['required', 'string', 'max:120'],
            'transaction_id' => ['required', 'string', 'max:120'],
            'status' => ['required', 'string', 'in:paid,succeeded,approved'],
            'payment_method' => ['nullable', 'string', 'in:card,yape,plin,transfer,gateway,other'],
            'amount' => ['nullable', 'numeric', 'min:0.01'],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'paid_at' => ['nullable', 'date'],
        ]);

        /** @var array{
         *     payment_token: string,
         *     transaction_id: string,
         *     payment_method?: string|null,
         *     amount?: float|int|string|null,
         *     currency_code?: string|null,
         *     paid_at?: string|null
         * } $payload */
        $payload = $validated;

        $settled = $this->webhookService->processVerifiedPayload($gateway, $payload);

        return response()->json([
            'status' => 'ok',
            'message' => 'Pago digital confirmado exitosamente.',
            'invoice_number' => $settled->invoice_number,
            'invoice_status' => $settled->status->value,
            'paid_at' => $settled->paid_at?->toIso8601String(),
        ]);
    }
}
