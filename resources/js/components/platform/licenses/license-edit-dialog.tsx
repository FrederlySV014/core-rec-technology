import { useForm } from '@inertiajs/react';
import { Lock } from 'lucide-react';
import { type FormEventHandler, useState } from 'react';
import PlatformLicenseController from '@/actions/App/Http/Controllers/Platform/PlatformLicenseController';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    type ContractFieldsData,
    LicenseContractFields,
} from './license-contract-fields';
import {
    parseNonNegativeNumber,
    parsePositiveInt,
    validateLicenseForm,
} from './license-validation';
import {
    type LicenseItem,
    type ModuleCatalogItem,
    toDateInputValue,
} from './types';

interface LicenseEditDialogProps {
    license: LicenseItem;
    modulesCatalog: ModuleCatalogItem[];
    coreModuleIds: number[];
    onClose: () => void;
}

export function LicenseEditDialog({
    license,
    modulesCatalog,
    coreModuleIds,
    onClose,
}: LicenseEditDialogProps) {
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );

    const isCancelled = license.administrative_status === 'cancelled';

    const form = useForm({
        subscription_plan_id: (license.subscription_plan_id ?? '') as
            | number
            | '',
        plan_name: license.plan_name,
        billing_cycle: license.billing_cycle ?? 'monthly',
        currency_code: license.currency_code ?? 'PEN',
        price: String(license.price ?? 0),
        discount_amount: String(license.discount_amount ?? 0),
        starts_at: toDateInputValue(license.starts_at),
        expires_at: toDateInputValue(license.expires_at),
        grace_period_days: String(license.grace_period_days),
        max_users: String(license.max_users),
        max_branches: String(license.max_branches),
        notes: license.notes || '',
        module_ids: Array.from(
            new Set([...coreModuleIds, ...license.module_ids]),
        ),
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

    const setContractField = <K extends keyof ContractFieldsData>(
        field: K,
        value: ContractFieldsData[K],
    ) => {
        if (field === 'license_key') {
            return;
        }
        form.setData(field, value as never);
    };

    const handleSubmit: FormEventHandler = (e) => {
        e.preventDefault();
        if (isCancelled) return;

        const nextErrors = validateLicenseForm({
            requireCompany: false,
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
            occupiedSeats: license.company?.occupied_seats ?? 0,
            activeLocations: license.company?.active_locations_count ?? 0,
            checkQuotas: ['active', 'suspended'].includes(
                license.administrative_status,
            ),
        });

        if (Object.keys(nextErrors).length > 0) {
            setClientErrors(nextErrors);
            return;
        }

        setClientErrors({});
        form.transform((data) => ({
            ...data,
            subscription_plan_id: data.subscription_plan_id || null,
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

        form.put(PlatformLicenseController.update.url(license.id), {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>
                        Editar Licencia {license.license_key}
                    </DialogTitle>
                    <DialogDescription>
                        Modifica parámetros contractuales, cupos de asientos o
                        módulos habilitados para{' '}
                        <strong>{license.company?.legal_name}</strong>.
                    </DialogDescription>
                </DialogHeader>

                {isCancelled && (
                    <Alert className="border-amber-500/40 bg-amber-500/10">
                        <Lock className="h-4 w-4 text-amber-600" />
                        <AlertTitle>Licencia Cancelada</AlertTitle>
                        <AlertDescription>
                            Este contrato fue cancelado definitivamente y no
                            puede modificarse. Emite o renueva un nuevo contrato
                            si la empresa reactiva el servicio.
                        </AlertDescription>
                    </Alert>
                )}

                <form noValidate onSubmit={handleSubmit} className="space-y-4">
                    <LicenseContractFields
                        idPrefix="edit"
                        data={form.data}
                        getError={getError}
                        setField={setContractField}
                        clearError={clearError}
                        modulesCatalog={modulesCatalog}
                        coreModuleIds={coreModuleIds}
                        showPlanPreset={false}
                        showLicenseKey={false}
                        occupiedSeats={license.company?.occupied_seats ?? 0}
                        activeLocations={
                            license.company?.active_locations_count ?? 0
                        }
                        disabled={isCancelled}
                    />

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
                            {!isCancelled && (
                                <Button
                                    type="submit"
                                    disabled={form.processing}
                                >
                                    {form.processing
                                        ? 'Guardando...'
                                        : 'Guardar Cambios'}
                                </Button>
                            )}
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
