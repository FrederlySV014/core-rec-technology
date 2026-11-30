import {
    AlertTriangle,
    CheckCircle2,
    Clock,
    Database,
    RefreshCw,
    ShieldAlert,
    ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { type CompanyItem } from './types';

export function CompanyAdminStatusBadge({
    status,
}: {
    status: CompanyItem['administrative_status'];
}) {
    switch (status) {
        case 'active':
            return (
                <Badge
                    variant="secondary"
                    className="gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                >
                    <ShieldCheck className="h-3 w-3" />
                    Activa
                </Badge>
            );
        case 'suspended':
            return (
                <Badge
                    variant="destructive"
                    className="gap-1 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                >
                    <ShieldAlert className="h-3 w-3" />
                    Suspendida
                </Badge>
            );
        case 'cancelled':
            return (
                <Badge variant="destructive" className="gap-1">
                    <ShieldAlert className="h-3 w-3" />
                    Cancelada
                </Badge>
            );
        default:
            return (
                <Badge variant="outline" className="gap-1">
                    <Clock className="h-3 w-3" />
                    Pendiente
                </Badge>
            );
    }
}

export function CompanyProvisioningStatusBadge({
    status,
}: {
    status: CompanyItem['technical_provisioning_status'];
}) {
    switch (status) {
        case 'ready':
            return (
                <Badge
                    variant="secondary"
                    className="gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                >
                    <CheckCircle2 className="h-3 w-3" />
                    BD Lista
                </Badge>
            );
        case 'failed':
            return (
                <Badge variant="destructive" className="gap-1">
                    <AlertTriangle className="h-3 w-3" />
                    BD Fallida
                </Badge>
            );
        case 'in_progress':
            return (
                <Badge
                    variant="secondary"
                    className="gap-1 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                >
                    <RefreshCw className="h-3 w-3 animate-spin" />
                    En Progreso
                </Badge>
            );
        default:
            return (
                <Badge variant="outline" className="gap-1">
                    <Database className="h-3 w-3" />
                    Sin Aprovisionar
                </Badge>
            );
    }
}
