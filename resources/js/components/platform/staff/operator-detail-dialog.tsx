import {
    Building2,
    KeyRound,
    MailCheck,
    MonitorCheck,
    ShieldCheck,
    ShieldOff,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { formatDateTimeDisplay, type StaffOperatorItem } from './types';

interface OperatorDetailDialogProps {
    operator: StaffOperatorItem;
    onClose: () => void;
}

export function OperatorDetailDialog({
    operator,
    onClose,
}: OperatorDetailDialogProps) {
    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle className="flex flex-wrap items-center gap-2">
                        <span>{operator.name}</span>
                        {operator.is_current_user && (
                            <Badge variant="outline">Tu sesión</Badge>
                        )}
                        {operator.is_super_admin && (
                            <Badge variant="secondary">Superadmin</Badge>
                        )}
                    </DialogTitle>
                    <DialogDescription>{operator.email}</DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-lg border p-3 text-sm">
                            <p className="text-xs font-medium text-muted-foreground">
                                Autenticación de Dos Factores (2FA)
                            </p>
                            <div className="mt-1 flex items-center gap-1.5 font-medium">
                                {operator.two_factor_enabled ? (
                                    <>
                                        <ShieldCheck className="h-4 w-4 text-emerald-600" />
                                        <span className="text-emerald-700 dark:text-emerald-400">
                                            Confirmado
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        <ShieldOff className="h-4 w-4 text-amber-600" />
                                        <span className="text-amber-700 dark:text-amber-400">
                                            Pendiente de activar
                                        </span>
                                    </>
                                )}
                            </div>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                Desde:{' '}
                                {formatDateTimeDisplay(
                                    operator.two_factor_confirmed_at,
                                )}
                            </p>
                        </div>

                        <div className="rounded-lg border p-3 text-sm">
                            <p className="text-xs font-medium text-muted-foreground">
                                Verificación y Cuenta Global
                            </p>
                            <div className="mt-1 flex items-center gap-1.5 font-medium">
                                <MailCheck className="h-4 w-4 text-sky-600" />
                                <span>
                                    {operator.email_verified_at
                                        ? 'Correo verificado'
                                        : 'Verificación pendiente'}
                                </span>
                            </div>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                Estado global:{' '}
                                <span className="font-mono uppercase">
                                    {operator.global_status}
                                </span>
                            </p>
                        </div>

                        <div className="rounded-lg border p-3 text-sm">
                            <p className="text-xs font-medium text-muted-foreground">
                                Sesiones Web Activas
                            </p>
                            <div className="mt-1 flex items-center gap-1.5 font-medium">
                                <MonitorCheck className="h-4 w-4 text-indigo-600" />
                                <span>
                                    {operator.active_sessions_count} sesión(es)
                                    en BD central
                                </span>
                            </div>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                Última actividad:{' '}
                                {formatDateTimeDisplay(
                                    operator.last_activity_at,
                                )}
                            </p>
                        </div>

                        <div className="rounded-lg border p-3 text-sm">
                            <p className="text-xs font-medium text-muted-foreground">
                                Aislamiento ERP Empresarial
                            </p>
                            <div className="mt-1 flex items-center gap-1.5 font-medium">
                                <Building2 className="h-4 w-4 text-muted-foreground" />
                                <span>
                                    {operator.memberships_count} membresía(s)
                                    ERP
                                </span>
                            </div>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                Independientes de los roles de plataforma.
                            </p>
                        </div>
                    </div>

                    <div className="space-y-2 rounded-lg border p-3">
                        <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                            <KeyRound className="h-3.5 w-3.5" />
                            Roles Asignados ({operator.roles.length})
                        </h4>
                        <div className="space-y-2">
                            {operator.roles.map((role) => (
                                <div
                                    key={role.id}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/30 px-3 py-2 text-xs"
                                >
                                    <div>
                                        <span className="font-semibold">
                                            {role.name}
                                        </span>{' '}
                                        <span className="font-mono text-muted-foreground">
                                            ({role.slug})
                                        </span>
                                    </div>
                                    <div className="text-right text-muted-foreground">
                                        <div>
                                            Asignado:{' '}
                                            {formatDateTimeDisplay(
                                                role.assigned_at,
                                            )}
                                        </div>
                                        {role.suspended_at && (
                                            <div className="text-destructive">
                                                Suspendido:{' '}
                                                {formatDateTimeDisplay(
                                                    role.suspended_at,
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-2 rounded-lg border p-3">
                        <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                            Permisos Efectivos Activos (
                            {operator.effective_permissions.length})
                        </h4>
                        {operator.effective_permissions.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                                Sin permisos efectivos activos (acceso
                                suspendido o sin permisos asignados).
                            </p>
                        ) : (
                            <div className="flex flex-wrap gap-1.5">
                                {operator.effective_permissions.map((perm) => (
                                    <Badge
                                        key={perm.slug}
                                        variant="secondary"
                                        className="text-[11px]"
                                        title={perm.slug}
                                    >
                                        {perm.name}
                                    </Badge>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                <DialogFooter className="border-t pt-3">
                    <Button variant="outline" onClick={onClose}>
                        Cerrar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
