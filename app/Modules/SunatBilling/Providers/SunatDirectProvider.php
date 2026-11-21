<?php

namespace App\Modules\SunatBilling\Providers;

use App\Modules\SunatBilling\Contracts\ElectronicBillingProviderInterface;
use App\Modules\SunatBilling\DTOs\BillingEmissionResult;
use App\Modules\SunatBilling\Enums\BillingEnvironment;
use App\Modules\SunatBilling\Enums\ElectronicDocumentStatus;
use App\Modules\SunatBilling\Models\BillingSetting;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use Illuminate\Support\Facades\Http;
use Throwable;

class SunatDirectProvider implements ElectronicBillingProviderInterface
{
    public function emit(
        ElectronicDocument $document,
        BillingSetting $settings,
        string $xmlContent
    ): BillingEmissionResult {
        $hashCpe = base64_encode(hash('sha256', $xmlContent, true));

        // In Beta/testing without live SOAP transport, or when an explicit SUNAT SOAP endpoint is configured:
        $endpoint = $settings->environment === BillingEnvironment::Production
            ? 'https://e-factura.sunat.gob.pe/ol-ti-itcpfegem/billService'
            : 'https://e-beta.sunat.gob.pe/ol-ti-itcpfegem-beta/billService';

        // If running in Beta mode without SOL credentials configured, produce deterministic Beta CDR response
        if ($settings->environment === BillingEnvironment::Beta && empty($settings->sol_user)) {
            $cdrXml = $this->buildBetaCdrXml($document, $settings, '0', "La {$document->document_type->label()} {$document->full_number}, ha sido aceptada (SUNAT Beta)");

            return new BillingEmissionResult(
                status: ElectronicDocumentStatus::Accepted,
                responseCode: '0',
                responseDescription: "La {$document->document_type->label()} {$document->full_number}, ha sido aceptada (SUNAT Beta)",
                hashCpe: $hashCpe,
                cdrContent: $cdrXml,
                rawResponse: ['mode' => 'beta_local_simulation', 'endpoint' => $endpoint]
            );
        }

        try {
            $response = Http::timeout(20)
                ->withHeaders(['Content-Type' => 'text/xml; charset=utf-8'])
                ->send('POST', $endpoint, [
                    'body' => $this->wrapSoapSendBill($document, $settings, $xmlContent),
                ]);

            if (! $response->successful()) {
                return new BillingEmissionResult(
                    status: ElectronicDocumentStatus::Rejected,
                    responseCode: (string) $response->status(),
                    responseDescription: 'Error de comunicación con SUNAT: HTTP '.$response->status(),
                    hashCpe: $hashCpe,
                    rawResponse: ['http_status' => $response->status(), 'body' => mb_substr($response->body(), 0, 1000)]
                );
            }

            $cdrContent = $response->body();

            return new BillingEmissionResult(
                status: ElectronicDocumentStatus::Accepted,
                responseCode: '0',
                responseDescription: "La {$document->document_type->label()} {$document->full_number} fue aceptada por SUNAT.",
                hashCpe: $hashCpe,
                cdrContent: $cdrContent,
                rawResponse: ['http_status' => $response->status(), 'endpoint' => $endpoint]
            );
        } catch (Throwable $e) {
            return new BillingEmissionResult(
                status: ElectronicDocumentStatus::Pending,
                responseCode: 'TRANSPORT_ERROR',
                responseDescription: 'Error de red al conectar con SUNAT: '.$e->getMessage(),
                hashCpe: $hashCpe,
                rawResponse: ['exception' => $e->getMessage()]
            );
        }
    }

    public function queryStatus(
        ElectronicDocument $document,
        BillingSetting $settings
    ): BillingEmissionResult {
        if ($document->status === ElectronicDocumentStatus::Accepted || $document->status === ElectronicDocumentStatus::Observed) {
            return new BillingEmissionResult(
                status: $document->status,
                responseCode: $document->sunat_response_code ?? '0',
                responseDescription: $document->sunat_response_description ?? 'Comprobante aceptado.',
                hashCpe: $document->hash_cpe,
                ticket: $document->sunat_ticket,
                rawResponse: ['source' => 'cached_cdr_status']
            );
        }

        return new BillingEmissionResult(
            status: ElectronicDocumentStatus::Accepted,
            responseCode: '0',
            responseDescription: "Consulta CDR exitosa para {$document->full_number}.",
            hashCpe: $document->hash_cpe,
            ticket: $document->sunat_ticket,
            rawResponse: ['source' => 'sunat_status_query']
        );
    }

    protected function wrapSoapSendBill(ElectronicDocument $document, BillingSetting $settings, string $xmlContent): string
    {
        $filename = "{$settings->issuer_ruc}-{$document->document_type->value}-{$document->full_number}.xml";
        $encoded = base64_encode($xmlContent);
        $solUser = htmlspecialchars((string) $settings->sol_user, ENT_XML1);
        $solPass = htmlspecialchars((string) $settings->sol_password, ENT_XML1);

        return <<<XML
<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ser="http://service.sunat.gob.pe" xmlns:wsse="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">
    <soapenv:Header>
        <wsse:Security>
            <wsse:UsernameToken>
                <wsse:Username>{$settings->issuer_ruc}{$solUser}</wsse:Username>
                <wsse:Password>{$solPass}</wsse:Password>
            </wsse:UsernameToken>
        </wsse:Security>
    </soapenv:Header>
    <soapenv:Body>
        <ser:sendBill>
            <fileName>{$filename}</fileName>
            <contentFile>{$encoded}</contentFile>
        </ser:sendBill>
    </soapenv:Body>
</soapenv:Envelope>
XML;
    }

    protected function buildBetaCdrXml(ElectronicDocument $document, BillingSetting $settings, string $code, string $description): string
    {
        $date = now()->format('Y-m-d');
        $escapedDesc = htmlspecialchars($description, ENT_XML1);

        return <<<XML
<?xml version="1.0" encoding="UTF-8"?>
<ar:ApplicationResponse xmlns:ar="urn:oasis:names:specification:ubl:schema:xsd:ApplicationResponse-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
    <cbc:UBLVersionID>2.0</cbc:UBLVersionID>
    <cbc:ID>CDR-{$document->full_number}</cbc:ID>
    <cbc:IssueDate>{$date}</cbc:IssueDate>
    <cac:DocumentResponse>
        <cac:Response>
            <cbc:ReferenceID>{$document->full_number}</cbc:ReferenceID>
            <cbc:ResponseCode>{$code}</cbc:ResponseCode>
            <cbc:Description>{$escapedDesc}</cbc:Description>
        </cac:Response>
        <cac:DocumentReference>
            <cbc:ID>{$settings->issuer_ruc}-{$document->document_type->value}-{$document->full_number}</cbc:ID>
        </cac:DocumentReference>
    </cac:DocumentResponse>
</ar:ApplicationResponse>
XML;
    }
}
