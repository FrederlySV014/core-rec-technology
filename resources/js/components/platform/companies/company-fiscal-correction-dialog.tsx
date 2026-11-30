import { useForm } from '@inertiajs/react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { type FormEventHandler, useMemo, useState } from 'react';
import InputError from '@/components/input-error';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    type FiscalCatalog,
    evaluatePeruvianRucHint,
    sanitizeGeneralTextInput,
    sanitizeTaxIdInput,
    validateTaxIdClient,
} from '@/lib/fiscal-validation';
import { type CompanyItem, SELECT_CLASS, getCountryConfig } from './types';

interface CompanyFiscalCorrectionDialogProps {
    company: CompanyItem;
    fiscalCatalog: FiscalCatalog;
    onClose: () => void;
    onSuccess: () => void;
}

export function CompanyFiscalCorrectionDialog({
    company,
    fiscalCatalog,
    onClose,
    onSuccess,
}: CompanyFiscalCorrectionDialogProps) {
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );

    const form = useForm({
        country_code: company.country_code,
        tax_id_type: company.tax_id_type,
        tax_id: company.tax_id,
        reason: '',
        confirm_slug: '',
    });

    const selectedCountry = getCountryConfig(
        fiscalCatalog,
        form.data.country_code,
    );
    const taxSpec =
        selectedCountry.tax_id_types.find(
            (t) => t.code === form.data.tax_id_type,
        ) ?? selectedCountry.tax_id_types[0];

    const rucHint = useMemo(() => {
        if (
            form.data.country_code !== 'PE' ||
            form.data.tax_id_type !== 'RUC'
        ) {
            return null;
        }
        return evaluatePeruvianRucHint(form.data.tax_id);
    }, [form.data.country_code, form.data.tax_id_type, form.data.tax_id]);

    const getError = (field: string): string | undefined => {
        return (
            clientErrors[field] ??
            (form.errors as Record<string, string | undefined>)[field]
        );
    };

    const clearClientError = (field: string) => {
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

    const handleSubmit: FormEventHandler = (e) => {
        e.preventDefault();

        const nextErrors: Record<string, string> = {};
        if (!form.data.country_code.trim()) {
            nextErrors.country_code = 'El país fiscal es obligatorio.';
        }
        if (!form.data.tax_id_type.trim()) {
            nextErrors.tax_id_type = 'El tipo de documento es obligatorio.';
        }
        const taxErr = validateTaxIdClient(
            form.data.country_code,
            form.data.tax_id_type,
            form.data.tax_id,
            fiscalCatalog,
        );
        if (taxErr) {
            nextErrors.tax_id = taxErr;
        }
        if (form.data.reason.trim().length < 10) {
            nextErrors.reason =
                'El motivo auditado debe tener al menos 10 caracteres.';
        }
        if (form.data.confirm_slug.trim().toLowerCase() !== company.slug) {
            nextErrors.confirm_slug = `Debe escribir exactamente "${company.slug}" para confirmar.`;
        }

        if (Object.keys(nextErrors).length > 0) {
            setClientErrors(nextErrors);
            return;
        }

        setClientErrors({});
        form.post(`/platform/companies/${company.id}/fiscal-identity/correct`, {
            preserveScroll: true,
            onSuccess,
        });
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                <form noValidate onSubmit={handleSubmit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                            <ShieldAlert className="h-5 w-5" />
                            Corrección Fiscal Extraordinaria
                        </DialogTitle>
                        <DialogDescription>
                            Procedimiento exclusivo de Superadministrador para{' '}
                            <strong>{company.legal_name}</strong>.
                        </DialogDescription>
                    </DialogHeader>

                    <Alert className="border-amber-500/40 bg-amber-500/10">
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                        <AlertTitle>
                            Operación Auditada y Sincronizada
                        </AlertTitle>
                        <AlertDescription>
                            Si la empresa tiene base comercial aprovisionada, se
                            actualizará de forma atómica tanto la base central
                            como <code>tenant_identity</code> en{' '}
                            <code>
                                {company.provisioning.database ??
                                    `rec_tenant_${company.id}`}
                            </code>
                            .
                        </AlertDescription>
                    </Alert>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                            <Label htmlFor="corr-country">
                                Nuevo País{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <select
                                id="corr-country"
                                aria-invalid={Boolean(getError('country_code'))}
                                className={SELECT_CLASS}
                                value={form.data.country_code}
                                onChange={(e) => {
                                    const nextCountry = getCountryConfig(
                                        fiscalCatalog,
                                        e.target.value,
                                    );
                                    clearClientError('country_code');
                                    clearClientError('tax_id_type');
                                    clearClientError('tax_id');
                                    form.setData((prev) => ({
                                        ...prev,
                                        country_code: nextCountry.code,
                                        tax_id_type:
                                            nextCountry.tax_id_types[0]?.code ??
                                            'TAX_ID',
                                        tax_id: '',
                                    }));
                                }}
                            >
                                {fiscalCatalog.countries.map((c) => (
                                    <option key={c.code} value={c.code}>
                                        {c.name} ({c.code})
                                    </option>
                                ))}
                            </select>
                            <InputError message={getError('country_code')} />
                        </div>

                        <div className="space-y-1">
                            <Label htmlFor="corr-tax-type">
                                Tipo Doc. Fiscal{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <select
                                id="corr-tax-type"
                                aria-invalid={Boolean(getError('tax_id_type'))}
                                className={SELECT_CLASS}
                                value={form.data.tax_id_type}
                                onChange={(e) => {
                                    clearClientError('tax_id_type');
                                    clearClientError('tax_id');
                                    form.setData((prev) => ({
                                        ...prev,
                                        tax_id_type: e.target.value,
                                        tax_id: '',
                                    }));
                                }}
                            >
                                {selectedCountry.tax_id_types.map((spec) => (
                                    <option key={spec.code} value={spec.code}>
                                        {spec.code}
                                    </option>
                                ))}
                            </select>
                            <InputError message={getError('tax_id_type')} />
                        </div>

                        <div className="space-y-1 sm:col-span-2">
                            <Label htmlFor="corr-tax-id">
                                Nuevo Número Fiscal{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="corr-tax-id"
                                aria-invalid={Boolean(getError('tax_id'))}
                                inputMode={
                                    taxSpec?.numeric_only ? 'numeric' : 'text'
                                }
                                maxLength={taxSpec?.max_length ?? 20}
                                value={form.data.tax_id}
                                onChange={(e) => {
                                    clearClientError('tax_id');
                                    form.setData(
                                        'tax_id',
                                        sanitizeTaxIdInput(
                                            e.target.value,
                                            Boolean(taxSpec?.numeric_only),
                                        ).slice(0, taxSpec?.max_length ?? 20),
                                    );
                                }}
                            />
                            <InputError message={getError('tax_id')} />
                            {rucHint && (
                                <p
                                    className={`text-xs ${
                                        rucHint.valid
                                            ? 'text-emerald-700 dark:text-emerald-300'
                                            : 'text-destructive'
                                    }`}
                                >
                                    {rucHint.message}
                                </p>
                            )}
                        </div>

                        <div className="space-y-1 sm:col-span-2">
                            <Label htmlFor="corr-reason">
                                Motivo Auditado (mín. 10 caracteres){' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <textarea
                                id="corr-reason"
                                rows={3}
                                aria-invalid={Boolean(getError('reason'))}
                                maxLength={500}
                                value={form.data.reason}
                                onChange={(e) => {
                                    clearClientError('reason');
                                    form.setData(
                                        'reason',
                                        sanitizeGeneralTextInput(
                                            e.target.value,
                                        ),
                                    );
                                }}
                                placeholder="Ej. Corrección de error material en digitación de RUC según Ficha RUC adjunta."
                                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20"
                            />
                            <InputError message={getError('reason')} />
                        </div>

                        <div className="space-y-1 sm:col-span-2">
                            <Label htmlFor="corr-confirm-slug">
                                Escriba{' '}
                                <code className="rounded bg-muted px-1">
                                    {company.slug}
                                </code>{' '}
                                para confirmar{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="corr-confirm-slug"
                                aria-invalid={Boolean(getError('confirm_slug'))}
                                value={form.data.confirm_slug}
                                onChange={(e) => {
                                    clearClientError('confirm_slug');
                                    form.setData(
                                        'confirm_slug',
                                        e.target.value
                                            .toLowerCase()
                                            .replace(/[^a-z0-9-]/g, ''),
                                    );
                                }}
                                placeholder={company.slug}
                            />
                            <InputError message={getError('confirm_slug')} />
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
                            <Button
                                type="submit"
                                variant="destructive"
                                disabled={form.processing}
                            >
                                Aplicar Corrección Fiscal
                            </Button>
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
