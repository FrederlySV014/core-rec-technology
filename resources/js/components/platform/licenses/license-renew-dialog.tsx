import { useForm } from '@inertiajs/react';
import { type FormEventHandler, useMemo, useState } from 'react';
import PlatformLicenseController from '@/actions/App/Http/Controllers/Platform/PlatformLicenseController';
import InputError from '@/components/input-error';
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
    computeSuggestedRenewStart,
    parseNonNegativeNumber,
    parsePositiveInt,
    suggestedExpiryForCycle,
    validateLicenseForm,
} from './license-validation';
import {
    type CompanyOption,
    type LicenseItem,
    type ModuleCatalogItem,
    SELECT_CLASS,
    type SubscriptionPlanOption,
    todayDateInputValue,
} from './types';

interface LicenseRenewDialogProps {
    companies: CompanyOption[];
    modulesCatalog: ModuleCatalogItem[];
    coreModuleIds: number[];
    subscriptionPlans: SubscriptionPlanOption[];
    initialLicense?: LicenseItem | null;
    onClose: () => void;
}

export function LicenseRenewDialog({
    companies,
    modulesCatalog,
    coreModuleIds,
    subscriptionPlans,
    initialLicense = null,
    onClose,
}: LicenseRenewDialogProps) {
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );

    const initialCompany =
        companies.find((c) => c.id === initialLicense?.company_id) ??
        companies.find((c) => c.administrative_status !== 'cancelled') ??
        companies[0];

    const initialStart = computeSuggestedRenewStart(initialCompany);
    const initialCycle =
        initialLicense?.billing_cycle ??
        initialCompany?.latest_license?.billing_cycle ??
        'annual';

    const form = useForm({
        company_id: (initialCompany?.id ?? '') as number | '',
        subscription_plan_id: (initialLicense?.subscription_plan_id ??
            initialCompany?.latest_license?.subscription_plan_id ??
            '') as number | '',
        license_key: '',
        plan_name:
            initialLicense?.plan_name ??
            initialCompany?.latest_license?.plan_name ??
            'Plan Corporativo Renovado',
        billing_cycle: initialCycle,
        currency_code:
            initialLicense?.currency_code ??
            initialCompany?.latest_license?.currency_code ??
            'PEN',
        price: String(
            initialLicense?.price ??
                initialCompany?.latest_license?.price ??
                349,
        ),
        discount_amount: String(
            initialLicense?.discount_amount ??
                initialCompany?.latest_license?.discount_amount ??
                0,
        ),
        starts_at: initialStart || todayDateInputValue(),
        expires_at: suggestedExpiryForCycle(
            initialStart || todayDateInputValue(),
            initialCycle,
        ),
        grace_period_days: String(
            initialLicense?.grace_period_days ??
                initialCompany?.latest_license?.grace_period_days ??
                5,
        ),
        max_users: String(
            initialLicense?.max_users ??
                initialCompany?.latest_license?.max_users ??
                10,
        ),
        max_branches: String(
            initialLicense?.max_branches ??
                initialCompany?.latest_license?.max_branches ??
                2,
        ),
        notes: 'Renovación de contrato comercial',
        module_ids: Array.from(
            new Set([
                ...coreModuleIds,
                ...(initialLicense?.module_ids ??
                    initialCompany?.latest_license?.module_ids ??
                    []),
            ]),
        ),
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

    const handleCompanyChange = (nextCompanyId: number | '') => {
        clearError('company_id');
        clearError('starts_at');
        clearError('max_users');
        clearError('max_branches');

        const nextCompany = companies.find((c) => c.id === nextCompanyId);
        const suggestedStart = computeSuggestedRenewStart(nextCompany);
        const latest = nextCompany?.latest_license;
        const cycle = latest?.billing_cycle ?? form.data.billing_cycle;

        form.setData({
            ...form.data,
            company_id: nextCompanyId,
            subscription_plan_id: latest?.subscription_plan_id ?? '',
            plan_name: latest?.plan_name ?? form.data.plan_name,
            billing_cycle: cycle,
            currency_code: latest?.currency_code ?? form.data.currency_code,
            price: String(latest?.price ?? form.data.price),
            discount_amount: String(latest?.discount_amount ?? 0),
            starts_at: suggestedStart,
            expires_at: suggestedExpiryForCycle(suggestedStart, cycle),
            grace_period_days: String(latest?.grace_period_days ?? 5),
            max_users: String(
                Math.max(
                    nextCompany?.occupied_seats ?? 1,
                    latest?.max_users ?? 10,
                ),
            ),
            max_branches: String(
                Math.max(
                    nextCompany?.active_locations_count ?? 1,
                    latest?.max_branches ?? 2,
                ),
            ),
            module_ids: Array.from(
                new Set([...coreModuleIds, ...(latest?.module_ids ?? [])]),
            ),
        });
    };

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
            checkQuotas: true,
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

        form.post(PlatformLicenseController.renew.url(), {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>Renovar Contrato de Licencia</DialogTitle>
                    <DialogDescription>
                        Si la empresa se encuentra en periodo de gracia, la
                        renovación truncará automáticamente el periodo anterior
                        en el inicio exacto del nuevo contrato.
                    </DialogDescription>
                </DialogHeader>

                <form noValidate onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="renew-company">
                            Empresa a Renovar{' '}
                            <span className="text-destructive">*</span>
                        </Label>
                        <select
                            id="renew-company"
                            aria-invalid={Boolean(getError('company_id'))}
                            value={form.data.company_id}
                            onChange={(e) =>
                                handleCompanyChange(
                                    e.target.value
                                        ? Number(e.target.value)
                                        : '',
                                )
                            }
                            className={SELECT_CLASS}
                        >
                            <option value="">— Seleccione una empresa —</option>
                            {companies.map((c) => (
                                <option
                                    key={c.id}
                                    value={c.id}
                                    disabled={
                                        c.administrative_status === 'cancelled'
                                    }
                                >
                                    {c.legal_name} ({c.tax_id_type}: {c.tax_id})
                                    {c.administrative_status === 'cancelled'
                                        ? ' — CANCELADA'
                                        : ''}
                                </option>
                            ))}
                        </select>
                        <InputError message={getError('company_id')} />
                    </div>

                    <LicenseContractFields
                        idPrefix="renew"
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
                                Generar orden de cobro / factura de renovación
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
                                    ? 'Renovando...'
                                    : 'Confirmar Renovación'}
                            </Button>
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
