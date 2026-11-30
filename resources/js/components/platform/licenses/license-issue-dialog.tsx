import { useForm } from '@inertiajs/react';
import { AlertTriangle } from 'lucide-react';
import { type FormEventHandler, useMemo, useState } from 'react';
import PlatformLicenseController from '@/actions/App/Http/Controllers/Platform/PlatformLicenseController';
import InputError from '@/components/input-error';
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
import { Label } from '@/components/ui/label';
import {
    type ContractFieldsData,
    LicenseContractFields,
} from './license-contract-fields';
import {
    parseNonNegativeNumber,
    parsePositiveInt,
    suggestedExpiryForCycle,
    validateLicenseForm,
} from './license-validation';
import {
    type CompanyOption,
    formatDateDisplay,
    type ModuleCatalogItem,
    SELECT_CLASS,
    type SubscriptionPlanOption,
    todayDateInputValue,
} from './types';

interface LicenseIssueDialogProps {
    companies: CompanyOption[];
    modulesCatalog: ModuleCatalogItem[];
    coreModuleIds: number[];
    subscriptionPlans: SubscriptionPlanOption[];
    preselectedCompanyId?: number | null;
    onClose: () => void;
}

export function LicenseIssueDialog({
    companies,
    modulesCatalog,
    coreModuleIds,
    subscriptionPlans,
    preselectedCompanyId = null,
    onClose,
}: LicenseIssueDialogProps) {
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );

    const todayStr = todayDateInputValue();
    const defaultPlan = subscriptionPlans[0];
    const defaultCycle = defaultPlan?.billing_cycle ?? 'monthly';
    const initialCompany =
        companies.find((c) => c.id === preselectedCompanyId) ??
        companies.find((c) => c.administrative_status !== 'cancelled') ??
        companies[0];

    const form = useForm({
        company_id: (initialCompany?.id ?? '') as number | '',
        subscription_plan_id: (defaultPlan?.id ?? '') as number | '',
        license_key: '',
        plan_name: defaultPlan?.name ?? 'Plan Corporativo E-Commerce',
        billing_cycle: defaultCycle,
        currency_code: defaultPlan?.currency_code ?? 'PEN',
        price: String(defaultPlan?.price ?? 349),
        discount_amount: '0',
        administrative_status: 'active',
        starts_at: todayStr,
        expires_at: suggestedExpiryForCycle(todayStr, defaultCycle),
        grace_period_days: String(defaultPlan?.default_grace_days ?? 5),
        max_users: String(defaultPlan?.default_max_users ?? 10),
        max_branches: String(defaultPlan?.default_max_branches ?? 2),
        notes: '',
        module_ids: defaultPlan?.module_ids?.length
            ? Array.from(new Set([...coreModuleIds, ...defaultPlan.module_ids]))
            : coreModuleIds,
        generate_invoice: true,
    });

    const selectedCompany = useMemo(
        () => companies.find((c) => c.id === Number(form.data.company_id)),
        [companies, form.data.company_id],
    );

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

    const applyPlanPreset = (planIdValue: string) => {
        if (!planIdValue) {
            form.setData('subscription_plan_id', '');
            return;
        }
        const plan = subscriptionPlans.find(
            (p) => p.id === Number(planIdValue),
        );
        if (!plan) return;

        form.setData({
            ...form.data,
            subscription_plan_id: plan.id,
            plan_name: plan.name,
            billing_cycle: plan.billing_cycle,
            currency_code: plan.currency_code,
            price: String(plan.price),
            expires_at: suggestedExpiryForCycle(
                form.data.starts_at,
                plan.billing_cycle,
            ),
            grace_period_days: String(plan.default_grace_days),
            max_users: String(plan.default_max_users),
            max_branches: String(plan.default_max_branches),
            module_ids: Array.from(
                new Set([...coreModuleIds, ...plan.module_ids]),
            ),
        });
    };

    const setContractField = <K extends keyof ContractFieldsData>(
        field: K,
        value: ContractFieldsData[K],
    ) => {
        form.setData(field, value as never);
    };

    const handleSubmit: FormEventHandler = (e) => {
        e.preventDefault();

        const nextErrors = validateLicenseForm({
            requireCompany: true,
            company_id: form.data.company_id,
            license_key: form.data.license_key,
            plan_name: form.data.plan_name,
            billing_cycle: form.data.billing_cycle,
            currency_code: form.data.currency_code,
            price: form.data.price,
            discount_amount: form.data.discount_amount,
            starts_at: form.data.starts_at,
            expires_at: form.data.expires_at,
            grace_period_days: form.data.grace_period_days,
            max_users: form.data.max_users,
            max_branches: form.data.max_branches,
            notes: form.data.notes,
            occupiedSeats: selectedCompany?.occupied_seats ?? 0,
            activeLocations: selectedCompany?.active_locations_count ?? 0,
            checkQuotas: form.data.administrative_status === 'active',
            companyAdminStatus: selectedCompany?.administrative_status,
        });

        if (Object.keys(nextErrors).length > 0) {
            setClientErrors(nextErrors);
            return;
        }

        setClientErrors({});
        form.transform((data) => ({
            ...data,
            subscription_plan_id: data.subscription_plan_id || null,
            license_key: data.license_key.trim() || null,
            plan_name: data.plan_name.trim(),
            price: parseNonNegativeNumber(data.price),
            discount_amount: parseNonNegativeNumber(data.discount_amount),
            expires_at: data.expires_at || null,
            grace_period_days: data.expires_at
                ? Math.max(0, parseInt(data.grace_period_days || '0', 10) || 0)
                : 0,
            max_users: parsePositiveInt(data.max_users, 5),
            max_branches: parsePositiveInt(data.max_branches, 1),
            notes: data.notes.trim() || null,
        }));

        form.post(PlatformLicenseController.store.url(), {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>Emitir Nueva Licencia Empresarial</DialogTitle>
                    <DialogDescription>
                        Configura la vigencia temporal, cupos de usuarios y
                        módulos comerciales habilitados. El sistema valida
                        automáticamente que no existan solapamientos de fechas.
                    </DialogDescription>
                </DialogHeader>

                <form noValidate onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="issue-company">
                                Empresa Cliente{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <select
                                id="issue-company"
                                aria-invalid={Boolean(getError('company_id'))}
                                value={form.data.company_id}
                                onChange={(e) => {
                                    clearError('company_id');
                                    clearError('starts_at');
                                    clearError('max_users');
                                    clearError('max_branches');
                                    form.setData(
                                        'company_id',
                                        e.target.value
                                            ? Number(e.target.value)
                                            : '',
                                    );
                                }}
                                className={SELECT_CLASS}
                            >
                                <option value="">
                                    — Seleccione una empresa —
                                </option>
                                {companies.map((c) => (
                                    <option
                                        key={c.id}
                                        value={c.id}
                                        disabled={
                                            c.administrative_status ===
                                            'cancelled'
                                        }
                                    >
                                        {c.legal_name} ({c.tax_id_type}:{' '}
                                        {c.tax_id})
                                        {c.administrative_status === 'cancelled'
                                            ? ' — CANCELADA'
                                            : ''}
                                    </option>
                                ))}
                            </select>
                            <InputError message={getError('company_id')} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="issue-admin-status">
                                Estado Inicial{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <select
                                id="issue-admin-status"
                                aria-invalid={Boolean(
                                    getError('administrative_status'),
                                )}
                                value={form.data.administrative_status}
                                onChange={(e) => {
                                    clearError('administrative_status');
                                    form.setData(
                                        'administrative_status',
                                        e.target.value,
                                    );
                                }}
                                className={SELECT_CLASS}
                            >
                                <option value="active">
                                    Activa — Habilita operación comercial
                                    inmediata
                                </option>
                                <option value="draft">
                                    Borrador — Propuesta contractual sin
                                    vigencia
                                </option>
                            </select>
                            <InputError
                                message={getError('administrative_status')}
                            />
                        </div>
                    </div>

                    {selectedCompany?.effective_license.validity_status ===
                        'active' &&
                        form.data.administrative_status === 'active' && (
                            <Alert className="border-amber-500/40 bg-amber-500/10">
                                <AlertTriangle className="h-4 w-4 text-amber-600" />
                                <AlertTitle>
                                    Licencia Vigente Detectada
                                </AlertTitle>
                                <AlertDescription>
                                    Esta empresa ya tiene la licencia activa{' '}
                                    <code>
                                        {
                                            selectedCompany.effective_license
                                                .license_key
                                        }
                                    </code>{' '}
                                    (cobertura hasta{' '}
                                    {formatDateDisplay(
                                        selectedCompany.effective_license
                                            .effective_ends_at,
                                    )}
                                    ). Para extender o reemplazar usa{' '}
                                    <strong>Renovar</strong>, o programa una
                                    fecha de inicio posterior.
                                </AlertDescription>
                            </Alert>
                        )}

                    <LicenseContractFields
                        idPrefix="issue"
                        data={form.data}
                        getError={getError}
                        setField={setContractField}
                        clearError={clearError}
                        modulesCatalog={modulesCatalog}
                        coreModuleIds={coreModuleIds}
                        subscriptionPlans={subscriptionPlans}
                        onApplyPlanPreset={applyPlanPreset}
                        showPlanPreset={true}
                        showLicenseKey={true}
                        occupiedSeats={selectedCompany?.occupied_seats ?? 0}
                        activeLocations={
                            selectedCompany?.active_locations_count ?? 0
                        }
                    />

                    <div className="flex flex-wrap items-center gap-6 rounded-lg border bg-muted/30 p-3">
                        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                            <Checkbox
                                checked={form.data.generate_invoice}
                                onCheckedChange={(checked) =>
                                    form.setData(
                                        'generate_invoice',
                                        checked === true,
                                    )
                                }
                            />
                            <span>
                                Generar orden de cobro / factura automáticamente
                            </span>
                        </label>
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
                                    ? 'Emitiendo...'
                                    : 'Emitir Licencia'}
                            </Button>
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
