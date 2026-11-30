import { Head, router, setLayoutProps, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    Building2,
    Crown,
    Mail,
    MapPin,
    RefreshCw,
    Search,
    UserCheck,
    UserPlus,
    UserX,
    Users,
    XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEventHandler } from 'react';
import { toast } from 'sonner';
import { EditMemberDialog } from '@/components/company/members/edit-member-dialog';
import { InviteMemberDialog } from '@/components/company/members/invite-member-dialog';
import type {
    CompanyInvitationItem,
    CompanyLocationOption,
    CompanyMemberItem,
    CompanyRoleOption,
    MemberLimits,
    MemberPermissions,
    PendingOwnershipTransfer,
} from '@/components/company/members/types';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { workspace } from '@/routes/company';
import {
    destroy as destroyMemberRoute,
    index as membersIndexRoute,
} from '@/routes/company/members';
import {
    cancel as cancelInvitationRoute,
    resend as resendInvitationRoute,
} from '@/routes/company/members/invitations';
import { toggle as toggleSuspensionRoute } from '@/routes/company/members/suspension';
import {
    cancel as cancelTransferRoute,
    initiate as initiateTransferRoute,
} from '@/routes/company/ownership-transfers';

type ConfirmAction =
    | { type: 'suspend'; member: CompanyMemberItem }
    | { type: 'revoke'; member: CompanyMemberItem }
    | { type: 'cancel_invitation'; invitation: CompanyInvitationItem }
    | { type: 'cancel_transfer' }
    | null;

type StatusFilter = 'all' | 'active' | 'suspended' | 'revoked';

interface Props {
    company: {
        name: string;
        slug: string;
    };
    members: CompanyMemberItem[];
    invitations: CompanyInvitationItem[];
    availableRoles: CompanyRoleOption[];
    locations?: CompanyLocationOption[];
    limits?: MemberLimits;
    permissions?: MemberPermissions;
    pendingTransfer?: PendingOwnershipTransfer | null;
    isCurrentUserOwner?: boolean;
}

