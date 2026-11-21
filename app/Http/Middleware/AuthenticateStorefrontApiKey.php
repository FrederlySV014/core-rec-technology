<?php

namespace App\Http\Middleware;

use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Licensing\Enums\LicenseValidityStatus;
use App\Modules\Licensing\Services\LicenseResolverService;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Storefront\Models\StorefrontApiKey;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateStorefrontApiKey
{
    public function __construct(
        protected LicenseResolverService $licenseResolver,
        protected TenantConnectionManager $tenantConnectionManager
    ) {}

    /**
     * Authenticate external Storefront API request via Bearer token or X-Storefront-Key header,
     * validate active company + storefront_api license, and connect the isolated tenant database.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $rawToken = $request->bearerToken() ?: $request->header('X-Storefront-Key');

        if (! is_string($rawToken) || trim($rawToken) === '') {
            return response()->json([
                'status' => 'error',
                'message' => 'Credencial de API Storefront requerida (Authorization: Bearer <token>).',
            ], 401);
        }

        $keyHash = hash('sha256', trim($rawToken));

        /** @var StorefrontApiKey|null $apiKey */
        $apiKey = StorefrontApiKey::with('company')
            ->where('key_hash', $keyHash)
            ->first();

        if (! $apiKey || ! $apiKey->is_active || $apiKey->isExpired()) {
            return response()->json([
                'status' => 'error',
                'message' => 'Credencial de API Storefront inválida, revocada o expirada.',
            ], 401);
        }

        /** @var Company $company */
        $company = $apiKey->company;
        if ($company->administrative_status !== CompanyStatus::Active) {
            return response()->json([
                'status' => 'error',
                'message' => 'La empresa asociada a esta credencial no se encuentra activa.',
            ], 403);
        }

        if ($company->technical_provisioning_status !== ProvisioningStatus::Ready) {
            return response()->json([
                'status' => 'error',
                'message' => 'La base de datos comercial de la empresa aún no está aprovisionada.',
            ], 503);
        }

        $effectiveLicense = $this->licenseResolver->resolveEffectiveLicense($company);
        $validity = $effectiveLicense->validityStatus;

        if ($validity !== LicenseValidityStatus::Active && $validity !== LicenseValidityStatus::GracePeriod) {
            return response()->json([
                'status' => 'error',
                'message' => 'La licencia comercial de la empresa no se encuentra vigente.',
            ], 403);
        }

        if (! in_array('storefront_api', $effectiveLicense->enabledModuleSlugs, true)) {
            return response()->json([
                'status' => 'error',
                'message' => 'El módulo de Integración Tienda Virtual (storefront_api) no está habilitado en la licencia vigente.',
            ], 403);
        }

        $isMutation = ! in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true);
        if ($isMutation && $effectiveLicense->isReadOnly) {
            return response()->json([
                'status' => 'error',
                'message' => 'La empresa se encuentra en periodo de gracia (solo lectura); no se pueden registrar pedidos online.',
            ], 403);
        }

        $apiKey->forceFill(['last_used_at' => now()])->saveQuietly();

        $this->tenantConnectionManager->connect($company);

        $request->attributes->set('storefront_company', $company);
        $request->attributes->set('storefront_key', $apiKey);

        return $next($request);
    }

    /**
     * Always disconnect and purge the tenant connection after the API response is sent.
     */
    public function terminate(Request $request, Response $response): void
    {
        $this->tenantConnectionManager->disconnect();
    }
}
