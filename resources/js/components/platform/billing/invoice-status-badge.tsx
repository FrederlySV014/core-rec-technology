import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export function InvoiceStatusBadge({
    status,
    daysOverdue = null,
}: {
    status: string;
    daysOverdue?: number | null;
}) {
    switch (status) {
        case 'paid':
            return (
                <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                    <CheckCircle2 className="mr-1 h-3 w-3" />
                    Pagado
                </Badge>
            );
        case 'overdue':
            return (
                <Badge variant="destructive">
                    <AlertTriangle className="mr-1 h-3 w-3" />
                    Vencido (
                    {daysOverdue ? `${daysOverdue}d mora` : 'Morosidad'})
                </Badge>
            );
        case 'voided':
            return (
                <Badge variant="secondary">
                    <XCircle className="mr-1 h-3 w-3" />
                    Anulado
                </Badge>
            );
        default:
            return (
                <Badge
                    variant="secondary"
                    className="border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                >
                    <Clock className="mr-1 h-3 w-3" />
                    Pendiente de Pago
                </Badge>
            );
    }
}
