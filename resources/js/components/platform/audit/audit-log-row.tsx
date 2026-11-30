import {
    AlertTriangle,
    Building2,
    Eye,
    Globe,
    Info,
    ShieldAlert,
    User as UserIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    type AuditLogEntry,
    type AuditSeverity,
    formatDateTime,
    shortModelName,
} from './types';

interface AuditLogRowProps {
    log: AuditLogEntry;
    onInspect: (log: AuditLogEntry) => void;
    onFilterIp: (ip: string) => void;
    onFilterActor: (userId: string) => void;
}

function renderSeverityBadge(severity: AuditSeverity) {
    if (severity === 'critical') {
        return (
            <Badge variant="destructive" className="gap-1">
                <ShieldAlert className="h-3 w-3" />
                Crítico
            </Badge>
        );
    }

    if (severity === 'warning') {
        return (
            <Badge
                variant="secondary"
                className="gap-1 border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300"
            >
                <AlertTriangle className="h-3 w-3" />
                Advertencia
            </Badge>
        );
    }

    return (
        <Badge variant="outline" className="gap-1 text-muted-foreground">
            <Info className="h-3 w-3" />
            Informativo
        </Badge>
    );
}

function renderActionCategoryBadge(action: string) {
    if (action.startsWith('platform.')) {
        return (
            <Badge className="bg-primary text-primary-foreground">
                Core Administrativo
            </Badge>
        );
    }
    if (action.startsWith('tenant.')) {
        return (
            <Badge
                variant="secondary"
                className="border-blue-500/40 bg-blue-500/15 text-blue-700 dark:text-blue-300"
            >
                Infraestructura Tenant
            </Badge>
        );
    }
    if (action.startsWith('company.')) {
        return (
            <Badge
                variant="secondary"
                className="border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
            >
                Gobierno Empresa
            </Badge>
        );
    }

    return <Badge variant="outline">Autenticación</Badge>;
}

export function AuditLogRow({
    log,
    onInspect,
    onFilterIp,
    onFilterActor,
}: AuditLogRowProps) {
    return (
        <div
            className={`flex flex-col justify-between gap-4 p-4 transition-colors hover:bg-muted/30 md:flex-row md:items-center ${
                log.severity === 'critical' ? 'bg-destructive/5' : ''
            }`}
        >
            <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                    <code className="rounded bg-muted px-2 py-0.5 text-xs font-bold">
                        {log.action}
                    </code>
                    {renderSeverityBadge(log.severity)}
                    {renderActionCategoryBadge(log.action)}
                    {log.auditable_type && (
                        <span className="text-xs text-muted-foreground">
                            {shortModelName(log.auditable_type)}
                            {log.auditable_id ? ` #${log.auditable_id}` : ''}
                        </span>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    {log.user ? (
                        <button
                            type="button"
                            onClick={() => onFilterActor(String(log.user!.id))}
                            className="flex cursor-pointer items-center gap-1 hover:underline"
                            title="Filtrar eventos de este actor"
                        >
                            <UserIcon className="h-3.5 w-3.5" />
                            <span>
                                <strong className="text-foreground">
                                    {log.user.name}
                                </strong>{' '}
                                ({log.user.email})
                            </span>
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => onFilterActor('system')}
                            className="flex cursor-pointer items-center gap-1 hover:underline"
                            title="Filtrar eventos de sistema/CLI"
                        >
                            <UserIcon className="h-3.5 w-3.5" />
                            <span>Sistema / CLI</span>
                        </button>
                    )}

                    {log.company && (
                        <span className="flex items-center gap-1">
                            <Building2 className="h-3.5 w-3.5 text-primary" />
                            <span className="font-medium text-foreground">
                                {log.company.legal_name}
                            </span>{' '}
                            ({log.company.slug})
                        </span>
                    )}

                    {log.ip_address && (
                        <button
                            type="button"
                            onClick={() => onFilterIp(log.ip_address!)}
                            className="flex cursor-pointer items-center gap-1 font-mono hover:text-foreground hover:underline"
                            title="Filtrar por esta IP"
                        >
                            <Globe className="h-3.5 w-3.5" />
                            {log.ip_address}
                        </button>
                    )}
                </div>
            </div>

            <div className="flex items-center justify-between gap-3 md:justify-end">
                <span className="text-xs text-muted-foreground">
                    {formatDateTime(log.created_at)}
                </span>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onInspect(log)}
                >
                    <Eye className="mr-1.5 h-3.5 w-3.5" />
                    Inspeccionar
                </Button>
            </div>
        </div>
    );
}