export default function CompanyMembersIndex({
    company,
    members,
    invitations,
    availableRoles,
    locations = [],
    limits,
    permissions = {
        can_invite: true,
        can_assign_roles: true,
        can_suspend: true,
        can_reactivate: true,
        can_revoke: true,
        can_transfer_ownership: false,
        is_expired: false,
    },
    pendingTransfer,
    isCurrentUserOwner = false,
}: Props) {
    const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
    const [editingMember, setEditingMember] =
        useState<CompanyMemberItem | null>(null);
    const [transferModalMember, setTransferModalMember] =
        useState<CompanyMemberItem | null>(null);
    const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
    const [busyAction, setBusyAction] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

    const transferForm = useForm({
        target_user_id: 0,
    });

    useEffect(() => {
        setLayoutProps({
            breadcrumbs: [
                { title: company.name, href: workspace.url(company.slug) },
                {
                    title: 'Miembros e Invitaciones',
                    href: membersIndexRoute.url(company.slug),
                },
            ],
        });
    }, [company.name, company.slug]);

    const computedLimits: MemberLimits = limits ?? {
        active_members_count: members.filter((m) => m.status === 'active')
            .length,
        suspended_members_count: members.filter(
            (m) => m.status === 'suspended',
        ).length,
        revoked_members_count: members.filter((m) => m.status === 'revoked')
            .length,
        pending_invitations_count: invitations.filter(
            (i) => i.status === 'pending',
        ).length,
        occupied_seats:
            members.filter((m) => m.status === 'active').length +
            invitations.filter((i) => i.status === 'pending').length,
        max_users: null,
        can_invite_more: true,
    };

    const filteredMembers = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();

        return members.filter((member) => {
            if (statusFilter !== 'all' && member.status !== statusFilter) {
                return false;
            }
            if (!q) {
                return true;
            }
            return (
                member.user.name.toLowerCase().includes(q) ||
                member.user.email.toLowerCase().includes(q) ||
                (member.default_location?.name ?? '').toLowerCase().includes(q)
            );
        });
    }, [members, searchQuery, statusFilter]);

    const handleResendInvite = (invitation: CompanyInvitationItem) => {
        router.post(
            resendInvitationRoute.url({
                company: company.slug,
                invitationId: invitation.id,
            }),
            {},
            {
                preserveScroll: true,
                onSuccess: () =>
                    toast.success(`Invitación reenviada a ${invitation.email}.`),
                onError: (errors) =>
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo reenviar la invitación.',
                    ),
            },
        );
    };

    const handleOpenTransferModal = (member: CompanyMemberItem) => {
        setTransferModalMember(member);
        transferForm.clearErrors();
        transferForm.setData('target_user_id', member.user.id);
    };

    const handleInitiateTransfer: FormEventHandler = (e) => {
        e.preventDefault();
        if (!transferModalMember) {
            return;
        }

        transferForm.post(initiateTransferRoute.url(company.slug), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Solicitud de transferencia enviada.');
                setTransferModalMember(null);
            },
            onError: (errors) => {
                toast.error(
                    Object.values(errors)[0] ??
                        'No se pudo iniciar la transferencia.',
                );
            },
        });
    };

    const executeConfirmAction = () => {
        if (!confirmAction) {
            return;
        }
        setBusyAction(true);

        const commonCallbacks = {
            preserveScroll: true,
            onFinish: () => setBusyAction(false),
            onError: (errors: Record<string, string>) => {
                toast.error(
                    Object.values(errors)[0] ??
                        'No se pudo completar la operación.',
                );
            },
        };

        if (confirmAction.type === 'suspend') {
            const target = confirmAction.member;
            const wasSuspended = target.status === 'suspended';
            router.post(
                toggleSuspensionRoute.url({
                    company: company.slug,
                    membership: target.id,
                }),
                {},
                {
                    ...commonCallbacks,
                    onSuccess: () => {
                        toast.success(
                            wasSuspended
                                ? `Membresía de ${target.user.email} reactivada.`
                                : `Membresía de ${target.user.email} suspendida.`,
                        );
                        setConfirmAction(null);
                    },
                },
            );
            return;
        }

        if (confirmAction.type === 'revoke') {
            const target = confirmAction.member;
            router.delete(
                destroyMemberRoute.url({
                    company: company.slug,
                    membership: target.id,
                }),
                {
                    ...commonCallbacks,
                    onSuccess: () => {
                        toast.success(
                            `Membresía de ${target.user.email} revocada.`,
                        );
                        setConfirmAction(null);
                    },
                },
            );
            return;
        }

        if (confirmAction.type === 'cancel_invitation') {
            const inv = confirmAction.invitation;
            router.delete(
                cancelInvitationRoute.url({
                    company: company.slug,
                    invitationId: inv.id,
                }),
                {
                    ...commonCallbacks,
                    onSuccess: () => {
                        toast.success(`Invitación a ${inv.email} cancelada.`);
                        setConfirmAction(null);
                    },
                },
            );
            return;
        }

        if (confirmAction.type === 'cancel_transfer') {
            router.post(
                cancelTransferRoute.url(company.slug),
                {},
                {
                    ...commonCallbacks,
                    onSuccess: () => {
                        toast.success(
                            'Transferencia de titularidad cancelada.',
                        );
                        setConfirmAction(null);
                    },
                },
            );
        }
    };

    const seatUsagePercent =
        computedLimits.max_users && computedLimits.max_users > 0
            ? Math.min(
                  100,
                  Math.round(
                      (computedLimits.occupied_seats /
                          computedLimits.max_users) *
                          100,
                  ),
              )
            : 0;

    return (
        <>
            <Head title={`Miembros - ${company.name}`} />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col items-start justify-between gap-4 border-b pb-4 sm:flex-row sm:items-center">
                    <div>
                        <div className="flex items-center gap-2">
                            <Building2 className="h-5 w-5 text-primary" />
                            <h1 className="text-2xl font-bold tracking-tight">
                                Miembros de la Empresa
                            </h1>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            Gestiona accesos, roles comerciales, sedes
                            asignadas e invitaciones en {company.name}.
                        </p>
                    </div>

                    {permissions.can_invite && !permissions.is_expired && (
                        <Button
                            onClick={() => setInviteDialogOpen(true)}
                            className="gap-1.5"
                        >
                            <UserPlus className="h-4 w-4" />
                            Invitar Miembro
                        </Button>
                    )}
                </div>

                {/* Expired license security mode banner */}
                {permissions.is_expired && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
                        <p className="flex items-center gap-2 text-sm font-semibold">
                            <AlertTriangle className="h-4 w-4" />
                            Licencia Vencida — Modo Contingencia de Seguridad
                        </p>
                        <p className="mt-0.5">
                            Puedes consultar miembros y suspender o revocar
                            accesos por seguridad. Emitir nuevas invitaciones,
                            reactivar miembros o ampliar roles está pausado
                            hasta renovar la suscripción.
                        </p>
                    </div>
                )}

                {/* Seats Capacity Card */}
                <Card>
                    <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <Users className="h-4 w-4 text-primary" />
                                <span className="text-sm font-semibold">
                                    Asientos Ocupados de Licencia:
                                </span>
                                <Badge variant="secondary" className="font-mono">
                                    {computedLimits.occupied_seats} /{' '}
                                    {computedLimits.max_users ?? 'Ilimitados'}
                                </Badge>
                            </div>
                            {computedLimits.max_users &&
                                computedLimits.max_users > 0 && (
                                    <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-muted">
                                        <div
                                            className={`h-full transition-all ${
                                                computedLimits.can_invite_more
                                                    ? 'bg-primary'
                                                    : 'bg-amber-500'
                                            }`}
                                            style={{
                                                width: `${seatUsagePercent}%`,
                                            }}
                                        />
                                    </div>
                                )}
                            <p className="text-xs text-muted-foreground">
                                {computedLimits.active_members_count} activo(s)
                                • {computedLimits.pending_invitations_count}{' '}
                                invitación(es) pendiente(s) •{' '}
                                {computedLimits.suspended_members_count}{' '}
                                suspendido(s)
                            </p>
                        </div>

                        <div className="relative w-full sm:w-72">
                            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Buscar por nombre, correo o sede..."
                                className="pl-9"
                            />
                        </div>
                    </CardContent>
                </Card>

                {/* Pending Ownership Transfer Banner */}
                {pendingTransfer && (
                    <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-amber-900 sm:flex-row sm:items-center dark:text-amber-200">
                        <div className="flex items-start gap-3">
                            <Crown className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                            <div>
                                <p className="text-sm font-semibold">
                                    Transferencia de Titularidad en Curso
                                </p>
                                <p className="mt-0.5 text-xs">
                                    Solicitud emitida para{' '}
                                    <strong>
                                        {pendingTransfer.target_user.name}
                                    </strong>{' '}
                                    ({pendingTransfer.target_user.email}). Vence
                                    el{' '}
                                    {new Date(
                                        pendingTransfer.expires_at,
                                    ).toLocaleString()}
                                    .
                                </p>
                            </div>
                        </div>
                        {isCurrentUserOwner && (
                            <Button
                                size="sm"
                                variant="outline"
                                className="border-amber-600 text-amber-700 hover:bg-amber-100 dark:border-amber-400 dark:text-amber-300 dark:hover:bg-amber-950"
                                onClick={() =>
                                    setConfirmAction({
                                        type: 'cancel_transfer',
                                    })
                                }
                            >
                                Cancelar Solicitud
                            </Button>
                        )}
                    </div>
                )}

                {/* Status Filter Pills */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant={
                                statusFilter === 'all' ? 'default' : 'outline'
                            }
                            onClick={() => setStatusFilter('all')}
                        >
                            Todos ({members.length})
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant={
                                statusFilter === 'active'
                                    ? 'default'
                                    : 'outline'
                            }
                            onClick={() => setStatusFilter('active')}
                        >
                            Activos ({computedLimits.active_members_count})
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant={
                                statusFilter === 'suspended'
                                    ? 'default'
                                    : 'outline'
                            }
                            onClick={() => setStatusFilter('suspended')}
                        >
                            Suspendidos ({computedLimits.suspended_members_count})
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant={
                                statusFilter === 'revoked'
                                    ? 'default'
                                    : 'outline'
                            }
                            onClick={() => setStatusFilter('revoked')}
                        >
                            Revocados ({computedLimits.revoked_members_count})
                        </Button>
                    </div>
                </div>

                {/* Members List */}
                <div className="space-y-3">
                    {filteredMembers.length > 0 ? (
                        <div className="grid gap-3">
                            {filteredMembers.map((member) => {
                                const isRevoked = member.status === 'revoked';
                                const isSuspended =
                                    member.status === 'suspended';

                                return (
                                    <Card
                                        key={member.id}
                                        className={
                                            isRevoked
                                                ? 'border-muted bg-muted/30 opacity-75'
                                                : isSuspended
                                                  ? 'border-amber-500/40 bg-amber-500/5'
                                                  : ''
                                        }
                                    >
                                        <CardHeader className="flex flex-col items-start justify-between gap-3 space-y-0 pb-3 sm:flex-row sm:items-center">
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <CardTitle className="text-base font-semibold">
                                                        {member.user.name}
                                                    </CardTitle>
                                                    {member.is_owner && (
                                                        <Badge className="gap-1 border-0 bg-amber-600 text-white hover:bg-amber-700">
                                                            <Crown className="h-3 w-3" />
                                                            Propietario Titular
                                                        </Badge>
                                                    )}
                                                    {isRevoked ? (
                                                        <Badge variant="destructive">
                                                            Revocada
                                                        </Badge>
                                                    ) : isSuspended ? (
                                                        <Badge
                                                            variant="outline"
                                                            className="border-amber-500 text-amber-700 dark:text-amber-300"
                                                        >
                                                            Suspendida
                                                        </Badge>
                                                    ) : (
                                                        <Badge
                                                            variant="secondary"
                                                            className="border-emerald-200 bg-emerald-50 text-emerald-700"
                                                        >
                                                            Activo
                                                        </Badge>
                                                    )}
                                                </div>
                                                <CardDescription className="mt-0.5 flex flex-wrap items-center gap-3">
                                                    <span>
                                                        {member.user.email}
                                                    </span>
                                                    {member.default_location && (
                                                        <span className="inline-flex items-center gap-1 text-xs text-foreground">
                                                            <MapPin className="h-3 w-3 text-emerald-600" />
                                                            {
                                                                member
                                                                    .default_location
                                                                    .name
                                                            }
                                                        </span>
                                                    )}
                                                </CardDescription>
                                            </div>

                                            {!isRevoked && (
                                                <div className="flex flex-wrap items-center gap-2">
                                                    {permissions.can_transfer_ownership &&
                                                        !permissions.is_expired &&
                                                        !member.is_owner &&
                                                        member.status ===
                                                            'active' &&
                                                        !pendingTransfer && (
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                className="gap-1 border-amber-500/50 text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950"
                                                                onClick={() =>
                                                                    handleOpenTransferModal(
                                                                        member,
                                                                    )
                                                                }
                                                            >
                                                                <Crown className="h-3.5 w-3.5" />
                                                                Transferir
                                                                Titularidad
                                                            </Button>
                                                        )}

                                                    {permissions.can_assign_roles &&
                                                        (!member.is_owner ||
                                                            locations.length >
                                                                0) &&
                                                        (!member.is_current_user ||
                                                            locations.length >
                                                                0) && (
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() =>
                                                                    setEditingMember(
                                                                        member,
                                                                    )
                                                                }
                                                            >
                                                                {member.is_owner ||
                                                                member.is_current_user
                                                                    ? 'Sede'
                                                                    : 'Roles y Sede'}
                                                            </Button>
                                                        )}

                                                    {!member.is_owner &&
                                                        !member.is_current_user && (
                                                            <>
                                                                {isSuspended &&
                                                                    permissions.can_reactivate &&
                                                                    !permissions.is_expired && (
                                                                        <Button
                                                                            variant="outline"
                                                                            size="sm"
                                                                            onClick={() =>
                                                                                setConfirmAction(
                                                                                    {
                                                                                        type: 'suspend',
                                                                                        member,
                                                                                    },
                                                                                )
                                                                            }
                                                                        >
                                                                            <UserCheck className="mr-1 h-3.5 w-3.5 text-emerald-600" />
                                                                            Reactivar
                                                                        </Button>
                                                                    )}

                                                                {!isSuspended &&
                                                                    permissions.can_suspend && (
                                                                        <Button
                                                                            variant="outline"
                                                                            size="sm"
                                                                            onClick={() =>
                                                                                setConfirmAction(
                                                                                    {
                                                                                        type: 'suspend',
                                                                                        member,
                                                                                    },
                                                                                )
                                                                            }
                                                                        >
                                                                            <UserX className="mr-1 h-3.5 w-3.5 text-amber-600" />
                                                                            Suspender
                                                                        </Button>
                                                                    )}

                                                                {permissions.can_revoke && (
                                                                    <Button
                                                                        variant="destructive"
                                                                        size="sm"
                                                                        onClick={() =>
                                                                            setConfirmAction(
                                                                                {
                                                                                    type: 'revoke',
                                                                                    member,
                                                                                },
                                                                            )
                                                                        }
                                                                    >
                                                                        Revocar
                                                                    </Button>
                                                                )}
                                                            </>
                                                        )}
                                                </div>
                                            )}
                                        </CardHeader>
                                        <CardContent>
                                            <div className="flex flex-wrap gap-2">
                                                {member.roles.map((r) => (
                                                    <Badge
                                                        key={r.id}
                                                        variant="outline"
                                                        className="text-xs"
                                                    >
                                                        {r.name}
                                                    </Badge>
                                                ))}
                                            </div>
                                        </CardContent>
                                    </Card>
                                );
                            })}
                        </div>
                    ) : (
                        <Card>
                            <CardContent className="py-10 text-center text-sm text-muted-foreground">
                                No hay miembros que coincidan con los filtros
                                aplicados.
                            </CardContent>
                        </Card>
                    )}
                </div>

                {/* Invitations Section */}
                {invitations.length > 0 && (
                    <div className="space-y-3 pt-2">
                        <h2 className="text-lg font-semibold tracking-tight">
                            Invitaciones ({invitations.length})
                        </h2>

                        <div className="grid gap-3">
                            {invitations.map((inv) => {
                                const canResend =
                                    permissions.can_invite &&
                                    !permissions.is_expired &&
                                    ['pending', 'expired', 'cancelled'].includes(
                                        inv.status,
                                    );

                                return (
                                    <Card
                                        key={inv.id}
                                        className="border-dashed"
                                    >
                                        <CardHeader className="flex flex-col items-start justify-between gap-3 space-y-0 py-3 sm:flex-row sm:items-center">
                                            <div className="flex items-center gap-3">
                                                <div className="rounded-full bg-muted p-2">
                                                    <Mail className="h-4 w-4 text-muted-foreground" />
                                                </div>
                                                <div>
                                                    <p className="text-sm font-medium">
                                                        {inv.email}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground">
                                                        Expira:{' '}
                                                        {new Date(
                                                            inv.expires_at,
                                                        ).toLocaleDateString()}
                                                        {inv.default_location_name
                                                            ? ` • Sede: ${inv.default_location_name}`
                                                            : ''}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2">
                                                <Badge
                                                    variant={
                                                        inv.status === 'pending'
                                                            ? 'secondary'
                                                            : inv.status ===
                                                                'accepted'
                                                              ? 'default'
                                                              : 'destructive'
                                                    }
                                                >
                                                    {inv.status === 'pending'
                                                        ? 'Pendiente'
                                                        : inv.status ===
                                                            'accepted'
                                                          ? 'Aceptada'
                                                          : inv.status ===
                                                              'expired'
                                                            ? 'Expirada'
                                                            : 'Cancelada'}
                                                </Badge>

                                                {canResend && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() =>
                                                            handleResendInvite(
                                                                inv,
                                                            )
                                                        }
                                                        title="Reenviar invitación con nuevo enlace"
                                                    >
                                                        <RefreshCw className="h-3.5 w-3.5" />
                                                    </Button>
                                                )}

                                                {inv.status === 'pending' &&
                                                    permissions.can_invite && (
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() =>
                                                                setConfirmAction(
                                                                    {
                                                                        type: 'cancel_invitation',
                                                                        invitation:
                                                                            inv,
                                                                    },
                                                                )
                                                            }
                                                            className="text-destructive hover:text-destructive"
                                                            title="Cancelar invitación"
                                                        >
                                                            <XCircle className="h-3.5 w-3.5" />
                                                        </Button>
                                                    )}
                                            </div>
                                        </CardHeader>
                                    </Card>
                                );
                            })}
                        </div>
                    </div>
                )}

                <InviteMemberDialog
                    open={inviteDialogOpen}
                    onOpenChange={setInviteDialogOpen}
                    companySlug={company.slug}
                    availableRoles={availableRoles}
                    locations={locations}
                    canInviteMore={computedLimits.can_invite_more}
                />

                <EditMemberDialog
                    member={editingMember}
                    onClose={() => setEditingMember(null)}
                    companySlug={company.slug}
                    companyName={company.name}
                    availableRoles={availableRoles}
                    locations={locations}
                    isExpired={permissions.is_expired}
                />

                {/* Transfer Ownership Dialog */}
                {transferModalMember && (
                    <Dialog
                        open={true}
                        onOpenChange={(open) =>
                            !open && setTransferModalMember(null)
                        }
                    >
                        <DialogContent>
                            <form
                                onSubmit={handleInitiateTransfer}
                                className="space-y-4"
                            >
                                <DialogHeader>
                                    <DialogTitle className="flex items-center gap-2">
                                        <Crown className="h-5 w-5 text-amber-600" />
                                        Transferir Titularidad Exclusiva
                                    </DialogTitle>
                                    <DialogDescription>
                                        Iniciará la solicitud formal para
                                        transferir la propiedad de{' '}
                                        <strong>{company.name}</strong> a{' '}
                                        <strong>
                                            {transferModalMember.user.name}
                                        </strong>{' '}
                                        ({transferModalMember.user.email}).
                                    </DialogDescription>
                                </DialogHeader>

                                <div className="space-y-3 text-sm">
                                    <div className="space-y-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                                        <p className="flex items-center gap-1.5 font-semibold">
                                            <AlertTriangle className="h-4 w-4 shrink-0" />
                                            Operación Crítica y Transaccional
                                        </p>
                                        <p>
                                            El destinatario debe tener correo
                                            verificado y 2FA confirmado. Al
                                            aceptar, asumirá la titularidad
                                            exclusiva y usted pasará a ser
                                            Administrador Comercial.
                                        </p>
                                        <p className="text-[11px] opacity-80">
                                            Esta solicitud vencerá en 48 horas o
                                            si decide cancelarla manualmente.
                                        </p>
                                    </div>
                                    <InputError
                                        message={
                                            transferForm.errors.target_user_id
                                        }
                                    />
                                </div>

                                <DialogFooter>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() =>
                                            setTransferModalMember(null)
                                        }
                                    >
                                        Cancelar
                                    </Button>
                                    <Button
                                        type="submit"
                                        disabled={transferForm.processing}
                                        className="bg-amber-600 text-white hover:bg-amber-700"
                                    >
                                        {transferForm.processing
                                            ? 'Iniciando...'
                                            : 'Confirmar e Iniciar Transferencia'}
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                )}

                {/* Unified Confirmation Dialog */}
                <Dialog
                    open={confirmAction !== null}
                    onOpenChange={(open) => {
                        if (!open) {
                            setConfirmAction(null);
                        }
                    }}
                >
                    <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>
                                {confirmAction?.type === 'suspend'
                                    ? confirmAction.member.status ===
                                      'suspended'
                                        ? 'Reactivar Membresía'
                                        : 'Suspender Membresía'
                                    : confirmAction?.type === 'revoke'
                                      ? 'Revocar Membresía'
                                      : confirmAction?.type ===
                                          'cancel_invitation'
                                        ? 'Cancelar Invitación'
                                        : 'Cancelar Transferencia'}
                            </DialogTitle>
                            <DialogDescription>
                                {confirmAction?.type === 'suspend' && (
                                    <>
                                        ¿Confirmas{' '}
                                        {confirmAction.member.status ===
                                        'suspended'
                                            ? 'reactivar'
                                            : 'suspender'}{' '}
                                        el acceso de{' '}
                                        <strong>
                                            {confirmAction.member.user.email}
                                        </strong>{' '}
                                        en {company.name}?
                                    </>
                                )}
                                {confirmAction?.type === 'revoke' && (
                                    <>
                                        ¿Deseas revocar definitivamente la
                                        membresía de{' '}
                                        <strong>
                                            {confirmAction.member.user.email}
                                        </strong>{' '}
                                        en esta empresa?
                                    </>
                                )}
                                {confirmAction?.type ===
                                    'cancel_invitation' && (
                                    <>
                                        ¿Cancelar la invitación enviada a{' '}
                                        <strong>
                                            {confirmAction.invitation.email}
                                        </strong>
                                        ?
                                    </>
                                )}
                                {confirmAction?.type === 'cancel_transfer' &&
                                    '¿Deseas cancelar la solicitud de transferencia de titularidad en curso?'}
                            </DialogDescription>
                        </DialogHeader>
                        <DialogFooter className="gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setConfirmAction(null)}
                            >
                                Volver
                            </Button>
                            <Button
                                type="button"
                                variant={
                                    confirmAction?.type === 'revoke' ||
                                    confirmAction?.type === 'cancel_invitation'
                                        ? 'destructive'
                                        : 'default'
                                }
                                disabled={busyAction}
                                onClick={executeConfirmAction}
                            >
                                Confirmar
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>
        </>
    );
}
