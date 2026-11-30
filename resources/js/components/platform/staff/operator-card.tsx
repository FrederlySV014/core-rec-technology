import {
    Eye,
    KeyRound,
    Lock,
    LogOut,
    Mail,
    Shield,
    ShieldAlert,
    ShieldCheck,
    ShieldOff,
    Trash2,
    UserCheck,
    UserX,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { type StaffActionKind } from './operator-action-dialog';
import { formatDateTimeDisplay, type StaffOperatorItem } from './types';

interface OperatorCardProps {
    operator: StaffOperatorItem;
    canManage: boolean;
    canManageRoles: boolean;
    onInspect: (operator: StaffOperatorItem) => void;
    onEditRoles: (operator: StaffOperatorItem) => void;
    onAction: (operator: StaffOperatorItem, action: StaffActionKind) => void;
    onResendOnboarding: (operator: StaffOperatorItem) => void;
}

export function OperatorCard({
    operator,
    canManage,
    canManageRoles,
    onInspect,
    onEditRoles,
    onAction,
    onResendOnboarding,
}: OperatorCardProps) {
    const canModifyTarget =
        canManage &&
        !operator.is_current_user &&
        (!operator.is_super_admin || canManageRoles);

    const needsOnboarding =
        !operator.is_platform_suspended &&
        (!operator.email_verified_at || !operator.two_factor_enabled);

    return (
        <Card
            className={
                operator.is_platform_suspended
                    ? 'border-destructive/30 bg-destructive/5'
                    : undefined
            }
        >
            <CardHeader className="flex flex-col gap-3 pb-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-base font-semibold">
                            {operator.name}
                        </CardTitle>

                        {operator.is_current_user && (
                            <Badge variant="outline">Tu cuenta</Badge>
                        )}

                        {operator.is_last_active_admin && (
                            <Badge
                                variant="secondary"
                                className="gap-1 border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                            >
                                <Lock className="h-3 w-3" />
                                Último Admin Protegido
                            </Badge>
                        )}

                        {operator.is_platform_suspended ? (
                            <Badge variant="destructive" className="gap-1">
                                <ShieldAlert className="h-3 w-3" />
                                Acceso al Core Suspendido
                            </Badge>
                        ) : (
                            <Badge variant="secondary" className="gap-1">
                                <Shield className="h-3 w-3 text-emerald-600" />
                                Operador Activo
                            </Badge>
                        )}

                        {operator.two_factor_enabled ? (
                            <Badge
                                variant="outline"
                                className="gap-1 border-emerald-600/30 text-emerald-700 dark:text-emerald-400"
                            >
                                <ShieldCheck className="h-3 w-3" />
                                2FA Activo
                            </Badge>
                        ) : (
                            <Badge
                                variant="outline"
                                className="gap-1 border-amber-500/40 text-amber-700 dark:text-amber-400"
                            >
                                <ShieldOff className="h-3 w-3" />
                                2FA Pendiente
                            </Badge>
                        )}
                    </div>

                    <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>{operator.email}</span>
                        <span>•</span>
                        <span>
                            {operator.email_verified_at
                                ? 'Correo verificado'
                                : 'Correo pendiente'}
                        </span>
                        <span>•</span>
                        <span>
                            Sesiones activas: {operator.active_sessions_count}
                        </span>
                        {operator.last_activity_at && (
                            <>
                                <span>•</span>
                                <span>
                                    Última actividad:{' '}
                                    {formatDateTimeDisplay(
                                        operator.last_activity_at,
                                    )}
                                </span>
                            </>
                        )}
                    </CardDescription>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                        variant="ghost"
                        size="sm"
                        className="gap-1"
                        onClick={() => onInspect(operator)}
                    >
                        <Eye className="h-3.5 w-3.5" />
                        Detalles
                    </Button>

                    {canModifyTarget && (
                        <>
                            <Button
                                variant="outline"
                                size="sm"
                                className="gap-1"
                                onClick={() => onEditRoles(operator)}
                            >
                                <KeyRound className="h-3.5 w-3.5" />
                                Roles
                            </Button>

                            {needsOnboarding && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="gap-1"
                                    onClick={() => onResendOnboarding(operator)}
                                >
                                    <Mail className="h-3.5 w-3.5" />
                                    Reenviar Acceso
                                </Button>
                            )}

                            {operator.active_sessions_count > 0 && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="gap-1"
                                    onClick={() =>
                                        onAction(operator, 'terminate_sessions')
                                    }
                                >
                                    <LogOut className="h-3.5 w-3.5" />
                                    Cerrar Sesiones
                                </Button>
                            )}

                            <Button
                                variant="outline"
                                size="sm"
                                className="gap-1"
                                disabled={
                                    operator.is_last_active_admin &&
                                    !operator.is_platform_suspended
                                }
                                onClick={() =>
                                    onAction(
                                        operator,
                                        operator.is_platform_suspended
                                            ? 'reactivate'
                                            : 'suspend',
                                    )
                                }
                            >
                                {operator.is_platform_suspended ? (
                                    <>
                                        <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                                        Reactivar
                                    </>
                                ) : (
                                    <>
                                        <UserX className="h-3.5 w-3.5 text-amber-600" />
                                        Suspender
                                    </>
                                )}
                            </Button>

                            <Button
                                variant="destructive"
                                size="sm"
                                className="gap-1"
                                disabled={operator.is_last_active_admin}
                                onClick={() => onAction(operator, 'revoke')}
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                                Retirar Acceso
                            </Button>
                        </>
                    )}
                </div>
            </CardHeader>

            <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-0">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                        Roles asignados:
                    </span>
                    {operator.roles.map((r) => (
                        <Badge
                            key={r.id}
                            variant="outline"
                            className="px-2 py-0.5 text-xs"
                        >
                            {r.name}
                        </Badge>
                    ))}
                </div>
                <span className="text-xs text-muted-foreground">
                    {operator.effective_permissions.length} permiso(s)
                    efectivo(s)
                </span>
            </CardContent>
        </Card>
    );
}
