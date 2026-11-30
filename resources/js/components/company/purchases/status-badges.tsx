import { Badge } from '@/components/ui/badge';

export function orderStatusBadge(status: string, label: string) {
    switch (status) {
        case 'draft':
            return <Badge variant="secondary">{label}</Badge>;
        case 'approved':
            return (
                <Badge className="border-blue-200 bg-blue-600/15 text-blue-700 dark:text-blue-300">
                    {label}
                </Badge>
            );
        case 'partially_received':
            return (
                <Badge className="border-amber-200 bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    {label}
                </Badge>
            );
        case 'received':
            return (
                <Badge className="border-emerald-200 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
                    {label}
                </Badge>
            );
        default:
            return <Badge variant="destructive">{label}</Badge>;
    }
}

export function quoteStatusBadge(status: string, label: string) {
    switch (status) {
        case 'converted':
            return (
                <Badge className="border-emerald-200 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
                    {label}
                </Badge>
            );
        case 'rejected':
        case 'expired':
            return <Badge variant="destructive">{label}</Badge>;
        case 'sent':
        case 'accepted':
            return (
                <Badge className="border-blue-200 bg-blue-600/15 text-blue-700 dark:text-blue-300">
                    {label}
                </Badge>
            );
        default:
            return <Badge variant="outline">{label}</Badge>;
    }
}
