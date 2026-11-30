import { useForm } from '@inertiajs/react';
import { Calculator, Info } from 'lucide-react';
import { type FormEventHandler, useMemo, useState } from 'react';
import PlatformBillingController from '@/actions/App/Http/Controllers/Platform/PlatformBillingController';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    computeIgvBreakdown,
    sanitizeBillingNotesInput,
    sanitizeConceptInput,
    sanitizeInvoiceNumberInput,
    validateInvoiceForm,
} from './billing-validation';
import {
    addDaysInputValue,
    type BillingCompanyOption,
    EXTRAORDINARY_CATEGORIES,
    formatMoney,
    SELECT_CLASS,
    TEXTAREA_CLASS,
    todayInputValue,
} from './types';

interface InvoiceIssueDialogProps {
    companies: BillingCompanyOption[];
    onClose: () => void;
}

export function InvoiceIssueDialog({
    companies,
    onClose,
}: InvoiceIssueDialogProps) {
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );

    const todayStr = todayInputValue();
    const nextWeekStr = addDaysInputValue(7);

    const initialCompany =
        companies.find((c) => c.administrative_status !== 'cancelled') ??
        companies[0];
    const initialLicense = initialCompany?.licenses[0];

    const form = useForm({
        company_id: (initialCompany?.id ?? '') as number | '',
        license_id: (initialLicense?.id ?? '') as number | '',
        invoice_number: '',
        extraordinary_category: 'implementation',
        concept: '',
        currency_code: initialLicense?.currency_code || 'PEN',
        total_amount: '250',
        include_igv: true,
        issued_at: todayStr,
        due_at: nextWeekStr,
        notes: '',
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

    const handleCompanyChange = (companyIdVal: string) => {
        clearError('company_id');
        clearError('license_id');

        if (!companyIdVal) {
            form.setData({
                ...form.data,
                company_id: '',
                license_id: '',
            });
            return;
        }

        const companyId = Number(companyIdVal);
        const selectedComp = companies.find((c) => c.id === companyId);
        const firstLicense = selectedComp?.licenses[0];

        form.setData({
            ...form.data,
            company_id: companyId,
            license_id: firstLicense ? firstLicense.id : '',
            currency_code: firstLicense?.currency_code || 'PEN',
        });
    };

    const handleLicenseChange = (licenseIdVal: string) => {
        clearError('license_id');

        if (!licenseIdVal) {
            form.setData('license_id', '');
            return;
        }

        const licenseId = Number(licenseIdVal);
        const matched = selectedCompany?.licenses.find(
            (l) => l.id === licenseId,
        );

        if (matched) {
            form.setData({
                ...form.data,
                license_id: matched.id,
                currency_code: matched.currency_code,
            });
        } else {
            form.setData('license_id', licenseId);
        }
    };

    const igvPreview = computeIgvBreakdown(
        Number(form.data.total_amount),
        form.data.include_igv,
    );

    const handleSubmit: FormEventHandler = (e) => {
        e.preventDefault();

        const nextErrors = validateInvoiceForm({
            company_id: form.data.company_id,
            companyAdminStatus: selectedCompany?.administrative_status,
            invoice_number: form.data.invoice_number,
            extraordinary_category: form.data.extraordinary_category,
            concept: form.data.concept,
            currency_code: form.data.currency_code,
            total_amount: form.data.total_amount,
            issued_at: form.data.issued_at,
            due_at: form.data.due_at,
            notes: form.data.notes,
        });

        if (Object.keys(nextErrors).length > 0) {
            setClientErrors(nextErrors);
            return;
        }

        setClientErrors({});
        form.transform((data) => ({
            ...data,
            license_id: data.license_id || null,
            invoice_number: data.invoice_number.trim() || null,
            concept: data.concept.trim(),
            total_amount: Math.round(Number(data.total_amount) * 100) / 100,
            notes: data.notes.trim() || null,
        }));

        form.post(PlatformBillingController.storeInvoice.url(), {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>
                        Emitir Cargo Extraordinario (Fuera de Plan)
                    </DialogTitle>
                    <DialogDescription>
                        Genera una orden de cobro excepcional para servicios
                        adicionales fuera del ciclo automático de suscripción.
                    </DialogDescription>
                </DialogHeader>

                <Alert className="border-primary/30 bg-primary/5">
                    <Info className="h-4 w-4 text-primary" />
                    <AlertTitle>Facturación Recurrente Automatizada</AlertTitle>
                    <AlertDescription>
                        Las cuotas periódicas de suscripción se emiten
                        automáticamente en cada corte sin duplicados. Esta orden
                        quedará pendiente para que el cliente la pague por
                        pasarela digital o envíe su constancia bancaria.
                    </AlertDescription>
                </Alert>

                <form noValidate onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5 sm:col-span-2">
                            <Label htmlFor="inv-company">
                                Empresa Cliente{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <select
                                id="inv-company"
                                aria-invalid={Boolean(getError('company_id'))}
                                value={form.data.company_id}
                                onChange={(e) =>
                                    handleCompanyChange(e.target.value)
                                }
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
                            <Label htmlFor="inv-category">
                                Categoría del Cargo{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <select
                                id="inv-category"
                                aria-invalid={Boolean(
                                    getError('extraordinary_category'),
                                )}
                                value={form.data.extraordinary_category}
                                onChange={(e) => {
                                    clearError('extraordinary_category');
                                    form.setData(
                                        'extraordinary_category',
                                        e.target.value,
                                    );
                                }}
                                className={SELECT_CLASS}
                            >
                                {EXTRAORDINARY_CATEGORIES.map((cat) => (
                                    <option key={cat.value} value={cat.value}>
                                        {cat.label}
                                    </option>
                                ))}
                            </select>
                            <InputError
                                message={getError('extraordinary_category')}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="inv-license">
                                Licencia Referencial (Opcional)
                            </Label>
                            <select
                                id="inv-license"
                                aria-invalid={Boolean(getError('license_id'))}
                                value={form.data.license_id}
                                onChange={(e) =>
                                    handleLicenseChange(e.target.value)
                                }
                                className={SELECT_CLASS}
                                disabled={!selectedCompany}
                            >
                                <option value="">
                                    Sin licencia específica
                                </option>
                                {selectedCompany?.licenses.map((l) => (
                                    <option key={l.id} value={l.id}>
                                        {l.license_key} — {l.plan_name}
                                    </option>
                                ))}
                            </select>
                            <InputError message={getError('license_id')} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="inv-concept">
                                Concepto Detallado{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="inv-concept"
                                maxLength={200}
                                aria-invalid={Boolean(getError('concept'))}
                                value={form.data.concept}
                                onChange={(e) => {
                                    clearError('concept');
                                    form.setData(
                                        'concept',
                                        sanitizeConceptInput(e.target.value),
                                    );
                                }}
                                placeholder="Ej. Migración de catálogo histórico SUNAT"
                            />
                            <InputError message={getError('concept')} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="inv-number">
                                N° Comprobante (Opcional)
                            </Label>
                            <Input
                                id="inv-number"
                                maxLength={50}
                                aria-invalid={Boolean(
                                    getError('invoice_number'),
                                )}
                                value={form.data.invoice_number}
                                onChange={(e) => {
                                    clearError('invoice_number');
                                    form.setData(
                                        'invoice_number',
                                        sanitizeInvoiceNumberInput(
                                            e.target.value,
                                        ),
                                    );
                                }}
                                placeholder="Auto F001-000XXX si se deja vacío"
                                className="font-mono uppercase"
                            />
                            <InputError message={getError('invoice_number')} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="inv-total">
                                Importe Total{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="inv-total"
                                type="number"
                                step="0.01"
                                min="0.01"
                                max={9999999}
                                aria-invalid={Boolean(getError('total_amount'))}
                                value={form.data.total_amount}
                                onChange={(e) => {
                                    clearError('total_amount');
                                    form.setData(
                                        'total_amount',
                                        e.target.value,
                                    );
                                }}
                            />
                            <InputError message={getError('total_amount')} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="inv-currency">
                                Moneda{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <select
                                id="inv-currency"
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
                                <option value="PEN">Soles (PEN)</option>
                                <option value="USD">Dólares (USD)</option>
                            </select>
                            <InputError message={getError('currency_code')} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="inv-issued">
                                Fecha Emisión{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="inv-issued"
                                type="date"
                                aria-invalid={Boolean(getError('issued_at'))}
                                value={form.data.issued_at}
                                onChange={(e) => {
                                    clearError('issued_at');
                                    clearError('due_at');
                                    form.setData('issued_at', e.target.value);
                                }}
                            />
                            <InputError message={getError('issued_at')} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="inv-due">
                                Fecha Vencimiento{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="inv-due"
                                type="date"
                                min={form.data.issued_at || undefined}
                                aria-invalid={Boolean(getError('due_at'))}
                                value={form.data.due_at}
                                onChange={(e) => {
                                    clearError('due_at');
                                    form.setData('due_at', e.target.value);
                                }}
                            />
                            <InputError message={getError('due_at')} />
                        </div>

                        {/* IGV Toggle + Live Breakdown */}
                        <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-xs sm:col-span-2">
                            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                                <Checkbox
                                    checked={form.data.include_igv}
                                    onCheckedChange={(c) =>
                                        form.setData('include_igv', c === true)
                                    }
                                />
                                <span>
                                    Desglosar IGV (18%) dentro del total
                                </span>
                            </label>
                            <div className="flex flex-wrap items-center gap-4 pt-1 text-muted-foreground">
                                <span className="flex items-center gap-1">
                                    <Calculator className="h-3.5 w-3.5 text-primary" />
                                    Subtotal:{' '}
                                    <strong className="text-foreground">
                                        {formatMoney(
                                            igvPreview.subtotal,
                                            form.data.currency_code,
                                        )}
                                    </strong>
                                </span>
                                <span>
                                    IGV (18%):{' '}
                                    <strong className="text-foreground">
                                        {formatMoney(
                                            igvPreview.taxAmount,
                                            form.data.currency_code,
                                        )}
                                    </strong>
                                </span>
                                <span>
                                    Total:{' '}
                                    <strong className="text-primary">
                                        {formatMoney(
                                            igvPreview.total,
                                            form.data.currency_code,
                                        )}
                                    </strong>
                                </span>
                            </div>
                        </div>

                        <div className="space-y-1.5 sm:col-span-2">
                            <Label htmlFor="inv-notes">
                                Alcance / Orden de Trabajo (Notas)
                            </Label>
                            <textarea
                                id="inv-notes"
                                rows={2}
                                maxLength={1000}
                                aria-invalid={Boolean(getError('notes'))}
                                value={form.data.notes}
                                onChange={(e) => {
                                    clearError('notes');
                                    form.setData(
                                        'notes',
                                        sanitizeBillingNotesInput(
                                            e.target.value,
                                        ),
                                    );
                                }}
                                placeholder="Detalles contractuales u orden de servicio aprobada por el cliente..."
                                className={TEXTAREA_CLASS}
                            />
                            <InputError message={getError('notes')} />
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
                                    ? 'Emitiendo...'
                                    : 'Emitir Cargo Extraordinario'}
                            </Button>
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
