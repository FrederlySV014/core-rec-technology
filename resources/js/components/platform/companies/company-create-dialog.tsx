import { useForm } from '@inertiajs/react';
import { AlertTriangle, ChevronDown, ChevronUp, Lock } from 'lucide-react';
import { type FormEventHandler, useMemo, useState } from 'react';
import InputError from '@/components/input-error';
import {
    CompanyLegalFields,
    type CompanyLegalFormValues,
} from '@/components/platform/company-legal-fields';
import { InternationalPhoneInput } from '@/components/platform/international-phone-input';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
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
    sanitizePersonNameInput,
    sanitizeTaxIdInput,
    slugify,
    validateCompanyFormClient,
} from '@/lib/fiscal-validation';
import { CompanyImageUpload } from './company-image-upload';
import {
    EMPTY_LEGAL_FIELDS,
    IDENTITY_MEDIA_FIELDS,
    LEGAL_ADDRESS_FIELDS,
    REP_NOTES_FIELDS,
    SELECT_CLASS,
    getCountryConfig,
} from './types';

interface CompanyCreateDialogProps {
    fiscalCatalog: FiscalCatalog;
    existingCompanyNames?: Array<{
        id: number;
        country_code: string;
        legal_name: string;
    }>;
    onClose: () => void;
}

