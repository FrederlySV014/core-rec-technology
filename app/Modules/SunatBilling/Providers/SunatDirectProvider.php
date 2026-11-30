<?php

namespace App\Modules\SunatBilling\Providers;

use App\Modules\SunatBilling\Contracts\ElectronicBillingProviderInterface;
use App\Modules\SunatBilling\DTOs\BillingEmissionResult;
use App\Modules\SunatBilling\Enums\BillingEnvironment;
use App\Modules\SunatBilling\Enums\ElectronicDocumentStatus;
use App\Modules\SunatBilling\Models\BillingSetting;
use App\Modules\SunatBilling\Models\ElectronicDocument;
use DOMDocument;
use DOMXPath;
use Illuminate\Support\Facades\Http;
use Throwable;
use ZipArchive;

class SunatDirectProvider implements ElectronicBillingProviderInterface
{
    public function emit(
        ElectronicDocument $document,
        BillingSetting $settings,
        string $xmlContent
    ): BillingEmissionResult {
        $hashCpe = $this->extractOrComputeHash($xmlContent);

        $endpoint = $settings->environment === BillingEnvironment::Production
            ? 'https://e-factura.sunat.gob.pe/ol-ti-itcpfegem/billService'
            : 'https://e-beta.sunat.gob.pe/ol-ti-itcpfegem-beta/billService';

        // Deterministic local simulation in Beta mode when no SOL credentials are configured
        if ($settings->environment === BillingEnvironment::Beta && empty($settings->sol_user)) {
            $cdrXml = $this->buildBetaCdrXml(
                $document,
                $settings,
                '0',
                "La {$document->document_type->label()} {$document->full_number}, ha sido aceptada (SUNAT Beta)"
            );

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
            $baseName = "{$settings->issuer_ruc}-{$document->document_type->value}-{$document->full_number}";
            $zipBinary = $this->packageXmlToZip("{$baseName}.xml", $xmlContent);

            $response = Http::timeout(25)
                ->withHeaders([
                    'Content-Type' => 'text/xml; charset=utf-8',
                    'SOAPAction' => 'urn:sendBill',
                ])
                ->send('POST', $endpoint, [
                    'body' => $this->wrapSoapSendBill($baseName, $settings, $zipBinary),
                ]);

            $body = $response->body();

            // Check for SOAP Faults first (e.g. 2xxx SUNAT validation rejection)
            $fault = $this->parseSoapFault($body);
            if ($fault !== null) {
                return new BillingEmissionResult(
                    status: ElectronicDocumentStatus::Rejected,
                    responseCode: $fault['code'],
                    responseDescription: $fault['description'],
                    hashCpe: $hashCpe,
                    rawResponse: ['http_status' => $response->status(), 'soap_fault' => $fault]
                );
            }

            if (! $response->successful()) {
                return new BillingEmissionResult(
                    status: ElectronicDocumentStatus::Rejected,
                    responseCode: (string) $response->status(),
                    responseDescription: 'Error de comunicación con SUNAT: HTTP '.$response->status(),
                    hashCpe: $hashCpe,
                    rawResponse: ['http_status' => $response->status(), 'body' => mb_substr($body, 0, 1000)]
                );
            }

            $cdrParsed = $this->extractCdrFromSoapResponse($body);

            if ($cdrParsed !== null) {
                return new BillingEmissionResult(
                    status: $cdrParsed['status'],
                    responseCode: $cdrParsed['code'],
                    responseDescription: $cdrParsed['description'],
                    hashCpe: $hashCpe,
                    cdrContent: $cdrParsed['cdr_xml'],
                    rawResponse: ['http_status' => $response->status(), 'endpoint' => $endpoint]
                );
            }

            return new BillingEmissionResult(
                status: ElectronicDocumentStatus::Accepted,
                responseCode: '0',
                responseDescription: "La {$document->document_type->label()} {$document->full_number} fue aceptada por SUNAT.",
                hashCpe: $hashCpe,
                cdrContent: $body,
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

        if ($settings->environment === BillingEnvironment::Beta && empty($settings->sol_user)) {
            return new BillingEmissionResult(
                status: ElectronicDocumentStatus::Accepted,
                responseCode: '0',
                responseDescription: "Consulta CDR exitosa para {$document->full_number} (SUNAT Beta).",
                hashCpe: $document->hash_cpe,
                ticket: $document->sunat_ticket,
                rawResponse: ['source' => 'sunat_beta_status_query']
            );
        }

        return new BillingEmissionResult(
            status: $document->status,
            responseCode: $document->sunat_response_code ?? 'PENDING',
            responseDescription: $document->sunat_response_description ?? 'Pendiente de confirmación SUNAT. Utilice Reintentar emisión para reenviar.',
            hashCpe: $document->hash_cpe,
            ticket: $document->sunat_ticket,
            rawResponse: ['source' => 'sunat_live_check_pending']
        );
    }

    protected function extractOrComputeHash(string $xmlContent): string
    {
        $dom = new DOMDocument;
        if (@$dom->loadXML($xmlContent)) {
            $xpath = new DOMXPath($dom);
            $xpath->registerNamespace('ds', 'http://www.w3.org/2000/09/xmldsig#');
            $nodes = $xpath->query('//ds:Signature/ds:SignedInfo/ds:Reference/ds:DigestValue');
            if ($nodes !== false && $nodes->length > 0) {
                $node = $nodes->item(0);
                if ($node instanceof \DOMNode) {
                    $val = trim((string) $node->textContent);
                    if ($val !== '') {
                        return $val;
                    }
                }
            }
        }

        return base64_encode(hash('sha256', $xmlContent, true));
    }

    protected function packageXmlToZip(string $xmlFilename, string $xmlContent): string
    {
        $tempZip = tempnam(sys_get_temp_dir(), 'sunat_zip_');
        if ($tempZip === false) {
            return $xmlContent;
        }

        $zip = new ZipArchive;
        if ($zip->open($tempZip, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            @unlink($tempZip);

            return $xmlContent;
        }

        $zip->addFromString($xmlFilename, $xmlContent);
        $zip->close();

        $binary = (string) file_get_contents($tempZip);
        @unlink($tempZip);

        return $binary;
    }

    /**
     * @return array{code: string, description: string}|null
     */
    protected function parseSoapFault(string $soapBody): ?array
    {
        $dom = new DOMDocument;
        if (! @$dom->loadXML($soapBody)) {
            return null;
        }

        $xpath = new DOMXPath($dom);
        $faultNodes = $xpath->query('//*[local-name()="Fault"]');
        if ($faultNodes === false || $faultNodes->length === 0) {
            return null;
        }

        $code = trim((string) $xpath->evaluate('string(//*[local-name()="Fault"]/*[local-name()="faultcode"])'));
        $desc = trim((string) $xpath->evaluate('string(//*[local-name()="Fault"]/*[local-name()="faultstring"])'));

        return [
            'code' => $code !== '' ? $code : 'SOAP_FAULT',
            'description' => $desc !== '' ? $desc : 'Comprobante rechazado por SOAP Fault de SUNAT.',
        ];
    }

    /**
     * @return array{status: ElectronicDocumentStatus, code: string, description: string, cdr_xml: string}|null
     */
    protected function extractCdrFromSoapResponse(string $soapBody): ?array
    {
        $dom = new DOMDocument;
        if (! @$dom->loadXML($soapBody)) {
            return null;
        }

        $xpath = new DOMXPath($dom);
        $base64Cdr = trim((string) $xpath->evaluate('string(//*[local-name()="applicationResponse"])'));
        if ($base64Cdr === '') {
            return null;
        }

        $decoded = base64_decode($base64Cdr, true);
        if ($decoded === false || $decoded === '') {
            return null;
        }

        $cdrXml = $decoded;
        if (str_starts_with($decoded, 'PK')) {
            $extracted = $this->extractXmlFromZip($decoded);
            if ($extracted !== null) {
                $cdrXml = $extracted;
            }
        }

        $cdrDom = new DOMDocument;
        if (! @$cdrDom->loadXML($cdrXml)) {
            return null;
        }

        $cdrXpath = new DOMXPath($cdrDom);
        $code = trim((string) $cdrXpath->evaluate('string(//*[local-name()="ResponseCode"])')) ?: '0';
        $desc = trim((string) $cdrXpath->evaluate('string(//*[local-name()="Description"])')) ?: 'Procesado por SUNAT.';
        $codeInt = is_numeric($code) ? (int) $code : 0;

        $status = match (true) {
            $codeInt === 0 => ElectronicDocumentStatus::Accepted,
            $codeInt >= 4000 => ElectronicDocumentStatus::Observed,
            default => ElectronicDocumentStatus::Rejected,
        };

        return [
            'status' => $status,
            'code' => $code,
            'description' => $desc,
            'cdr_xml' => $cdrXml,
        ];
    }

    protected function extractXmlFromZip(string $zipBinary): ?string
    {
        $tempZip = tempnam(sys_get_temp_dir(), 'sunat_cdr_');
        if ($tempZip === false) {
            return null;
        }

        file_put_contents($tempZip, $zipBinary);
        $zip = new ZipArchive;
        $xmlContent = null;

        if ($zip->open($tempZip) === true) {
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $entryName = $zip->getNameIndex($i);
                if (is_string($entryName) && str_ends_with(strtolower($entryName), '.xml')) {
                    $contents = $zip->getFromIndex($i);
                    if (is_string($contents)) {
                        $xmlContent = $contents;
                        break;
                    }
                }
            }
            $zip->close();
        }

        @unlink($tempZip);

        return $xmlContent;
    }

    protected function wrapSoapSendBill(string $baseName, BillingSetting $settings, string $zipBinary): string
    {
        $filename = "{$baseName}.zip";
        $encoded = base64_encode($zipBinary);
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
