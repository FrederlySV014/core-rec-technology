<?php

namespace App\Modules\SunatBilling\Services;

use DOMDocument;
use DOMElement;
use DOMXPath;
use Illuminate\Validation\ValidationException;

class XmlDigitalSigner
{
    /**
     * Extract combined X.509 certificate + private key PEM from a PKCS#12 (.pfx/.p12) archive.
     *
     * @throws ValidationException
     */
    public function extractPemFromPkcs12(string $pkcs12Binary, string $password): string
    {
        /** @var array<string, mixed> $certs */
        $certs = [];

        if (! @openssl_pkcs12_read($pkcs12Binary, $certs, $password)) {
            throw ValidationException::withMessages([
                'certificate_file' => 'No se pudo leer el certificado .pfx/.p12. Verifique el archivo y la contraseña del certificado.',
            ]);
        }

        $certPem = isset($certs['cert']) && is_string($certs['cert']) ? trim($certs['cert']) : '';
        $pkeyPem = isset($certs['pkey']) && is_string($certs['pkey']) ? trim($certs['pkey']) : '';

        if ($certPem === '' || $pkeyPem === '') {
            throw ValidationException::withMessages([
                'certificate_file' => 'El certificado .pfx/.p12 no contiene el certificado público o clave privada requeridos.',
            ]);
        }

        return $certPem."\n".$pkeyPem;
    }

    /**
     * Inspect an X.509 PEM certificate and extract human-readable metadata.
     *
     * @return array{subject_cn: string|null, issuer_cn: string|null, valid_from: string|null, valid_to: string|null, is_expired: bool}|null
     */
    public function inspectCertificate(?string $certificatePem): ?array
    {
        if ($certificatePem === null || trim($certificatePem) === '') {
            return null;
        }

        $parsed = @openssl_x509_parse($certificatePem);
        if (! is_array($parsed)) {
            return null;
        }

        $subject = isset($parsed['subject']) && is_array($parsed['subject']) ? $parsed['subject'] : [];
        $issuer = isset($parsed['issuer']) && is_array($parsed['issuer']) ? $parsed['issuer'] : [];
        $validFromTs = isset($parsed['validFrom_time_t']) ? (int) $parsed['validFrom_time_t'] : null;
        $validToTs = isset($parsed['validTo_time_t']) ? (int) $parsed['validTo_time_t'] : null;

        return [
            'subject_cn' => isset($subject['CN']) && is_string($subject['CN']) ? $subject['CN'] : null,
            'issuer_cn' => isset($issuer['CN']) && is_string($issuer['CN']) ? $issuer['CN'] : null,
            'valid_from' => $validFromTs ? gmdate('Y-m-d', $validFromTs) : null,
            'valid_to' => $validToTs ? gmdate('Y-m-d', $validToTs) : null,
            'is_expired' => $validToTs !== null && $validToTs < time(),
        ];
    }