function normalizeNameForComparison(value: string): string {
    return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function CompanyCreateDialog({
    fiscalCatalog,
    existingCompanyNames = [],
    onClose,
}: CompanyCreateDialogProps) {
    const [showLegalSection, setShowLegalSection] = useState(false);
    const [showMediaSection, setShowMediaSection] = useState(false);
    const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );

    const form = useForm({
        legal_name: '',
        trade_name: '',
        country_code: 'PE',
        tax_id_type: 'RUC',
        tax_id: '',
        slug: '',
        contact_email: '',
        contact_phone: '',
        administrative_status: 'active',
        owner_email: '',
        owner_name: '',
        logo: null as File | null,
        legal_rep_photo: null as File | null,
        ...EMPTY_LEGAL_FIELDS,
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

    const duplicateLegalNameMatch = useMemo(() => {
        const normalized = normalizeNameForComparison(form.data.legal_name);
        if (normalized.length < 2) {
            return null;
        }

        const match = existingCompanyNames.find(
            (item) =>
                item.country_code === form.data.country_code &&
                normalizeNameForComparison(item.legal_name) === normalized,
        );

        return match?.legal_name ?? null;
    }, [existingCompanyNames, form.data.country_code, form.data.legal_name]);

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

    const mergedAllErrors = useMemo(() => {
        return {
            ...(form.errors as Record<string, string | undefined>),
            ...clientErrors,
        };
    }, [form.errors, clientErrors]);

    const mergedLegalErrors = mergedAllErrors as Partial<
        Record<keyof CompanyLegalFormValues, string>
    >;

    const hasValidationErrors =
        Object.keys(clientErrors).length > 0 ||
        Object.keys(form.errors).length > 0;

    const handleSubmit: FormEventHandler = (e) => {
        e.preventDefault();

        const clientErrs = validateCompanyFormClient(form.data, fiscalCatalog, {
            requireSlug: true,
            validateFiscalIdentity: true,
        });

        if (Object.keys(clientErrs).length > 0) {
            setClientErrors(clientErrs);
            const errKeys = Object.keys(clientErrs);
            if (
                errKeys.some(
                    (k) =>
                        LEGAL_ADDRESS_FIELDS.includes(k) ||
                        REP_NOTES_FIELDS.includes(k),
                )
            ) {
                setShowLegalSection(true);
            }
            if (errKeys.some((k) => IDENTITY_MEDIA_FIELDS.includes(k))) {
                setShowMediaSection(true);
            }
            return;
        }

        setClientErrors({});

        form.transform((data) => {
            const payload: Record<string, unknown> = { ...data };
            if (!data.logo) {
                delete payload.logo;
            }
            if (!data.legal_rep_photo) {
                delete payload.legal_rep_photo;
            }
            return payload;
        });

        form.post('/platform/companies', {
            forceFormData: true,
            preserveScroll: true,
            onError: (serverErrors) => {
                const keys = Object.keys(serverErrors);
                if (
                    keys.some(
                        (k) =>
                            LEGAL_ADDRESS_FIELDS.includes(k) ||
                            REP_NOTES_FIELDS.includes(k),
                    )
                ) {
                    setShowLegalSection(true);
                }
                if (keys.some((k) => IDENTITY_MEDIA_FIELDS.includes(k))) {
                    setShowMediaSection(true);
                }
            },
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[90vh] w-[95vw] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
                <form
                    noValidate
                    onSubmit={handleSubmit}
                    className="flex min-h-0 flex-1 flex-col"
                >
                    <div className="shrink-0 border-b px-6 pt-5 pb-3">
                        <DialogHeader>
                            <DialogTitle>
                                Registrar Nueva Empresa en Plataforma
                            </DialogTitle>
                            <DialogDescription>
                                Registra la identidad fiscal y legal de la
                                organización, materializa sus roles base y envía
                                acceso seguro al titular. Las sucursales se
                                gestionan luego desde su ERP.
                            </DialogDescription>
                        </DialogHeader>
                    </div>

                    <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            <div className="space-y-1">
                                <Label htmlFor="create-country">
                                    País Fiscal{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <select
                                    id="create-country"
                                    aria-invalid={Boolean(
                                        getError('country_code'),
                                    )}
                                    className={SELECT_CLASS}
                                    value={form.data.country_code}
                                    onChange={(e) => {
                                        const nextCountry = getCountryConfig(
                                            fiscalCatalog,
                                            e.target.value,
                                        );
                                        const firstTaxType =
                                            nextCountry.tax_id_types[0]?.code ??
                                            'TAX_ID';
                                        clearClientError('country_code');
                                        clearClientError('tax_id_type');
                                        clearClientError('tax_id');
                                        form.setData((prev) => ({
                                            ...prev,
                                            country_code: nextCountry.code,
                                            tax_id_type: firstTaxType,
                                            tax_id: '',
                                            tax_regime: '',
                                            tax_status: '',
                                            tax_condition: '',
                                            ubigeo: '',
                                        }));
                                    }}
                                >
                                    {fiscalCatalog.countries.map((c) => (
                                        <option key={c.code} value={c.code}>
                                            {c.name} ({c.code})
                                        </option>
                                    ))}
                                </select>
                                <InputError
                                    message={getError('country_code')}
                                />
                            </div>

                            <div className="space-y-1">
                                <Label htmlFor="create-tax-type">
                                    Tipo Doc. Fiscal{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <select
                                    id="create-tax-type"
                                    aria-invalid={Boolean(
                                        getError('tax_id_type'),
                                    )}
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
                                    {selectedCountry.tax_id_types.map(
                                        (spec) => (
                                            <option
                                                key={spec.code}
                                                value={spec.code}
                                            >
                                                {spec.label}
                                            </option>
                                        ),
                                    )}
                                </select>
                                <InputError message={getError('tax_id_type')} />
                            </div>

                            <div className="space-y-1">
                                <Label htmlFor="create-tax-id">
                                    Número Fiscal{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="create-tax-id"
                                    aria-invalid={Boolean(getError('tax_id'))}
                                    inputMode={
                                        taxSpec?.numeric_only
                                            ? 'numeric'
                                            : 'text'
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
                                            ).slice(
                                                0,
                                                taxSpec?.max_length ?? 20,
                                            ),
                                        );
                                    }}
                                    placeholder={taxSpec?.placeholder ?? ''}
                                />
                                <InputError message={getError('tax_id')} />
                            </div>

                            {rucHint && (
                                <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs sm:col-span-2 lg:col-span-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Badge
                                            variant={
                                                rucHint.valid
                                                    ? 'secondary'
                                                    : 'destructive'
                                            }
                                        >
                                            {rucHint.badgeLabel ??
                                                'Validación RUC SUNAT'}
                                        </Badge>
                                        <span
                                            className={
                                                rucHint.valid
                                                    ? 'text-emerald-700 dark:text-emerald-300'
                                                    : 'text-destructive'
                                            }
                                        >
                                            {rucHint.message}
                                        </span>
                                    </div>
                                </div>
                            )}

                            <div className="space-y-1 sm:col-span-2">
                                <Label htmlFor="create-legal-name">
                                    Razón Social / Nombre Legal{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="create-legal-name"
                                    aria-invalid={Boolean(
                                        getError('legal_name'),
                                    )}
                                    maxLength={200}
                                    value={form.data.legal_name}
                                    onChange={(e) => {
                                        const val = sanitizeGeneralTextInput(
                                            e.target.value,
                                        );
                                        clearClientError('legal_name');
                                        if (!slugManuallyEdited) {
                                            clearClientError('slug');
                                        }
                                        form.setData((prev) => ({
                                            ...prev,
                                            legal_name: val,
                                            slug: slugManuallyEdited
                                                ? prev.slug
                                                : slugify(
                                                      prev.trade_name || val,
                                                  ),
                                        }));
                                    }}
                                    placeholder="Ej. Inversiones Tecnológicas S.A.C."
                                />
                                <InputError message={getError('legal_name')} />
                            </div>

                            <div className="space-y-1">
                                <Label htmlFor="create-admin-status">
                                    Estado Inicial{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <select
                                    id="create-admin-status"
                                    aria-invalid={Boolean(
                                        getError('administrative_status'),
                                    )}
                                    className={SELECT_CLASS}
                                    value={form.data.administrative_status}
                                    onChange={(e) => {
                                        clearClientError(
                                            'administrative_status',
                                        );
                                        form.setData(
                                            'administrative_status',
                                            e.target.value,
                                        );
                                    }}
                                >
                                    <option value="active">
                                        Activa (Operativa inmediata)
                                    </option>
                                    <option value="pending">
                                        Pendiente (Permite corregir RUC antes de
                                        aprovisionar)
                                    </option>
                                </select>
                                <InputError
                                    message={getError('administrative_status')}
                                />
                            </div>

                            {duplicateLegalNameMatch && (
                                <Alert className="border-amber-500/40 bg-amber-500/10 py-2 sm:col-span-2 lg:col-span-3">
                                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                                    <AlertTitle className="text-xs font-semibold">
                                        Posible homonimia en{' '}
                                        {selectedCountry.name}
                                    </AlertTitle>
                                    <AlertDescription className="text-xs">
                                        Ya existe otra organización registrada
                                        como{' '}
                                        <strong>
                                            {duplicateLegalNameMatch}
                                        </strong>
                                        . Verifica el RUC / Tax ID (solo se
                                        impide registrar el mismo documento
                                        fiscal dos veces).
                                    </AlertDescription>
                                </Alert>
                            )}

                            <div className="space-y-1">
                                <Label htmlFor="create-trade-name">
                                    Nombre Comercial
                                </Label>
                                <Input
                                    id="create-trade-name"
                                    aria-invalid={Boolean(
                                        getError('trade_name'),
                                    )}
                                    maxLength={200}
                                    value={form.data.trade_name}
                                    onChange={(e) => {
                                        const val = sanitizeGeneralTextInput(
                                            e.target.value,
                                        );
                                        clearClientError('trade_name');
                                        if (!slugManuallyEdited) {
                                            clearClientError('slug');
                                        }
                                        form.setData((prev) => ({
                                            ...prev,
                                            trade_name: val,
                                            slug: slugManuallyEdited
                                                ? prev.slug
                                                : slugify(
                                                      val || prev.legal_name,
                                                  ),
                                        }));
                                    }}
                                    placeholder="Ej. InvTech Store"
                                />
                                <InputError message={getError('trade_name')} />
                            </div>

                            <div className="space-y-1">
                                <Label htmlFor="create-contact-email">
                                    Correo de Contacto{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="create-contact-email"
                                    type="email"
                                    aria-invalid={Boolean(
                                        getError('contact_email'),
                                    )}
                                    maxLength={255}
                                    value={form.data.contact_email}
                                    onChange={(e) => {
                                        clearClientError('contact_email');
                                        form.setData(
                                            'contact_email',
                                            e.target.value.replace(/\s+/g, ''),
                                        );
                                    }}
                                    placeholder="contacto@empresa.pe"
                                />
                                <InputError
                                    message={getError('contact_email')}
                                />
                            </div>

                            <div className="space-y-1">
                                <Label htmlFor="create-contact-phone">
                                    Teléfono de Contacto
                                </Label>
                                <InternationalPhoneInput
                                    id="create-contact-phone"
                                    value={form.data.contact_phone}
                                    countries={fiscalCatalog.countries}
                                    defaultCountryCode={form.data.country_code}
                                    invalid={Boolean(getError('contact_phone'))}
                                    onChange={(formatted) => {
                                        clearClientError('contact_phone');
                                        form.setData(
                                            'contact_phone',
                                            formatted,
                                        );
                                    }}
                                />
                                <InputError
                                    message={getError('contact_phone')}
                                />
                            </div>

                            <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <Label htmlFor="create-slug">
                                        Identificador de Ruta Permanente (Slug){' '}
                                        <span className="text-destructive">
                                            *
                                        </span>
                                    </Label>
                                    {slugManuallyEdited && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSlugManuallyEdited(false);
                                                clearClientError('slug');
                                                form.setData(
                                                    'slug',
                                                    slugify(
                                                        form.data.trade_name ||
                                                            form.data
                                                                .legal_name,
                                                    ),
                                                );
                                            }}
                                            className="text-xs font-medium text-primary hover:underline"
                                        >
                                            Restaurar automático
                                        </button>
                                    )}
                                </div>
                                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                    <div className="flex flex-1 items-center overflow-hidden rounded-md border border-input bg-transparent shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
                                        <span className="border-r border-input bg-muted/40 px-3 py-2 font-mono text-xs text-muted-foreground">
                                            /app/
                                        </span>
                                        <input
                                            id="create-slug"
                                            aria-invalid={Boolean(
                                                getError('slug'),
                                            )}
                                            maxLength={100}
                                            value={form.data.slug}
                                            onChange={(e) => {
                                                setSlugManuallyEdited(true);
                                                clearClientError('slug');
                                                form.setData(
                                                    'slug',
                                                    slugify(e.target.value),
                                                );
                                            }}
                                            placeholder="invtech-store"
                                            className="h-9 w-full bg-transparent px-3 py-1 font-mono text-sm outline-none placeholder:text-muted-foreground"
                                        />
                                    </div>
                                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                                        <Lock className="mr-1 inline h-3 w-3" />
                                        Será inmutable después de registrar la
                                        empresa.
                                    </p>
                                </div>
                                <InputError message={getError('slug')} />
                            </div>

                            {/* Collapsible Visual Identity (Logo + Legal Rep Photo for SaaS Dossier) */}
                            <div className="border-t pt-3 sm:col-span-2 lg:col-span-3">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setShowMediaSection((prev) => !prev)
                                    }
                                    className="flex w-full items-center justify-between rounded-md border bg-muted/30 px-3 py-2 text-left text-xs font-semibold tracking-wide uppercase hover:bg-muted/50"
                                >
                                    <span>
                                        Identidad Visual y Representante
                                        (Opcional)
                                    </span>
                                    {showMediaSection ? (
                                        <ChevronUp className="h-4 w-4" />
                                    ) : (
                                        <ChevronDown className="h-4 w-4" />
                                    )}
                                </button>

                                {showMediaSection && (
                                    <div className="mt-3 grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
                                        <CompanyImageUpload
                                            id="create-company-logo"
                                            label="Logo de la Empresa"
                                            hint="PNG, JPG o WEBP (máx. 2 MB)"
                                            currentUrl={null}
                                            file={form.data.logo}
                                            removed={false}
                                            aspect="square"
                                            maxSizeMb={2}
                                            error={getError('logo')}
                                            onFileChange={(file) => {
                                                clearClientError('logo');
                                                form.setData('logo', file);
                                            }}
                                            onRemove={() => {
                                                clearClientError('logo');
                                                form.setData('logo', null);
                                            }}
                                        />

                                        <CompanyImageUpload
                                            id="create-rep-photo"
                                            label="Foto del Representante Legal"
                                            hint="Opcional para el Expediente 360° (máx. 2 MB)"
                                            currentUrl={null}
                                            file={form.data.legal_rep_photo}
                                            removed={false}
                                            aspect="avatar"
                                            maxSizeMb={2}
                                            error={getError('legal_rep_photo')}
                                            onFileChange={(file) => {
                                                clearClientError(
                                                    'legal_rep_photo',
                                                );
                                                form.setData(
                                                    'legal_rep_photo',
                                                    file,
                                                );
                                            }}
                                            onRemove={() => {
                                                clearClientError(
                                                    'legal_rep_photo',
                                                );
                                                form.setData(
                                                    'legal_rep_photo',
                                                    null,
                                                );
                                            }}
                                        />
                                    </div>
                                )}
                            </div>

                            {/* Collapsible Legal, SUNAT & Representative Section */}
                            <div className="border-t pt-3 sm:col-span-2 lg:col-span-3">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setShowLegalSection((prev) => !prev)
                                    }
                                    className="flex w-full items-center justify-between rounded-md border bg-muted/30 px-3 py-2 text-left text-xs font-semibold tracking-wide uppercase hover:bg-muted/50"
                                >
                                    <span>
                                        Datos Legales, Fiscales y Representante
                                        Legal (Opcional)
                                    </span>
                                    {showLegalSection ? (
                                        <ChevronUp className="h-4 w-4" />
                                    ) : (
                                        <ChevronDown className="h-4 w-4" />
                                    )}
                                </button>

                                {showLegalSection && (
                                    <div className="mt-3 rounded-lg border p-3">
                                        <CompanyLegalFields
                                            prefix="create"
                                            country={selectedCountry}
                                            catalog={fiscalCatalog}
                                            data={form.data}
                                            errors={mergedLegalErrors}
                                            onChange={(field, value) => {
                                                clearClientError(field);
                                                form.setData((prev) => ({
                                                    ...prev,
                                                    [field]: value,
                                                }));
                                            }}
                                        />
                                    </div>
                                )}
                            </div>

                            <div className="space-y-2 border-t pt-3 sm:col-span-2 lg:col-span-3">
                                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                                    Titular Inicial de la Empresa (Opcional)
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                    Si el usuario no existe, se creará sin
                                    verificación automática y recibirá por
                                    correo enlaces seguros para definir su
                                    contraseña y confirmar su email.
                                </p>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1">
                                        <Label htmlFor="create-owner-email">
                                            Correo del Propietario
                                        </Label>
                                        <Input
                                            id="create-owner-email"
                                            type="email"
                                            aria-invalid={Boolean(
                                                getError('owner_email'),
                                            )}
                                            maxLength={255}
                                            value={form.data.owner_email}
                                            onChange={(e) => {
                                                clearClientError('owner_email');
                                                form.setData(
                                                    'owner_email',
                                                    e.target.value.replace(
                                                        /\s+/g,
                                                        '',
                                                    ),
                                                );
                                            }}
                                            placeholder="gerencia@empresa.pe"
                                        />
                                        <InputError
                                            message={getError('owner_email')}
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="create-owner-name">
                                            Nombre del Propietario
                                        </Label>
                                        <Input
                                            id="create-owner-name"
                                            aria-invalid={Boolean(
                                                getError('owner_name'),
                                            )}
                                            maxLength={255}
                                            value={form.data.owner_name}
                                            onChange={(e) => {
                                                clearClientError('owner_name');
                                                form.setData(
                                                    'owner_name',
                                                    sanitizePersonNameInput(
                                                        e.target.value,
                                                    ),
                                                );
                                            }}
                                            placeholder="Nombre completo"
                                        />
                                        <InputError
                                            message={getError('owner_name')}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <DialogFooter className="flex shrink-0 flex-col-reverse gap-3 border-t bg-background px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                        <p
                            className={`text-xs ${
                                hasValidationErrors
                                    ? 'font-medium text-destructive'
                                    : 'text-muted-foreground'
                            }`}
                        >
                            <span className="text-destructive">*</span> Campos
                            obligatorios
                            {hasValidationErrors
                                ? ' — Complete o corrija los campos resaltados en rojo.'
                                : ''}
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
                                Registrar Empresa
                            </Button>
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
