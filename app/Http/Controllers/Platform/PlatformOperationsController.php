<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Access\Services\PlatformAuthorizationService;
use App\Modules\Licensing\Services\PlatformDunningService;
use App\Modules\Provisioning\Services\PlatformFleetOperationsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class PlatformOperationsController extends Controller
{
    public function __construct(
        protected PlatformFleetOperationsService $fleetService,
        protected PlatformDunningService $dunningService,
        protected PlatformAuthorizationService $platformAuth,
    ) {}

    /**
     * Display the SaaS fleet health, multi-tenant migrations, and failed jobs console.
     */
    public function index(Request $request): Response|JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $overview = $this->fleetService->getHealthOverview();

        $payload = array_merge($overview, [
            'can' => [
                'manage_provisioning' => $this->platformAuth->can($actor, 'platform.provisioning.manage'),
                'retry_provisioning' => $this->platformAuth->can($actor, 'platform.provisioning.retry'),
                'manage_billing' => $this->platformAuth->can($actor, 'platform.billing.manage'),
            ],
        ]);

        if ($request->wantsJson()) {
            return response()->json($payload);
        }

        return Inertia::render('platform/operations/index', $payload);
    }

    /**
     * Run tenant ERP migrations across all Ready commercial databases.
     */
    public function migrateFleet(Request $request): RedirectResponse|JsonResponse
    {
        $result = $this->fleetService->migrateAllReadyTenants($request->user());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'result' => $result,
            ]);
        }

        Inertia::flash('toast', [
            'type' => $result['failed'] > 0 ? 'warning' : 'success',
            'message' => sprintf(
                'Migración masiva finalizada: %d exitosa(s) de %d base(s) Ready (%d error(es)).',
                $result['succeeded'],
                $result['total'],
                $result['failed']
            ),
        ]);

        return back();
    }

    /**
     * Trigger B2B dunning reminders and grace-expiry auto-suspensions on demand.
     */
    public function runDunning(Request $request): RedirectResponse|JsonResponse
    {
        $result = $this->dunningService->runDunningCycle($request->user());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'result' => $result,
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => sprintf(
                'Dunning B2B ejecutado: %d recordatorio(s), %d aviso(s) en mora y %d suspensión(es) automática(s).',
                $result['reminders_sent'],
                $result['overdue_notices_sent'],
                $result['companies_suspended']
            ),
        ]);

        return back();
    }

    /**
     * Retry a failed background job by UUID.
     */
    public function retryFailedJob(Request $request, string $uuid): RedirectResponse|JsonResponse
    {
        $this->fleetService->retryFailedJob($uuid, $request->user());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Job reencolado para reintento.',
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Job [{$uuid}] reencolado para reintento.",
        ]);

        return back();
    }

    /**
     * Discard a failed background job by UUID.
     */
    public function forgetFailedJob(Request $request, string $uuid): RedirectResponse|JsonResponse
    {
        $this->fleetService->forgetFailedJob($uuid, $request->user());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Job fallido descartado del historial.',
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Job [{$uuid}] descartado exitosamente.",
        ]);

        return back();
    }
}
