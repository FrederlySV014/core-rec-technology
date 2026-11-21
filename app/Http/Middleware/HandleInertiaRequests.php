<?php

namespace App\Http\Middleware;

use App\Models\User;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Access\Services\PlatformAuthorizationService;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'auth' => fn (): array => [
                'user' => $request->user(),
                'platform' => $this->resolvePlatformContext($request),
                'currentCompany' => $this->resolveCurrentCompanyContext($request),
            ],
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }

    /**
     * Resolve the authenticated user's platform operator status and permissions.
     *
     * @return array{is_operator: bool, permissions: list<string>}
     */
    protected function resolvePlatformContext(Request $request): array
    {
        $user = $request->user();
        if (! $user instanceof User) {
            return [
                'is_operator' => false,
                'permissions' => [],
            ];
        }

        $platformAuth = app(PlatformAuthorizationService::class);
        $permissions = $platformAuth->permissions($user);

        return [
            'is_operator' => $permissions !== [] || $platformAuth->isOperator($user),
            'permissions' => $permissions,
        ];
    }

    /**
     * Resolve the active commercial company context when operating inside /app/{company:slug}.
     *
     * @return array{
     *     id: int,
     *     legal_name: string,
     *     trade_name: string|null,
     *     slug: string,
     *     is_owner: bool,
     *     is_read_only: bool,
     *     validity_status: string,
     *     enabled_modules: list<string>,
     *     effective_permissions: list<string>
     * }|null
     */
    protected function resolveCurrentCompanyContext(Request $request): ?array
    {
        $context = $request->attributes->get('company_context');
        if (! $context instanceof CompanyContext) {
            return null;
        }

        return [
            'id' => $context->company->id,
            'legal_name' => $context->company->legal_name,
            'trade_name' => $context->company->trade_name,
            'slug' => $context->company->slug,
            'is_owner' => (bool) $context->membership->is_owner,
            'is_read_only' => $context->isReadOnly,
            'validity_status' => $context->effectiveLicense->validityStatus->value,
            'enabled_modules' => $context->enabledModuleSlugs,
            'effective_permissions' => $context->effectivePermissionSlugs,
        ];
    }
}
