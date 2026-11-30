import { AlertTriangle, Calendar, CheckCircle2, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export function LicenseValidityBadge({
    status,
    isExpiringSoon = false,
    daysRemaining = null,
}: {
    status: string;
    isExpiringSoon?: boolean;
    daysRemaining?: number | null;
}) {
    if (status === 'active' && isExpiringSoon) {
        return (
            <Badge className="bg-amber-600 text-white hover:bg-amber-600">
                <Clock className="mr-1 h-3 w-3" />
                Por vencer ({daysRemaining ?? 0}d)
            </Badge>
        );
    }

    switch (status) {
        case 'active':
            return (
                <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                    <CheckCircle2 className="mr-1 h-3 w-3" />
                    Vigente (Escritura)
                </Badge>
            );
        case 'grace_period':
            return (
                <Badge
                    variant="secondary"
                    className="border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                >
                    <Clock className="mr-1 h-3 w-3" />
                    En Gracia (Solo Lectura)
                </Badge>
            );
        case 'future':
            return (
                <Badge variant="outline">
                    <Calendar className="mr-1 h-3 w-3" />
                    Programada (Futura)
                </Badge>
            );
        case 'expired':
            return (
                <Badge variant="destructive">
                    <AlertTriangle className="mr-1 h-3 w-3" />
                    Vencida
                </Badge>
            );
        default:
            return <Badge variant="secondary">Inactiva / Sin Vigencia</Badge>;
    }
}

export function LicenseAdminStatusBadge({ status }: { status: string }) {
    switch (status) {
        case 'active':
            return (
                <Badge
                    variant="outline"
                    className="border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                >
                    Activa
                </Badge>
            );
        case 'suspended':
            return <Badge variant="destructive">Suspendida</Badge>;
        case 'cancelled':
            return <Badge variant="secondary">Cancelada</Badge>;
        default:
            return <Badge variant="outline">Borrador</Badge>;
    }
}
