<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Companies\Models\Company;
use App\Modules\Provisioning\Exceptions\ProvisioningException;
use App\Modules\Provisioning\Services\TenantProvisioningService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Throwable;

class PlatformProvisioningController extends Controller
{
    /**
     * Consult provisioning status without opening commercial connections.
     */
    public function status(Company $company, TenantProvisioningService $service): JsonResponse
    {
        $status = $service->getStatus($company);

        return response()->json([
            'status' => 'success',
            'company' => [
                'id' => $company->id,
                'legal_name' => $company->legal_name,
                'slug' => $company->slug,
            ],
            'provisioning' => $status,
        ]);
    }

    /**
     * Initiate initial provisioning for a company.
     */
    public function provision(Request $request, Company $company, TenantProvisioningService $service): JsonResponse|RedirectResponse
    {
        /** @var User|null $actor */
        $actor = $request->user();

        try {
            $connection = $service->provision($company, $actor);

            if ($request->wantsJson()) {
                return response()->json([
                    'status' => 'success',
                    'message' => 'Base comercial aprovisionada y verificada exitosamente.',
                    'connection' => [
                        'database' => $connection->database,
                        'host' => $connection->host,
                        'port' => $connection->port,
                        'app_username' => $connection->app_username,
                        'schema' => $connection->schema,
                    ],
                ]);
            }

            Inertia::flash('toast', [
                'type' => 'success',
                'message' => "Base comercial [{$connection->database}] aprovisionada y verificada exitosamente.",
            ]);

            return back();
        } catch (ProvisioningException $e) {
            if ($request->wantsJson()) {
                return response()->json([
                    'status' => 'error',
                    'message' => $e->getMessage(),
                ], 422);
            }

            throw ValidationException::withMessages([
                'provisioning' => $e->getMessage(),
            ]);
        } catch (Throwable) {
            if ($request->wantsJson()) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Error inesperado durante el aprovisionamiento técnico.',
                ], 500);
            }

            throw ValidationException::withMessages([
                'provisioning' => 'Error inesperado durante el aprovisionamiento técnico.',
            ]);
        }
    }

    /**
     * Retry a failed or incomplete provisioning for a company.
     */
    public function retry(Request $request, Company $company, TenantProvisioningService $service): JsonResponse|RedirectResponse
    {
        /** @var User|null $actor */
        $actor = $request->user();
        $force = (bool) $request->boolean('force');

        try {
            $connection = $service->retry($company, $actor, force: $force);

            if ($request->wantsJson()) {
                return response()->json([
                    'status' => 'success',
                    'message' => 'Reintento de aprovisionamiento completado y verificado exitosamente.',
                    'connection' => [
                        'database' => $connection->database,
                        'host' => $connection->host,
                        'port' => $connection->port,
                        'app_username' => $connection->app_username,
                        'schema' => $connection->schema,
                    ],
                ]);
            }

            Inertia::flash('toast', [
                'type' => 'success',
                'message' => "Reintento de aprovisionamiento para [{$connection->database}] completado exitosamente.",
            ]);

            return back();
        } catch (ProvisioningException $e) {
            if ($request->wantsJson()) {
                return response()->json([
                    'status' => 'error',
                    'message' => $e->getMessage(),
                ], 422);
            }

            throw ValidationException::withMessages([
                'provisioning' => $e->getMessage(),
            ]);
        } catch (Throwable) {
            if ($request->wantsJson()) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Error inesperado durante el reintento de aprovisionamiento.',
                ], 500);
            }

            throw ValidationException::withMessages([
                'provisioning' => 'Error inesperado durante el reintento de aprovisionamiento.',
            ]);
        }
    }

    /**
     * Run pending commercial migrations on an already-provisioned company database.
     */
    public function migrate(Request $request, Company $company, TenantProvisioningService $service): JsonResponse|RedirectResponse
    {
        /** @var User|null $actor */
        $actor = $request->user();

        try {
            $service->migrateTenantDatabase($company, $actor);

            if ($request->wantsJson()) {
                return response()->json([
                    'status' => 'success',
                    'message' => 'Migraciones comerciales ejecutadas y privilegios asegurados exitosamente.',
                ]);
            }

            Inertia::flash('toast', [
                'type' => 'success',
                'message' => 'Migraciones comerciales ejecutadas y privilegios asegurados exitosamente.',
            ]);

            return back();
        } catch (ProvisioningException $e) {
            if ($request->wantsJson()) {
                return response()->json([
                    'status' => 'error',
                    'message' => $e->getMessage(),
                ], 422);
            }

            throw ValidationException::withMessages([
                'provisioning' => $e->getMessage(),
            ]);
        } catch (Throwable) {
            if ($request->wantsJson()) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Error inesperado al ejecutar las migraciones comerciales.',
                ], 500);
            }

            throw ValidationException::withMessages([
                'provisioning' => 'Error inesperado al ejecutar las migraciones comerciales.',
            ]);
        }
    }
}
