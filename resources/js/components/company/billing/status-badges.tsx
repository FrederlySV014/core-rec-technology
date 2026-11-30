import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export function DocumentStatusBadge({
    status,
    label,
}: {
    status: string;
    label: string;
}) {
    switch (status) {
        case 'accepted':
            return (
                <Badge
                    variant="outline"
                    className="gap-1 border-emerald-300 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300"
                >
                    <CheckCircle2 className="h-3 w-3" />
                    {label}
                </Badge>
            );
        case 'observed':
            return (
                <Badge
                    variant="outline"
                    className="gap-1 border-amber-300 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300"
                >
                    <AlertTriangle className="h-3 w-3" />
                    {label}
                </Badge>
            );
        case 'rejected':
            return (
                <Badge
                    variant="outline"
                    className="gap-1 border-rose-300 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300"
                >
                    <XCircle className="h-3 w-3" />
                    {label}
                </Badge>
            );
        case 'voided':
            return (
                <Badge
                    variant="outline"
                    className="gap-1 border-slate-400 bg-slate-500/10 text-xs text-slate-700 dark:text-slate-300"
                >
                    <XCircle className="h-3 w-3" />
                    {label}
                </Badge>
            );
        default:
            return (
                <Badge variant="secondary" className="gap-1 text-xs">
                    <Clock className="h-3 w-3" />
                    {label}
                </Badge>
            );
    }
}

export function DocumentTypeBadge({
    type,
    label,
}: {
    type: string;
    label: string;
}) {
    const colorClass = (() => {
        switch (type) {
            case '01':
                return 'border-indigo-300 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300';
            case '03':
                return 'border-sky-300 bg-sky-500/10 text-sky-700 dark:text-sky-300';
            case '07':
                return 'border-rose-300 bg-rose-500/10 text-rose-700 dark:text-rose-300';
            case '08':
                return 'border-amber-300 bg-amber-500/10 text-amber-700 dark:text-amber-300';
            default:
                return '';
        }
    })();

    return (
        <Badge variant="outline" className={`text-[10px] ${colorClass}`}>
            {type} · {label}
        </Badge>
    );
}

export function DeadlineAlertBadge({
    daysSinceIssue,
    deadlineDays,
}: {
    daysSinceIssue: number;
    deadlineDays: number;
}) {
    const remaining = deadlineDays - daysSinceIssue;

    if (remaining < 0) {
        return (
            <Badge
                variant="outline"
                className="border-rose-400 bg-rose-500/15 text-[10px] text-rose-700 dark:text-rose-300"
            >
                Plazo SUNAT vencido ({deadlineDays}d)
            </Badge>
        );
    }

    return (
        <Badge
            variant="outline"
            className="border-amber-400 bg-amber-500/15 text-[10px] text-amber-700 dark:text-amber-300"
        >
            Por vencer: {remaining}d de {deadlineDays}d
        </Badge>
    );
}