    /**
     * Apply an enveloped XMLDSig signature (RSA-SHA256) into the UBL <ext:ExtensionContent> node.
     *
     * @return array{signed_xml: string, digest_value: string}
     *
     * @throws ValidationException
     */
    public function sign(string $xmlContent, string $certificatePem, ?string $passphrase = null): array
    {
        $x509 = @openssl_x509_read($certificatePem);
        $cleanCertPem = '';
        if ($x509 === false || ! openssl_x509_export($x509, $cleanCertPem)) {
            throw ValidationException::withMessages([
                'certificate_pem' => 'El certificado X.509 PEM configurado no es válido.',
            ]);
        }

        $privateKey = @openssl_pkey_get_private($certificatePem, $passphrase ?? '');
        if ($privateKey === false) {
            throw ValidationException::withMessages([
                'certificate_password' => 'No se pudo desbloquear la clave privada del certificado digital. Verifique la contraseña.',
            ]);
        }

        $dom = new DOMDocument('1.0', 'UTF-8');
        $dom->preserveWhiteSpace = false;
        $dom->formatOutput = false;

        if (! $dom->loadXML($xmlContent)) {
            throw ValidationException::withMessages([
                'xml' => 'El XML generado no es válido y no pudo firmarse.',
            ]);
        }

        // Compute canonical digest before appending <ds:Signature> (enveloped-signature transform).
        $canonicalXml = $dom->C14N(true, false);
        if (! is_string($canonicalXml)) {
            throw ValidationException::withMessages([
                'xml' => 'No se pudo canonicalizar el XML para generar el hash CPE.',
            ]);
        }
        $digestValue = base64_encode(hash('sha256', $canonicalXml, true));

        $xpath = new DOMXPath($dom);
        $xpath->registerNamespace('ext', 'urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2');
        $extensionContents = $xpath->query('//ext:UBLExtensions/ext:UBLExtension/ext:ExtensionContent');

        /** @var DOMElement|null $targetNode */
        $targetNode = $extensionContents !== false && $extensionContents->length > 0
            ? $extensionContents->item(0)
            : $dom->documentElement;

        if (! $targetNode instanceof DOMElement) {
            throw ValidationException::withMessages([
                'xml' => 'No se encontró nodo raíz en el XML UBL 2.1.',
            ]);
        }

        $dsNs = 'http://www.w3.org/2000/09/xmldsig#';
        $signatureEl = $dom->createElementNS($dsNs, 'ds:Signature');
        $signatureEl->setAttribute('Id', 'SignatureSUNAT');

        $signedInfoEl = $dom->createElementNS($dsNs, 'ds:SignedInfo');

        $canonMethodEl = $dom->createElementNS($dsNs, 'ds:CanonicalizationMethod');
        $canonMethodEl->setAttribute('Algorithm', 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315');
        $signedInfoEl->appendChild($canonMethodEl);

        $sigMethodEl = $dom->createElementNS($dsNs, 'ds:SignatureMethod');
        $sigMethodEl->setAttribute('Algorithm', 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256');
        $signedInfoEl->appendChild($sigMethodEl);

        $refEl = $dom->createElementNS($dsNs, 'ds:Reference');
        $refEl->setAttribute('URI', '');

        $transformsEl = $dom->createElementNS($dsNs, 'ds:Transforms');
        $transformEl = $dom->createElementNS($dsNs, 'ds:Transform');
        $transformEl->setAttribute('Algorithm', 'http://www.w3.org/2000/09/xmldsig#enveloped-signature');
        $transformsEl->appendChild($transformEl);
        $refEl->appendChild($transformsEl);

        $digestMethodEl = $dom->createElementNS($dsNs, 'ds:DigestMethod');
        $digestMethodEl->setAttribute('Algorithm', 'http://www.w3.org/2001/04/xmlenc#sha256');
        $refEl->appendChild($digestMethodEl);

        $digestValEl = $dom->createElementNS($dsNs, 'ds:DigestValue', $digestValue);
        $refEl->appendChild($digestValEl);
        $signedInfoEl->appendChild($refEl);
        $signatureEl->appendChild($signedInfoEl);

        $targetNode->appendChild($signatureEl);

        $signedInfoCanon = $signedInfoEl->C14N(true, false);
        $rawSignature = '';
        if (! is_string($signedInfoCanon) || ! openssl_sign($signedInfoCanon, $rawSignature, $privateKey, OPENSSL_ALGO_SHA256)) {
            throw ValidationException::withMessages([
                'certificate_pem' => 'Error criptográfico al firmar el documento XML.',
            ]);
        }

        $signatureEl->appendChild($dom->createElementNS($dsNs, 'ds:SignatureValue', base64_encode($rawSignature)));

        $cleanCertBody = (string) preg_replace('/-----BEGIN CERTIFICATE-----|-----END CERTIFICATE-----|\s+/', '', $cleanCertPem);
        $keyInfoEl = $dom->createElementNS($dsNs, 'ds:KeyInfo');
        $x509DataEl = $dom->createElementNS($dsNs, 'ds:X509Data');
        $x509DataEl->appendChild($dom->createElementNS($dsNs, 'ds:X509Certificate', $cleanCertBody));
        $keyInfoEl->appendChild($x509DataEl);
        $signatureEl->appendChild($keyInfoEl);

        return [
            'signed_xml' => (string) $dom->saveXML(),
            'digest_value' => $digestValue,
        ];
    }
}
