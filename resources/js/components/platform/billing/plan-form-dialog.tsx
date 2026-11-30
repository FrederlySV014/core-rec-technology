import { useForm } from '@inertiajs/react';
import { AlertTriangle, Calculator } from 'lucide-react';
import { type FormEventHandler, useState } from 'react';
import PlatformBillingController from '@/actions/App/Http/Controllers/Platform/PlatformBillingController';
import InputError from '@/components/input-error';
import { LicenseModuleSelector } from '@/components/platform/licenses/license-module-selector';
import {
    computeMrrEquivalent,
    sanitizeModuleNameInput,
} from '@/components/platform/licenses/license-validation';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    sanitizeBillingNotesInput,
    sanitizePlanCodeInput,
    validatePlanForm,
} from './billing-validation';
import {
    billingCycleLabel,
    type BillingModuleCatalogItem,
    formatMoney,
    type PlanItem,
    SELECT_CLASS,
    TEXTAREA_CLASS,
} from './types';

interface PlanFormDialogProps {
    editingPlan: PlanItem | null;
    modulesCatalog: BillingModuleCatalogItem[];
    coreModuleIds: number[];
    onClose: () => void;
}

export function PlanFormDialog({
    editingPlan,
    modulesCatalog,
    coreModuleIds,
    onClose,
}: PlanFormDialogProps) {
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );

    const form = useForm({
        name: editingPlan?.name ?? '',
        code: editingPlan?.code ?? '',
        description: editingPlan?.description ?? '',
        billing_cycle: (editingPlan?.billing_cycle ?? 'monthly') as
            | 'monthly'
            | 'annual'
            | 'one_time',
        currency_code: editingPlan?.currency_code ?? 'PEN',
        price: String(editingPlan?.price ?? 249),
        default_max_users: String(editingPlan?.default_max_users ?? 10),
        default_max_branches: String(editingPlan?.default_max_branches ?? 2),
        default_grace_days: String(editingPlan?.default_grace_days ?? 5),
        is_active: editingPlan?.is_active ?? true,
        module_ids: editingPlan
            ? Array.from(new Set([...coreModuleIds, ...editingPlan.module_ids]))
            : coreModuleIds,
    });

    const getError = (field: string): string | undefined => {
        return (
            clientErrors[field] ??
            (form.errors as Record<string, string | undefined>)[field]
        );
    };

    const clearError = (field: string) => {
        form.clearErrors(field as never);
        setClientErrors((prev) => {
            if (!prev[field]) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });
    };

    const hasValidationErrors =
        Object.keys(clientErrors).length > 0 ||
        Object.keys(form.errors).length > 0;

    const priceNum = Number(form.data.price || 0);
    const mrrPreview = computeMrrEquivalent(
        Number.isFinite(priceNum) && priceNum >= 0 ? priceNum : 0,
        form.data.billing_cycle,
    );

    const handleSubmit: FormEventHandler = (e) => {
        e.preventDefault();

        const nextErrors = validatePlanForm({
            name: form.data.name,
            code: form.data.code,
            description: form.data.description,
            billing_cycle: form.data.billing_cycle,
            currency_code: form.data.currency_code,
            price: form.data.price,
            default_max_users: form.data.default_max_users,
            default_max_branches: form.data.default_max_branches,
            default_grace_days: form.data.default_grace_days,
        });

        if (Object.keys(nextErrors).length > 0) {
            setClientErrors(nextErrors);
            return;
        }

        setClientErrors({});
        form.transform((data) => ({
            ...data,
            name: data.name.trim(),
            code: data.code.trim().toLowerCase(),
            description: data.description.trim() || null,
            price: Math.max(0, Math.round(Number(data.price) * 100) / 100),
            default_max_users: Math.max(
                1,
                parseInt(data.default_max_users || '5', 10) || 5,
            ),
            default_max_branches: Math.max(
                1,
                parseInt(data.default_max_branches || '1', 10) || 1,
            ),
            default_grace_days: Math.max(
                0,
                parseInt(data.default_grace_days || '0', 10) || 0,
            ),
        }));

        if (editingPlan) {
            form.put(PlatformBillingController.updatePlan.url(editingPlan.id), {
                preserveScroll: true,
                onSuccess: onClose,
            });
        } else {
            form.post(PlatformBillingController.storePlan.url(), {
                preserveScroll: true,
                onSuccess: onClose,
            });
        }
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>
                        {editingPlan
                            ? `Editar Plan: ${editingPlan.name}`
                            : 'Crear Nuevo Plan Tarifario'}
                    </DialogTitle>
                    <DialogDescription>
                        Define el precio base, ciclo de cobro, cupos
                        predeterminados y módulos comerciales incluidos.
                    </DialogDescription>
                </DialogHeader>

                {editingPlan && editingPlan.active_licenses_count > 0 && (
                    <Alert className="border-amber-500/40 bg-amber-500/10">
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                        <AlertTitle>Plan en Uso Activo</AlertTitle>
                        <AlertDescription>
                            Existen{' '}
                            <strong>{editingPlan.active_licenses_count}</strong>{' '}
                            licencia(s) activas vinculadas a esta plantilla. Los
                            cambios aplican a nuevas contrataciones o
                            renovaciones (las licencias emitidas mantienen sus
                            condiciones actuales).
                        </AlertDescription>
                    </Alert>
                )}

                <form noValidate onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="plan-name">
                                Nombre Comercial del Plan{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="plan-name"
                                maxLength={100}
                                aria-invalid={Boolean(getError('name'))}
                                value={form.data.name}
                                onChange={(e) => {
                                    clearError('name');
                                    form.setData(
                                        'name',
                                        sanitizeModuleNameInput(e.target.value),
                                    );
                                }}
                                placeholder="Ej. Plan Empresarial Pro"
                            />
                            <InputError message={getError('name')} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="plan-code">
                                Código Técnico Único{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="plan-code"
                                maxLength={50}
                                aria-invalid={Boolean(getError('code'))}
                                value={form.data.code}
                                onChange={(e) => {
                                    clearError('code');
                                    form.setData(
                                        'code',
                                        sanitizePlanCodeInput(e.target.value),
                                    );
                                }}
                                placeholder="ej. plan_ecommerce_plus"
                                className="font-mono lowercase"
                            />
                            <InputError message={getError('code')} />
                        </div>

                        <div className="space-y-1.5 sm:col-span-2">
                            <Label htmlFor="plan-desc">Descripción</Label>
                            <textarea
                                id="plan-desc"
                                rows={2}
                                maxLength={1000}
                                aria-invalid={Boolean(getError('description'))}
                                value={form.data.description}
                                onChange={(e) => {
                                    clearError('description');
                                    form.setData(
                                        'description',
                                        sanitizeBillingNotesInput(
                                            e.target.value,
                                        ),
                                    );
                                }}
                                placeholder="Propuesta comercial del plan y perfil de empresa objetivo..."
                                className={TEXTAREA_CLASS}
                            />
                            <InputError message={getError('description')} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="plan-price">
                                Precio del Plan{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="plan-price"
                                type="number"
                                step="0.01"
                                min={0}
                                max={9999999}
                                aria-invalid={Boolean(getError('price'))}
                                value={form.data.price}
                                onChange={(e) => {
                                    clearError('price');
                                    form.setData('price', e.target.value);
                                }}
                            />
                            <InputError message={getError('price')} />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="plan-cycle">
                                    Ciclo{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <select
                                    id="plan-cycle"
                                    aria-invalid={Boolean(
                                        getError('billing_cycle'),
                                    )}
                                    value={form.data.billing_cycle}
                                    onChange={(e) => {
                                        clearError('billing_cycle');
                                        form.setData(
                                            'billing_cycle',
                                            e.target.value as
                                                | 'monthly'
                                                | 'annual'
                                                | 'one_time',
                                        );
                                    }}
                                    className={SELECT_CLASS}
                                >
                                    <option value="monthly">Mensual</option>
                                    <option value="annual">Anual</option>
                                    <option value="one_time">Pago Único</option>
                                </select>
                                <InputError
                                    message={getError('billing_cycle')}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="plan-currency">
                                    Moneda{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <select
                                    id="plan-currency"
                                    aria-invalid={Boolean(
                                        getError('currency_code'),
                                    )}
                                    value={form.data.currency_code}
                                    onChange={(e) => {
                                        clearError('currency_code');
                                        form.setData(
                                            'currency_code',
                                            e.target.value,
                                        );
                                    }}
                                    className={SELECT_CLASS}
                                >
                                    <option value="PEN">PEN (S/)</option>
                                    <option value="USD">USD ($)</option>
                                </select>
                                <InputError
                                    message={getError('currency_code')}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="plan-users">
                                    Máx. Usuarios{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="plan-users"
                                    type="number"
                                    min={1}
                                    max={10000}
                                    aria-invalid={Boolean(
                                        getError('default_max_users'),
                                    )}
                                    value={form.data.default_max_users}
                                    onChange={(e) => {
                                        clearError('default_max_users');
                                        form.setData(
                                            'default_max_users',
                                            e.target.value,
                                        );
                                    }}
                                />
                                <InputError
                                    message={getError('default_max_users')}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="plan-branches">
                                    Máx. Sedes{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="plan-branches"
                                    type="number"
                                    min={1}
                                    max={1000}
                                    aria-invalid={Boolean(
                                        getError('default_max_branches'),
                                    )}
                                    value={form.data.default_max_branches}
                                    onChange={(e) => {
                                        clearError('default_max_branches');
                                        form.setData(
                                            'default_max_branches',
                                            e.target.value,
                                        );
                                    }}
                                />
                                <InputError
                                    message={getError('default_max_branches')}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="plan-grace">
                                    Días de Gracia{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="plan-grace"
                                    type="number"
                                    min={0}
                                    max={365}
                                    aria-invalid={Boolean(
                                        getError('default_grace_days'),
                                    )}
                                    value={form.data.default_grace_days}
                                    onChange={(e) => {
                                        clearError('default_grace_days');
                                        form.setData(
                                            'default_grace_days',
                                            e.target.value,
                                        );
                                    }}
                                />
                                <InputError
                                    message={getError('default_grace_days')}
                                />
                            </div>
                        </div>

                        {/* Live MRR Preview + Active Toggle */}
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 p-3 text-xs sm:col-span-2">
                            <div className="flex items-center gap-2">
                                <Calculator className="h-4 w-4 text-primary" />
                                <span>
                                    Tarifa:{' '}
                                    <strong className="text-foreground">
                                        {formatMoney(
                                            priceNum,
                                            form.data.currency_code,
                                        )}
                                    </strong>{' '}
                                    (
                                    {billingCycleLabel(form.data.billing_cycle)}
                                    )
                                    {mrrPreview > 0 && (
                                        <span className="ml-1.5 text-muted-foreground">
                                            · MRR equiv.:{' '}
                                            <strong>
                                                {formatMoney(
                                                    mrrPreview,
                                                    form.data.currency_code,
                                                )}
                                            </strong>
                                        </span>
                                    )}
                                </span>
                            </div>

                            <label className="flex cursor-pointer items-center gap-2 font-medium">
                                <Checkbox
                                    checked={form.data.is_active}
                                    onCheckedChange={(c) =>
                                        form.setData('is_active', c === true)
                                    }
                                />
                                <span>Plan disponible para nuevas ventas</span>
                            </label>
                        </div>

                        <div className="space-y-1.5 sm:col-span-2">
                            <Label>
                                Módulos Incluidos en el Plan (Resolución
                                automática de dependencias)
                            </Label>
                            <LicenseModuleSelector
                                modulesCatalog={modulesCatalog}
                                coreModuleIds={coreModuleIds}
                                selectedIds={form.data.module_ids}
                                onChange={(nextIds) => {
                                    clearError('module_ids');
                                    form.setData('module_ids', nextIds);
                                }}
                            />
                            <InputError message={getError('module_ids')} />
                        </div>
                    </div>

                    <DialogFooter className="flex flex-col-reverse gap-3 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
                        <p
                            className={`text-xs ${
                                hasValidationErrors
                                    ? 'font-medium text-destructive'
                                    : 'text-muted-foreground'
                            }`}
                        >
                            <span className="text-destructive">*</span> Campos
                            obligatorios
                        </p>
                        <div className="flex items-center justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={onClose}
                            >
                                Cancelar
                            </Button>
                            <Button type="submit" disabled={form.processing}>
                                {form.processing
                                    ? 'Guardando...'
                                    : 'Guardar Plan'}
                            </Button>
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
