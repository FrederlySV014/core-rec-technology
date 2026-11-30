<?php

namespace App\Modules\SunatBilling\Providers;

use App\Modules\SunatBilling\Contracts\ElectronicBillingProviderInterface;
use App\Modules\SunatBilling\DTOs\BillingEmissionResult;
use App\Modules\SunatBilling\Enums\ElectronicDocumentStatus;
use App\Modules\SunatBilling\Models\BillingSetting;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use Illuminate\Support\Facades\Http;
use Throwable;

class PseOseRestProvider implements ElectronicBillingProviderInterface
{
    public function emit(
        ElectronicDocument $document,
        BillingSetting $settings,
        string $xmlContent
    ): BillingEmissionResult {
        $hashCpe = base64_encode(hash('sha256', $xmlContent, true));
        $endpoint = trim((string) $settings->pse_endpoint_url);

        if ($endpoint === '') {
            return new BillingEmissionResult(
                status: ElectronicDocumentStatus::Rejected,
                responseCode: 'CONFIG_ERROR',
                responseDescription: 'No se ha configurado la URL del proveedor PSE/OSE.',
                hashCpe: $hashCpe
            );
        }

        try {
            $request = Http::timeout(20)->acceptJson();
            if (! empty($settings->pse_api_token)) {
                $request = $request->withToken((string) $settings->pse_api_token);
            }

            $response = $request->post($endpoint, [
                'document_type' => $document->document_type->value,
                'series' => $document->series,
                'correlative' => $document->correlative,
                'full_number' => $document->full_number,
                'issuer_ruc' => $settings->issuer_ruc,
                'currency_code' => $document->currency_code,
                'payment_terms' => $document->payment_terms,
                'installments' => $document->installments,
                'amount_in_words' => $document->amount_in_words,
                'subtotal' => (float) $document->subtotal,
                'tax_amount' => (float) $document->tax_amount,
                'total_amount' => (float) $document->total_amount,
                'customer' => [
                    'document_type' => $document->customer_document_type,
                    'document_number' => $document->customer_document_number,
                    'name' => $document->customer_name,
                ],
                'xml_base64' => base64_encode($xmlContent),
            ]);

            /** @var array<string, mixed> $body */
            $body = is_array($response->json()) ? $response->json() : [];

            if (! $response->successful()) {
                return new BillingEmissionResult(
                    status: ElectronicDocumentStatus::Rejected,
                    responseCode: (string) ($body['code'] ?? $response->status()),
                    responseDescription: (string) ($body['message'] ?? 'Rechazo del proveedor PSE/OSE.'),
                    hashCpe: $hashCpe,
                    rawResponse: $body
                );
            }

            $accepted = (bool) ($body['accepted'] ?? true);
            $status = $accepted ? ElectronicDocumentStatus::Accepted : ElectronicDocumentStatus::Rejected;

            return new BillingEmissionResult(
                status: $status,
                responseCode: (string) ($body['code'] ?? ($accepted ? '0' : 'ERR')),
                responseDescription: (string) ($body['description'] ?? 'Documento procesado por PSE/OSE.'),
                hashCpe: (string) ($body['hash'] ?? $hashCpe),
                cdrContent: isset($body['cdr_base64']) && is_string($body['cdr_base64'])
                    ? (base64_decode($body['cdr_base64'], true) ?: null)
                    : null,
                ticket: isset($body['ticket']) && is_string($body['ticket']) ? $body['ticket'] : null,
                rawResponse: $body
            );
        } catch (Throwable $e) {
            return new BillingEmissionResult(
                status: ElectronicDocumentStatus::Pending,
                responseCode: 'TRANSPORT_ERROR',
                responseDescription: 'Error de red al conectar con el PSE/OSE: '.$e->getMessage(),
                hashCpe: $hashCpe,
                rawResponse: ['exception' => $e->getMessage()]
            );
        }
    }

    public function queryStatus(
        ElectronicDocument $document,
        BillingSetting $settings
    ): BillingEmissionResult {
        $endpoint = rtrim(trim((string) $settings->pse_endpoint_url), '/').'/status';

        try {
            $request = Http::timeout(15)->acceptJson();
            if (! empty($settings->pse_api_token)) {
                $request = $request->withToken((string) $settings->pse_api_token);
            }

            $response = $request->get($endpoint, [
                'full_number' => $document->full_number,
                'document_type' => $document->document_type->value,
            ]);

            /** @var array<string, mixed> $body */
            $body = is_array($response->json()) ? $response->json() : [];

            if (! $response->successful()) {
                return new BillingEmissionResult(
                    status: $document->status,
                    responseCode: (string) $response->status(),
                    responseDescription: (string) ($body['message'] ?? 'No se pudo consultar el estado en PSE/OSE.'),
                    hashCpe: $document->hash_cpe,
                    rawResponse: $body
                );
            }

            $statusStr = (string) ($body['status'] ?? 'accepted');
            $status = ElectronicDocumentStatus::tryFrom($statusStr) ?? ElectronicDocumentStatus::Accepted;

            return new BillingEmissionResult(
                status: $status,
                responseCode: (string) ($body['code'] ?? '0'),
                responseDescription: (string) ($body['description'] ?? 'Estado actualizado desde PSE/OSE.'),
                hashCpe: $document->hash_cpe,
                ticket: $document->sunat_ticket,
                rawResponse: $body
            );
        } catch (Throwable $e) {
            return new BillingEmissionResult(
                status: $document->status,
                responseCode: 'TRANSPORT_ERROR',
                responseDescription: 'Error consultando estado en PSE/OSE: '.$e->getMessage(),
                hashCpe: $document->hash_cpe,
                rawResponse: ['exception' => $e->getMessage()]
            );
        }
    }
}
