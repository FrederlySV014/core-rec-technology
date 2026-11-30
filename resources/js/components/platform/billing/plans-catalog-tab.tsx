import { Edit2, Layers, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
    billingCycleLabel,
    formatMoney,
    type PlanItem,
    type PlatformBillingPermissions,
    SELECT_CLASS,
} from './types';

interface PlansCatalogTabProps {
    plans: PlanItem[];
    can: PlatformBillingPermissions;
    onEditPlan: (plan: PlanItem) => void;
}

export function PlansCatalogTab({
    plans,
    can,
    onEditPlan,
}: PlansCatalogTabProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<
        'all' | 'active' | 'inactive'
    >('all');

    const filteredPlans = useMemo(() => {
        return plans.filter((plan) => {
            if (statusFilter === 'active' && !plan.is_active) {
                return false;
            }
            if (statusFilter === 'inactive' && plan.is_active) {
                return false;
            }
            if (searchQuery.trim() !== '') {
                const q = searchQuery.toLowerCase();
                const matches =
                    plan.name.toLowerCase().includes(q) ||
                    plan.code.toLowerCase().includes(q) ||
                    (plan.description &&
                        plan.description.toLowerCase().includes(q));
                if (!matches) return false;
            }
            return true;
        });
    }, [plans, searchQuery, statusFilter]);

    return (
        <div className="space-y-4">
            <Card>
                <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1">
                        <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                        <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Buscar plan tarifario por nombre, código técnico o descripción..."
                            className="pl-9"
                        />
                    </div>
                    <div className="w-full sm:w-56">
                        <select
                            aria-label="Filtrar planes por disponibilidad"
                            value={statusFilter}
                            onChange={(e) =>
                                setStatusFilter(
                                    e.target.value as
                                        | 'all'
                                        | 'active'
                                        | 'inactive',
                                )
                            }
                            className={SELECT_CLASS}
                        >
                            <option value="all">Todos los planes</option>
                            <option value="active">Activos para venta</option>
                            <option value="inactive">Inactivos</option>
                        </select>
                    </div>
                </CardContent>
            </Card>

            {filteredPlans.length === 0 ? (
                <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                        <Layers className="mb-3 h-10 w-10 text-muted-foreground" />
                        <p className="text-base font-medium">
                            No se encontraron planes tarifarios
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-4 md:grid-cols-3">
                    {filteredPlans.map((plan) => (
                        <Card
                            key={plan.id}
                            className="flex flex-col justify-between"
                        >
                            <CardHeader className="pb-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <CardTitle className="text-base">
                                            {plan.name}
                                        </CardTitle>
                                        <code className="text-xs text-muted-foreground">
                                            {plan.code}
                                        </code>
                                    </div>
                                    <Badge
                                        variant={
                                            plan.is_active
                                                ? 'default'
                                                : 'secondary'
                                        }
                                    >
                                        {plan.is_active ? 'Activo' : 'Inactivo'}
                                    </Badge>
                                </div>
                                <CardDescription className="pt-1">
                                    {plan.description}
                                </CardDescription>
                            </CardHeader>

                            <CardContent className="space-y-4 text-xs">
                                <div className="rounded-lg border bg-primary/5 p-3">
                                    <div className="text-2xl font-bold text-primary">
                                        {formatMoney(
                                            plan.price,
                                            plan.currency_code,
                                        )}
                                        <span className="text-xs font-normal text-muted-foreground">
                                            {' '}
                                            /{' '}
                                            {billingCycleLabel(
                                                plan.billing_cycle,
                                            )}
                                        </span>
                                    </div>
                                    {plan.billing_cycle === 'annual' && (
                                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                                            Equivalente mensual:{' '}
                                            {formatMoney(
                                                plan.mrr_equivalent,
                                                plan.currency_code,
                                            )}{' '}
                                            / mes
                                        </div>
                                    )}
                                </div>

                                <div className="grid grid-cols-3 gap-2 rounded-md border p-2.5 text-center">
                                    <div>
                                        <div className="text-sm font-bold">
                                            {plan.default_max_users}
                                        </div>
                                        <div className="text-[10px] text-muted-foreground">
                                            Usuarios
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-sm font-bold">
                                            {plan.default_max_branches}
                                        </div>
                                        <div className="text-[10px] text-muted-foreground">
                                            Sedes
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-sm font-bold">
                                            {plan.default_grace_days}d
                                        </div>
                                        <div className="text-[10px] text-muted-foreground">
                                            Gracia
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <div className="font-medium text-muted-foreground">
                                        Módulos Incluidos ({plan.modules.length}
                                        )
                                    </div>
                                    <div className="flex flex-wrap gap-1">
                                        {plan.modules.map((m) => (
                                            <Badge
                                                key={m.id}
                                                variant="secondary"
                                                className="text-[11px]"
                                            >
                                                {m.name}
                                            </Badge>
                                        ))}
                                    </div>
                                </div>

                                <div className="flex items-center justify-between border-t pt-3">
                                    <span className="text-muted-foreground">
                                        <strong className="text-foreground">
                                            {plan.active_licenses_count}
                                        </strong>{' '}
                                        activas ·{' '}
                                        <strong className="text-foreground">
                                            {plan.licenses_count}
                                        </strong>{' '}
                                        totales
                                    </span>
                                    {can.manage_billing && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => onEditPlan(plan)}
                                        >
                                            <Edit2 className="mr-1.5 h-3.5 w-3.5" />
                                            Editar Plan
                                        </Button>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}
        </div>
    );
}
