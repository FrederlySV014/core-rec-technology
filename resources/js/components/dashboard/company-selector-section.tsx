import {
    Building2,
    CreditCard,
    Crown,
    ExternalLink,
    Lock,
    Search,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { LAST_COMPANY_STORAGE_KEY } from '@/components/company-switcher';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CompanyAccessCard } from './company-access-card';
import {
    type CompanyMembership,
    formatMoney,
    type RestrictedCompanyMembership,
} from './types';

interface CompanySelectorSectionProps {
    memberships: CompanyMembership[];
    restrictedMemberships: RestrictedCompanyMembership[];
    showHeading: boolean;
}

function restrictionBadgeLabel(type: string): string {
    switch (type) {
        case 'company_suspended_dunning':
            return 'Suspendida por Mora';
        case 'membership_suspended':
            return 'Membresía Suspendida';
        case 'company_suspended':
            return 'Empresa Suspendida';
        case 'company_pending':
            return 'Activación Pendiente';
        default:
            return 'Acceso Restringido';
    }
}

export function CompanySelectorSection({
    memberships,
    restrictedMemberships,
    showHeading,
}: CompanySelectorSectionProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [lastVisitedSlug, setLastVisitedSlug] = useState<string | null>(null);

    useEffect(() => {
        try {
            const stored = window.localStorage.getItem(
                LAST_COMPANY_STORAGE_KEY,
            );
            if (stored) {
                setLastVisitedSlug(stored);
            }
        } catch {
            // Ignore storage errors
        }
    }, []);

    const filteredAndOrdered = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();

        const filtered = q
            ? memberships.filter((m) => {
                  const haystack = [
                      m.company.legal_name,
                      m.company.trade_name ?? '',
                      m.company.slug,
                      m.company.tax_id ?? '',
                      ...m.roles.map((r) => r.name),
                  ]
                      .join(' ')
                      .toLowerCase();
                  return haystack.includes(q);
              })
            : memberships;

        if (!lastVisitedSlug) {
            return filtered;
        }

        return [...filtered].sort((a, b) => {
            if (a.company.slug === lastVisitedSlug) return -1;
            if (b.company.slug === lastVisitedSlug) return 1;
            return 0;
        });
    }, [memberships, searchQuery, lastVisitedSlug]);

    return (
        <div className="space-y-6">
            {showHeading && (
                <div>
                    <h2 className="text-lg font-semibold">
                        Empresas Comerciales Autorizadas
                    </h2>
                    <p className="text-sm text-muted-foreground">
                        Selecciona la organización con la que deseas operar en
                        el Sistema de Gestión Comercial.
                    </p>
                </div>
            )}

            {memberships.length > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative max-w-md flex-1">
                        <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
                        <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Buscar empresa por razón social, RUC o rol..."
                            className="pl-9"
                        />
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>
                            {filteredAndOrdered.length} de {memberships.length}{' '}
                            empresa(s)
                        </span>
                        {searchQuery.trim() !== '' && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 gap-1 px-2 text-xs"
                                onClick={() => setSearchQuery('')}
                            >
                                <X className="size-3.5" />
                                Limpiar
                            </Button>
                        )}
                    </div>
                </div>
            )}

            {memberships.length === 0 && restrictedMemberships.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center">
                    <Building2 className="mb-3 size-10 text-muted-foreground" />
                    <p className="text-base font-medium">
                        Sin empresas disponibles
                    </p>
                    <p className="mt-1 max-w-md text-sm text-muted-foreground">
                        No posees membresías activas en ninguna empresa.
                        Contacta al administrador comercial de tu organización
                        para recibir una invitación o asignación.
                    </p>
                </div>
            ) : filteredAndOrdered.length === 0 && memberships.length > 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-8 text-center">
                    <Search className="mb-2 size-8 text-muted-foreground" />
                    <p className="text-sm font-medium">
                        Ninguna empresa coincide con «{searchQuery}»
                    </p>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-3"
                        onClick={() => setSearchQuery('')}
                    >
                        Mostrar todas
                    </Button>
                </div>
            ) : (
                filteredAndOrdered.length > 0 && (
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {filteredAndOrdered.map((item) => (
                            <CompanyAccessCard
                                key={item.id}
                                item={item}
                                isLastVisited={
                                    item.company.slug === lastVisitedSlug
                                }
                            />
                        ))}
                    </div>
                )
            )}

            {restrictedMemberships.length > 0 && (
                <div className="space-y-3 border-t pt-5">
                    <div>
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-destructive">
                            <Lock className="size-4" />
                            Empresas con acceso temporalmente restringido (
                            {restrictedMemberships.length})
                        </h3>
                        <p className="text-xs text-muted-foreground">
                            Estas organizaciones mantienen tu historial intacto,
                            pero el ingreso al espacio comercial está bloqueado
                            hasta regularizar su estado.
                        </p>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                        {restrictedMemberships.map((item) => (
                            <div
                                key={item.id}
                                className="flex flex-col justify-between gap-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4"
                            >
                                <div className="space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <span className="font-semibold">
                                                {item.company.trade_name ||
                                                    item.company.legal_name}
                                            </span>
                                            {item.is_owner && (
                                                <Badge
                                                    variant="outline"
                                                    className="gap-1 px-1.5 py-0 text-[10px]"
                                                >
                                                    <Crown className="size-2.5" />
                                                    Titular
                                                </Badge>
                                            )}
                                        </div>
                                        <Badge
                                            variant="destructive"
                                            className="text-[11px]"
                                        >
                                            {restrictionBadgeLabel(
                                                item.restriction_type,
                                            )}
                                        </Badge>
                                    </div>

                                    <p className="text-xs text-muted-foreground">
                                        {item.company.legal_name} •{' '}
                                        {item.company.tax_id_type}:{' '}
                                        {item.company.tax_id}
                                    </p>

                                    <p className="text-xs text-foreground">
                                        {item.restriction_reason}
                                    </p>
                                </div>

                                {item.checkout_url && (
                                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-destructive/20 pt-3">
                                        <div className="text-xs">
                                            <span className="text-muted-foreground">
                                                Comprobante pendiente:{' '}
                                            </span>
                                            <code className="font-semibold">
                                                {item.pending_invoice_number}
                                            </code>
                                            {item.pending_invoice_amount !==
                                                null && (
                                                <span className="ml-1.5 font-semibold text-destructive">
                                                    (
                                                    {formatMoney(
                                                        item.pending_invoice_amount,
                                                        item.pending_invoice_currency ??
                                                            'PEN',
                                                    )}
                                                    )
                                                </span>
                                            )}
                                        </div>

                                        <Button
                                            size="sm"
                                            variant="destructive"
                                            className="gap-1.5"
                                            asChild
                                        >
                                            <a
                                                href={item.checkout_url}
                                                target="_blank"
                                                rel="noreferrer"
                                            >
                                                <CreditCard className="size-3.5" />
                                                Regularizar Pago en Línea
                                                <ExternalLink className="size-3" />
                                            </a>
                                        </Button>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
