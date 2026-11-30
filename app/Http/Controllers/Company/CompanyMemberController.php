<?php

namespace App\Http\Controllers\Company;

use App\Http\Controllers\Controller;
use App\Modules\Access\DTOs\CompanyContext;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Services\CompanyRoleService;
use App\Modules\Companies\Models\Company;
use App\Modules\Companies\Models\CompanyLocation;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Models\CompanyInvitation;
use App\Modules\Identity\Models\CompanyOwnershipTransfer;
use App\Modules\Identity\Models\Membership;
use App\Modules\Identity\Services\CompanyMemberService;
use App\Modules\Licensing\Enums\LicenseValidityStatus;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CompanyMemberController extends Controller
{
    public function __construct(
        protected CompanyMemberService $memberService,
        protected CompanyRoleService $roleService
    ) {}

    /**
     * Display a listing of members and pending invitations for the company.
     */
    public function index(Request $request): Response|JsonResponse
    {
        /** @var CompanyContext $context */
        $context = $request->attributes->get('company_context');
        $company = $context->company;
        $currentUserId = $request->user()?->id;

        $statusPriority = [
            MembershipStatus::Active->value => 0,
            MembershipStatus::Suspended->value => 1,
            MembershipStatus::Revoked->value => 2,
        ];

        $membershipRecords = Membership::where('company_id', $company->id)
            ->with(['user', 'roles.permissions', 'defaultLocation:id,name,code,is_primary'])
            ->get()
            ->sortBy([
                fn (Membership $m): int => $m->is_owner ? 0 : 1,
                fn (Membership $m): int => $statusPriority[$m->status->value] ?? 9,
                fn (Membership $m): int => $m->id,
            ]);

        $activeMembersCount = $membershipRecords->where('status', MembershipStatus::Active)->count();
        $suspendedMembersCount = $membershipRecords->where('status', MembershipStatus::Suspended)->count();
        $revokedMembersCount = $membershipRecords->where('status', MembershipStatus::Revoked)->count();

        $members = $membershipRecords
            ->map(function (Membership $m) use ($currentUserId): array {
                $defaultLoc = $m->defaultLocation;

                return [
                    'id' => $m->id,
                    'is_owner' => (bool) $m->is_owner,
                    'is_current_user' => $currentUserId !== null && $m->user_id === $currentUserId,
                    'default_location_id' => $m->default_location_id,
                    'default_location' => $defaultLoc !== null ? [
                        'id' => $defaultLoc->id,
                        'name' => $defaultLoc->name,
                        'code' => $defaultLoc->code,
                        'is_primary' => (bool) $defaultLoc->is_primary,
                    ] : null,
                    'user' => [
                        'id' => $m->user->id,
                        'name' => $m->user->name,
                        'email' => $m->user->email,
                        'email_verified' => $m->user->hasVerifiedEmail(),
                        'two_factor_enabled' => $m->user->hasEnabledTwoFactorAuthentication() && $m->user->two_factor_confirmed_at !== null,
                    ],
                    'status' => $m->status->value,
                    'joined_at' => $m->created_at?->toIso8601String(),
                    'roles' => $m->roles->map(fn ($r) => [
                        'id' => $r->id,
                        'name' => $r->name,
                        'slug' => $r->slug,
                        'is_system' => $r->is_system,
                    ])->values()->all(),
                ];
            })
            ->values()
            ->all();

        $pendingTransfer = CompanyOwnershipTransfer::where('company_id', $company->id)
            ->where('status', 'pending')
            ->with(['currentOwner', 'targetUser'])
            ->first();

        $pendingTransferData = $pendingTransfer ? [
            'id' => $pendingTransfer->id,
            'target_user' => [
                'id' => $pendingTransfer->targetUser->id,
                'name' => $pendingTransfer->targetUser->name,
                'email' => $pendingTransfer->targetUser->email,
            ],
            'current_owner' => [
                'id' => $pendingTransfer->currentOwner->id,
                'name' => $pendingTransfer->currentOwner->name,
            ],
            'expires_at' => $pendingTransfer->expires_at->toIso8601String(),
        ] : null;

        $invitations = CompanyInvitation::where('company_id', $company->id)
            ->whereIn('status', ['pending', 'expired', 'cancelled'])
            ->with(['invitedBy', 'defaultLocation:id,name,code'])
            ->orderByDesc('id')
            ->get()
            ->map(function (CompanyInvitation $inv): array {
                $defaultLoc = $inv->defaultLocation;

                return [
                    'id' => $inv->id,
                    'email' => $inv->email,
                    'status' => $inv->isExpired() && $inv->status === 'pending' ? 'expired' : $inv->status,
                    'expires_at' => $inv->expires_at->toIso8601String(),
                    'role_ids' => $inv->role_ids,
                    'default_location_id' => $inv->default_location_id,
                    'default_location_name' => $defaultLoc?->name,
                    'invited_by' => $inv->invitedBy?->name,
                ];
            })
            ->values()
            ->all();

        $pendingInvitationsCount = collect($invitations)->where('status', 'pending')->count();
        $occupiedSeats = $activeMembersCount + $pendingInvitationsCount;
        $maxUsers = $context->effectiveLicense->license?->max_users;

        $limits = [
            'active_members_count' => $activeMembersCount,
            'suspended_members_count' => $suspendedMembersCount,
            'revoked_members_count' => $revokedMembersCount,
            'pending_invitations_count' => $pendingInvitationsCount,
            'occupied_seats' => $occupiedSeats,
            'max_users' => $maxUsers,
            'can_invite_more' => $maxUsers === null || $maxUsers <= 0 || $occupiedSeats < $maxUsers,
        ];

        $locations = CompanyLocation::where('company_id', $company->id)
            ->where('is_active', true)
            ->orderByDesc('is_primary')
            ->orderBy('name')
            ->get(['id', 'name', 'code', 'is_primary'])
            ->map(fn (CompanyLocation $loc): array => [
                'id' => $loc->id,
                'name' => $loc->name,
                'code' => $loc->code,
                'is_primary' => (bool) $loc->is_primary,
            ])
            ->values()
            ->all();

        $availableRoles = CompanyRole::where('company_id', $company->id)
            ->with('permissions')
            ->get()
            ->map(fn ($r) => [
                'id' => $r->id,
                'name' => $r->name,
                'slug' => $r->slug,
                'is_system' => $r->is_system,
                'description' => $r->description,
            ])
            ->values()
            ->all();

        $isCurrentUserOwner = (bool) $context->membership->is_owner;

        $permissions = [
            'can_invite' => $context->hasPermission('commercial.members.invite'),
            'can_assign_roles' => $context->hasPermission('commercial.members.assign_roles'),
            'can_suspend' => $context->hasPermission('commercial.members.suspend'),
            'can_reactivate' => $context->hasPermission('commercial.members.reactivate'),
            'can_revoke' => $context->hasPermission('commercial.members.revoke'),
            'can_transfer_ownership' => $isCurrentUserOwner && $context->hasPermission('commercial.ownership.transfer'),
            'is_expired' => $context->effectiveLicense->validityStatus === LicenseValidityStatus::Expired,
        ];

        if ($request->wantsJson()) {
            return response()->json([
                'members' => $members,
                'invitations' => $invitations,
                'availableRoles' => $availableRoles,
                'locations' => $locations,
                'limits' => $limits,
                'permissions' => $permissions,
                'pendingTransfer' => $pendingTransferData,
                'isCurrentUserOwner' => $isCurrentUserOwner,
            ]);
        }

        return Inertia::render('company/members/index', [
            'company' => [
                'name' => $company->legal_name,
                'slug' => $company->slug,
            ],
            'members' => $members,
            'invitations' => $invitations,
            'availableRoles' => $availableRoles,
            'locations' => $locations,
            'limits' => $limits,
            'permissions' => $permissions,
            'pendingTransfer' => $pendingTransferData,
            'isCurrentUserOwner' => $isCurrentUserOwner,
        ]);
    }

    /**
     * Invite a user to the company by email.
     */
    public function invite(Request $request): RedirectResponse|JsonResponse
    {
        /** @var CompanyContext $context */
        $context = $request->attributes->get('company_context');
        $company = $context->company;

        $validated = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
            'role_ids' => ['required', 'array', 'min:1'],
            'role_ids.*' => ['integer', 'exists:company_roles,id'],
            'default_location_id' => ['nullable', 'integer'],
        ]);

        $defaultLocationId = isset($validated['default_location_id'])
            ? (int) $validated['default_location_id']
            : null;

        $result = $this->memberService->createInvitation(
            company: $company,
            email: $validated['email'],
            roleIds: $validated['role_ids'],
            actor: $request->user(),
            defaultLocationId: $defaultLocationId
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Invitación enviada exitosamente por correo electrónico.',
                'invitation_id' => $result['invitation']->id,
            ], 201);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Invitación enviada por correo electrónico a {$validated['email']}.",
        ]);

        return back();
    }

    /**
     * Resend an invitation.
     */
    public function resend(Request $request, Company $company, int $invitationId): RedirectResponse|JsonResponse
    {
        $result = $this->memberService->resendInvitation($company, $invitationId, $request->user());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Invitación reenviada exitosamente por correo electrónico.',
                'invitation_id' => $result['invitation']->id,
            ]);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Invitación reenviada por correo electrónico con enlace renovado.',
        ]);

        return back();
    }

    /**
     * Cancel a pending invitation.
     */
    public function cancel(Request $request, Company $company, int $invitationId): RedirectResponse|JsonResponse
    {
        $this->memberService->cancelInvitation($company, $invitationId, $request->user());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Invitación cancelada.',
            ]);
        }

        Inertia::flash('toast', ['type' => 'success', 'message' => 'Invitación cancelada.']);

        return back();
    }

    /**
     * Suspend or reactivate a member in the company.
     */
    public function toggleSuspension(Request $request, Company $company, Membership $membership): RedirectResponse|JsonResponse
    {
        if ($membership->company_id !== $company->id) {
            abort(404);
        }

        /** @var CompanyContext $context */
        $context = $request->attributes->get('company_context');

        if ($membership->status === MembershipStatus::Suspended) {
            if (! $context->hasPermission('commercial.members.reactivate')) {
                abort(403, 'No tiene autorización para reactivar miembros en la empresa.');
            }
            $this->memberService->reactivateMembership($company, $membership, $request->user());
            $message = 'Membresía reactivada exitosamente.';
        } else {
            if (! $context->hasPermission('commercial.members.suspend')) {
                abort(403, 'No tiene autorización para suspender miembros en la empresa.');
            }
            $this->memberService->suspendMembership($company, $membership, $request->user());
            $message = 'Membresía suspendida exitosamente.';
        }

        if ($request->wantsJson()) {
            return response()->json(['status' => 'ok', 'message' => $message]);
        }

        Inertia::flash('toast', ['type' => 'success', 'message' => $message]);

        return back();
    }

    /**
     * Revoke a membership entirely from the company.
     */
    public function destroy(Request $request, Company $company, Membership $membership): RedirectResponse|JsonResponse
    {
        if ($membership->company_id !== $company->id) {
            abort(404);
        }

        $this->memberService->revokeMembership($company, $membership, $request->user());

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Membresía revocada exitosamente.',
            ]);
        }

        Inertia::flash('toast', ['type' => 'success', 'message' => 'Membresía revocada exitosamente.']);

        return back();
    }

    /**
     * Update roles (and optionally default branch) assigned to a member.
     */
    public function updateRoles(Request $request, Company $company, Membership $membership): RedirectResponse|JsonResponse
    {
        if ($membership->company_id !== $company->id) {
            abort(404);
        }

        $validated = $request->validate([
            'role_ids' => ['required', 'array', 'min:1'],
            'role_ids.*' => ['integer', 'exists:company_roles,id'],
            'default_location_id' => ['nullable', 'integer'],
        ]);

        $updateLocation = $request->exists('default_location_id');
        $defaultLocationId = isset($validated['default_location_id'])
            ? (int) $validated['default_location_id']
            : null;

        $this->memberService->assignRoles(
            company: $company,
            membership: $membership,
            roleIds: $validated['role_ids'],
            actor: $request->user(),
            defaultLocationId: $defaultLocationId,
            updateLocation: $updateLocation
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Roles de membresía actualizados.',
            ]);
        }

        Inertia::flash('toast', ['type' => 'success', 'message' => 'Roles de membresía actualizados exitosamente.']);

        return back();
    }

    /**
     * Update the default operational branch assigned to a member.
     */
    public function updateLocation(Request $request, Company $company, Membership $membership): RedirectResponse|JsonResponse
    {
        if ($membership->company_id !== $company->id) {
            abort(404);
        }

        $validated = $request->validate([
            'default_location_id' => ['nullable', 'integer'],
        ]);

        $defaultLocationId = isset($validated['default_location_id'])
            ? (int) $validated['default_location_id']
            : null;

        $this->memberService->updateDefaultLocation(
            company: $company,
            membership: $membership,
            defaultLocationId: $defaultLocationId,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Sede asignada actualizada correctamente.',
            ]);
        }

        Inertia::flash('toast', ['type' => 'success', 'message' => 'Sede asignada actualizada correctamente.']);

        return back();
    }
}
