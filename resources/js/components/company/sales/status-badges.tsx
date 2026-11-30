import {
    Building2,
    Clock,
    Coins,
    CreditCard,
    QrCode,
    Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { PaymentMethodValue } from './types';

export const PAYMENT_METHOD_OPTIONS: Array<{
    value: PaymentMethodValue;
    label: string;
    shortLabel: string;
}> = [
    { value: 'cash', label: 'Efectivo', shortLabel: 'Efectivo' },
    { value: 'yape_plin', label: 'Yape / Plin', shortLabel: 'Yape / Plin' },
    { value: 'card', label: 'Tarjeta Débito / Crédito', shortLabel: 'Tarjeta' },
    { value: 'transfer', label: 'Transferencia Bancaria', shortLabel: 'Transferencia' },
    { value: 'credit', label: 'Crédito Comercial', shortLabel: 'Crédito' },
];

export function PaymentMethodIcon({ method }: { method: string }) {
    switch (method) {
        case 'cash':
            return <Coins className="h-3.5 w-3.5 text-emerald-500" />;
        case 'card':
            return <CreditCard className="h-3.5 w-3.5 text-blue-500" />;
        case 'yape_plin':
            return <QrCode className="h-3.5 w-3.5 text-purple-500" />;
        case 'transfer':
            return <Building2 className="h-3.5 w-3.5 text-amber-500" />;
        case 'credit':
            return <Clock className="h-3.5 w-3.5 text-indigo-500" />;
        default:
            return <Wallet className="h-3.5 w-3.5 text-muted-foreground" />;
    }
}

export function OrderStatusBadge({
    status,
    label,
}: {
    status: string;
    label: string;
}) {
    switch (status) {
        case 'completed':
            return (
                <Badge
                    variant="outline"
                    className="border-emerald-300 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300"
                >
                    {label}
                </Badge>
            );
        case 'confirmed':
            return (
                <Badge
                    variant="outline"
                    className="border-blue-300 bg-blue-500/10 text-xs text-blue-700 dark:text-blue-300"
                >
                    {label}
                </Badge>
            );
        case 'draft':
            return (
                <Badge
                    variant="outline"
                    className="border-amber-300 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300"
                >
                    {label}
                </Badge>
            );
        case 'cancelled':
            return (
                <Badge
                    variant="outline"
                    className="border-rose-300 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300"
                >
                    {label}
                </Badge>
            );
        default:
            return (
                <Badge variant="outline" className="text-xs">
                    {label}
                </Badge>
            );
    }
}

export function SalesNoteStatusBadge({
    status,
    label,
}: {
    status: string;
    label: string;
}) {
    switch (status) {
        case 'issued':
            return (
                <Badge
                    variant="outline"
                    className="border-emerald-300 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300"
                >
                    {label}
                </Badge>
            );
        case 'formalized':
            return (
                <Badge
                    variant="outline"
                    className="border-indigo-300 bg-indigo-500/10 text-xs text-indigo-700 dark:text-indigo-300"
                >
                    {label}
                </Badge>
            );
        case 'cancelled':
            return (
                <Badge
                    variant="outline"
                    className="border-rose-300 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300"
                >
                    {label}
                </Badge>
            );
        default:
            return (
                <Badge variant="outline" className="text-xs">
                    {label}
                </Badge>
            );
    }
}

export function QuoteStatusBadge({
    status,
    label,
    isExpired = false,
}: {
    status: string;
    label: string;
    isExpired?: boolean;
}) {
    if (status === 'expired' || (isExpired && status !== 'converted' && status !== 'rejected')) {
        return (
            <Badge
                variant="outline"
                className="border-amber-300 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300"
            >
                Vencida
            </Badge>
        );
    }

    switch (status) {
        case 'accepted':
            return (
                <Badge
                    variant="outline"
                    className="border-emerald-300 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300"
                >
                    {label}
                </Badge>
            );
        case 'sent':
            return (
                <Badge
                    variant="outline"
                    className="border-sky-300 bg-sky-500/10 text-xs text-sky-700 dark:text-sky-300"
                >
                    {label}
                </Badge>
            );
        case 'converted':
            return (
                <Badge
                    variant="outline"
                    className="border-indigo-300 bg-indigo-500/10 text-xs text-indigo-700 dark:text-indigo-300"
                >
                    {label}
                </Badge>
            );
        case 'rejected':
            return (
                <Badge
                    variant="outline"
                    className="border-rose-300 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300"
                >
                    {label}
                </Badge>
            );
        default:
            return (
                <Badge variant="outline" className="text-xs">
                    {label}
                </Badge>
            );
    }
}
