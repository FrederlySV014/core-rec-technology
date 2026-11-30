import { useForm } from '@inertiajs/react';
import { AlertTriangle, Lock, Mail } from 'lucide-react';
import { type FormEventHandler, useMemo, useState } from 'react';
import InputError from '@/components/input-error';
import {
    CompanyLegalFields,
    type CompanyLegalFormValues,
} from '@/components/platform/company-legal-fields';
import { InternationalPhoneInput } from '@/components/platform/international-phone-input';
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
    sanitizeGeneralTextInput,
    sanitizePersonNameInput,
    sanitizeTaxIdInput,
    validateCompanyFormClient,
} from '@/lib/fiscal-validation';
import { CompanyImageUpload } from './company-image-upload';
import {
    type CompanyItem,
    LEGAL_ADDRESS_FIELDS,
    type PlatformCompaniesPermissions,
    REP_NOTES_FIELDS,
    SELECT_CLASS,
    getCountryConfig,
} from './types';

interface CompanyEditDialogProps {
    company: CompanyItem;
    fiscalCatalog: FiscalCatalog;
    can: PlatformCompaniesPermissions;
    existingCompanyNames?: Array<{
        id: number;
        country_code: string;
        legal_name: string;
    }>;
    onClose: () => void;
    onOpenFiscalCorrection: (company: CompanyItem) => void;
    onResendOwnerSetup: (companyId: number) => void;
}

type EditTab = 'identity' | 'legal_address' | 'rep_notes';

function normalizeNameForComparison(value: string): string {
    return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function CompanyEditDialog({
    company,
    fiscalCatalog,
    can,
    existingCompanyNames = [],
    onClose,
    onOpenFiscalCorrection,
    onResendOwnerSetup,
}: CompanyEditDialogProps) {
    const [editTab, setEditTab] = useState<EditTab>('identity');
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );

    const form = useForm({
        legal_name: company.legal_name,
        trade_name: company.trade_name ?? '',
        country_code: company.country_code,
        tax_id_type: company.tax_id_type,
        tax_id: company.tax_id,
        contact_email: company.contact_email,
        contact_phone: company.contact_phone ?? '',
        owner_email: '',
        owner_name: '',
        legal_entity_type: company.legal_entity_type ?? '',
        tax_regime: company.tax_regime ?? '',
        tax_status: company.tax_status ?? '',
        tax_condition: company.tax_condition ?? '',
        fiscal_address: company.fiscal_address ?? '',
        ubigeo: company.ubigeo ?? '',
        state_region: company.state_region ?? '',
        city_province: company.city_province ?? '',
        district: company.district ?? '',
        postal_code: company.postal_code ?? '',
        legal_rep_doc_type: company.legal_rep_doc_type ?? '',
        legal_rep_doc_number: company.legal_rep_doc_number ?? '',
        legal_rep_name: company.legal_rep_name ?? '',
        legal_rep_position: company.legal_rep_position ?? '',
        economic_activity: company.economic_activity ?? '',
        website_url: company.website_url ?? '',
        notes: company.notes ?? '',
        logo: null as File | null,
        legal_rep_photo: null as File | null,
        remove_logo: false,
        remove_legal_rep_photo: false,
    });

    const selectedCountry = getCountryConfig(
        fiscalCatalog,
        form.data.country_code,
    );
    const taxSpec =
        selectedCountry.tax_id_types.find(
            (t) => t.code === form.data.tax_id_type,
        ) ?? selectedCountry.tax_id_types[0];

    const duplicateLegalNameMatch = useMemo(() => {
        const normalized = normalizeNameForComparison(form.data.legal_name);
        if (normalized.length < 2) {
            return null;
        }

        const match = existingCompanyNames.find(
            (item) =>
                item.id !== company.id &&
                item.country_code === form.data.country_code &&
                normalizeNameForComparison(item.legal_name) === normalized,
        );

        return match?.legal_name ?? null;
    }, [
        existingCompanyNames,
        company.id,
        form.data.country_code,
        form.data.legal_name,
    ]);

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

    const tabErrorFlags = useMemo(() => {
        const allKeys = new Set([
            ...Object.keys(clientErrors),
            ...Object.keys(form.errors),
        ]);
        const legalErr = LEGAL_ADDRESS_FIELDS.some((k) => allKeys.has(k));
        const repErr = REP_NOTES_FIELDS.some((k) => allKeys.has(k));
        const identityErr = [...allKeys].some(
            (k) =>
                !LEGAL_ADDRESS_FIELDS.includes(k) &&
                !REP_NOTES_FIELDS.includes(k),
        );
        return {
            identity: identityErr,
            legal_address: legalErr,
            rep_notes: repErr,
        };
    }, [clientErrors, form.errors]);

    const handleSubmit: FormEventHandler = (e) => {
        e.preventDefault();

        const clientErrs = validateCompanyFormClient(form.data, fiscalCatalog, {
            requireSlug: false,
            validateFiscalIdentity: company.can_edit_fiscal_identity,
        });

        if (Object.keys(clientErrs).length > 0) {
            setClientErrors(clientErrs);
            const errKeys = Object.keys(clientErrs);
            const hasIdentityErr = errKeys.some(
                (k) =>
                    !LEGAL_ADDRESS_FIELDS.includes(k) &&
                    !REP_NOTES_FIELDS.includes(k),
            );
            if (hasIdentityErr) {
                setEditTab('identity');
            } else if (errKeys.some((k) => LEGAL_ADDRESS_FIELDS.includes(k))) {
                setEditTab('legal_address');
            } else {
                setEditTab('rep_notes');
            }
            return;
        }

        setClientErrors({});

        form.transform((data) => {
            const payload: Record<string, unknown> = {
                ...data,
                _method: 'PUT',
                remove_logo: data.remove_logo ? 1 : 0,
                remove_legal_rep_photo: data.remove_legal_rep_photo ? 1 : 0,
            };

            if (!data.logo) {
                delete payload.logo;
            }
            if (!data.legal_rep_photo) {
                delete payload.legal_rep_photo;
            }

            return payload;
        });

        form.post(`/platform/companies/${company.id}`, {
            forceFormData: true,
            preserveScroll: true,
            onError: (serverErrors) => {
                const keys = Object.keys(serverErrors);
                if (keys.some((k) => LEGAL_ADDRESS_FIELDS.includes(k))) {
                    setEditTab('legal_address');
                } else if (keys.some((k) => REP_NOTES_FIELDS.includes(k))) {
                    setEditTab('rep_notes');
                } else {
                    setEditTab('identity');
                }
            },
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex h-[88vh] max-h-[820px] min-h-[560px] w-[95vw] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
                <form
                    noValidate
                    onSubmit={handleSubmit}
                    className="flex min-h-0 flex-1 flex-col"
                >
                    <div className="shrink-0 space-y-3 border-b px-6 pt-5 pb-3">
                        <DialogHeader>
                            <DialogTitle>
                                Editar Empresa: {company.legal_name}
                            </DialogTitle>
                            <DialogDescription>
                                Actualice la ficha contractual, domicilio
                                fiscal, representante legal y titular de cuenta
                                SaaS.
                            </DialogDescription>
                        </DialogHeader>

                        {/* Fixed Tab Bar */}
                        <div className="flex flex-wrap gap-1 rounded-lg border bg-muted/40 p-1">
                            {(
                                [
                                    {
                                        key: 'identity',
                                        label: '1. Identidad y Contacto',
                                    },
                                    {
                                        key: 'legal_address',
                                        label: '2. Datos Legales y Domicilio',
                                    },
                                    {
                                        key: 'rep_notes',
                                        label: '3. Representante y Notas',
                                    },
                                ] as const
                            ).map((tab) => (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setEditTab(tab.key)}
                                    className={`flex min-w-[160px] flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                                        editTab === tab.key
                                            ? 'bg-background text-foreground shadow-xs'
                                            : 'text-muted-foreground hover:text-foreground'
                                    }`}
                                >
                                    <span>{tab.label}</span>
                                    {tabErrorFlags[tab.key] && (
                                        <span
                                            aria-label="Pestaña con errores"
                                            className="h-2 w-2 rounded-full bg-destructive"
                                        />
                                    )}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Scrollable Fixed-Height Body */}
                    <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
                        {editTab === 'identity' && (
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                <div className="space-y-1 sm:col-span-2">
                                    <Label htmlFor="edit-legal-name">
                                        Razón Social{' '}
                                        <span className="text-destructive">
                                            *
                                        </span>
                                    </Label>
                                    <Input
                                        id="edit-legal-name"
                                        aria-invalid={Boolean(
                                            getError('legal_name'),
                                        )}
                                        maxLength={200}
                                        value={form.data.legal_name}
                                        onChange={(e) => {
                                            clearClientError('legal_name');
                                            form.setData(
                                                'legal_name',
                                                sanitizeGeneralTextInput(
                                                    e.target.value,
                                                ),
                                            );
                                        }}
                                    />
                                    <InputError
                                        message={getError('legal_name')}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label htmlFor="edit-trade-name">
                                        Nombre Comercial
                                    </Label>
                                    <Input
                                        id="edit-trade-name"
                                        aria-invalid={Boolean(
                                            getError('trade_name'),
                                        )}
                                        maxLength={200}
                                        value={form.data.trade_name}
                                        onChange={(e) => {
                                            clearClientError('trade_name');
                                            form.setData(
                                                'trade_name',
                                                sanitizeGeneralTextInput(
                                                    e.target.value,
                                                ),
                                            );
                                        }}
                                    />
                                    <InputError
                                        message={getError('trade_name')}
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
                                            Ya existe otra organización llamada{' '}
                                            <strong>
                                                {duplicateLegalNameMatch}
                                            </strong>
                                            . Verifica el RUC / Tax ID para
                                            evitar duplicados (solo se bloquea
                                            si comparte el mismo documento
                                            fiscal).
                                        </AlertDescription>
                                    </Alert>
                                )}

                                <div className="space-y-1">
                                    <Label htmlFor="edit-country">
                                        País Fiscal{' '}
                                        {company.can_edit_fiscal_identity && (
                                            <span className="text-destructive">
                                                *
                                            </span>
                                        )}
                                    </Label>
                                    <select
                                        id="edit-country"
                                        aria-invalid={Boolean(
                                            getError('country_code'),
                                        )}
                                        className={SELECT_CLASS}
                                        disabled={
                                            !company.can_edit_fiscal_identity
                                        }
                                        value={form.data.country_code}
                                        onChange={(e) => {
                                            const nextCountry =
                                                getCountryConfig(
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
                                                    nextCountry.tax_id_types[0]
                                                        ?.code ?? 'TAX_ID',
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
                                    <InputError
                                        message={getError('country_code')}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label htmlFor="edit-tax-type">
                                        Tipo Doc. Fiscal{' '}
                                        {company.can_edit_fiscal_identity && (
                                            <span className="text-destructive">
                                                *
                                            </span>
                                        )}
                                    </Label>
                                    <select
                                        id="edit-tax-type"
                                        aria-invalid={Boolean(
                                            getError('tax_id_type'),
                                        )}
                                        className={SELECT_CLASS}
                                        disabled={
                                            !company.can_edit_fiscal_identity
                                        }
                                        value={form.data.tax_id_type}
                                        onChange={(e) => {
                                            clearClientError('tax_id_type');
                                            clearClientError('tax_id');
                                            form.setData(
                                                'tax_id_type',
                                                e.target.value,
                                            );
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
                                    <InputError
                                        message={getError('tax_id_type')}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label htmlFor="edit-tax-id">
                                        Número Fiscal{' '}
                                        {company.can_edit_fiscal_identity && (
                                            <span className="text-destructive">
                                                *
                                            </span>
                                        )}
                                    </Label>
                                    <Input
                                        id="edit-tax-id"
                                        aria-invalid={Boolean(
                                            getError('tax_id'),
                                        )}
                                        disabled={
                                            !company.can_edit_fiscal_identity
                                        }
                                        maxLength={taxSpec?.max_length ?? 20}
                                        value={form.data.tax_id}
                                        onChange={(e) => {
                                            clearClientError('tax_id');
                                            form.setData(
                                                'tax_id',
                                                sanitizeTaxIdInput(
                                                    e.target.value,
                                                    Boolean(
                                                        taxSpec?.numeric_only,
                                                    ),
                                                ).slice(
                                                    0,
                                                    taxSpec?.max_length ?? 20,
                                                ),
                                            );
                                        }}
                                    />
                                    <InputError message={getError('tax_id')} />
                                </div>

                                {!company.can_edit_fiscal_identity && (
                                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs sm:col-span-2 lg:col-span-3">
                                        <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                                            <Lock className="h-3.5 w-3.5 shrink-0" />
                                            <span>
                                                Identidad fiscal protegida
                                                (empresa activa, aprovisionada o
                                                con facturación B2B).
                                            </span>
                                        </div>
                                        {can.correct_fiscal_identity && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() =>
                                                    onOpenFiscalCorrection(
                                                        company,
                                                    )
                                                }
                                            >
                                                Corrección Extraordinaria
                                            </Button>
                                        )}
                                    </div>
                                )}

                                <div className="space-y-1">
                                    <Label htmlFor="edit-contact-email">
                                        Correo de Contacto{' '}
                                        <span className="text-destructive">
                                            *
                                        </span>
                                    </Label>
                                    <Input
                                        id="edit-contact-email"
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
                                                e.target.value.replace(
                                                    /\s+/g,
                                                    '',
                                                ),
                                            );
                                        }}
                                    />
                                    <InputError
                                        message={getError('contact_email')}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label htmlFor="edit-contact-phone">
                                        Teléfono de Contacto
                                    </Label>
                                    <InternationalPhoneInput
                                        id="edit-contact-phone"
                                        value={form.data.contact_phone}
                                        countries={fiscalCatalog.countries}
                                        defaultCountryCode={
                                            form.data.country_code
                                        }
                                        invalid={Boolean(
                                            getError('contact_phone'),
                                        )}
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

                                <div className="space-y-1">
                                    <Label
                                        htmlFor="edit-slug"
                                        className="flex items-center gap-1"
                                    >
                                        <Lock className="h-3 w-3 text-muted-foreground" />
                                        Ruta Permanente (Inmutable)
                                    </Label>
                                    <Input
                                        id="edit-slug"
                                        value={`/app/${company.slug}`}
                                        readOnly
                                        disabled
                                        className="bg-muted font-mono text-xs"
                                    />
                                </div>

                                {/* Corporate Logo (Optional SaaS visual reference) */}
                                <div className="space-y-2 border-t pt-3 sm:col-span-2 lg:col-span-3">
                                    <CompanyImageUpload
                                        id="edit-company-logo"
                                        label="Logo de la Empresa (Opcional)"
                                        hint="PNG, JPG o WEBP hasta 2 MB. Identifica al cliente en el catálogo y expediente SaaS. Las sedes y portada comercial se autogestionan desde el ERP del cliente."
                                        currentUrl={company.logo_url}
                                        file={form.data.logo}
                                        removed={form.data.remove_logo}
                                        aspect="square"
                                        maxSizeMb={2}
                                        error={getError('logo')}
                                        onFileChange={(file) => {
                                            clearClientError('logo');
                                            form.setData((prev) => ({
                                                ...prev,
                                                logo: file,
                                                remove_logo: false,
                                            }));
                                        }}
                                        onRemove={() => {
                                            clearClientError('logo');
                                            form.setData((prev) => ({
                                                ...prev,
                                                logo: null,
                                                remove_logo: true,
                                            }));
                                        }}
                                    />
                                </div>

                                {company.owner ? (
                                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-xs sm:col-span-2 lg:col-span-3">
                                        <div>
                                            <span className="text-muted-foreground">
                                                Titular Actual:{' '}
                                            </span>
                                            <strong>
                                                {company.owner.name}
                                            </strong>{' '}
                                            ({company.owner.email})
                                        </div>
                                        {!company.owner.email_verified && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                className="gap-1.5"
                                                onClick={() =>
                                                    onResendOwnerSetup(
                                                        company.id,
                                                    )
                                                }
                                            >
                                                <Mail className="h-3.5 w-3.5" />
                                                Reenviar Configuración
                                            </Button>
                                        )}
                                    </div>
                                ) : (
                                    <div className="space-y-2 border-t pt-3 sm:col-span-2 lg:col-span-3">
                                        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                                            Asignar Titular Inicial (Sin
                                            propietario actual)
                                        </p>
                                        <div className="grid gap-3 sm:grid-cols-2">
                                            <div className="space-y-1">
                                                <Label htmlFor="edit-owner-email">
                                                    Correo del Propietario
                                                </Label>
                                                <Input
                                                    id="edit-owner-email"
                                                    type="email"
                                                    aria-invalid={Boolean(
                                                        getError('owner_email'),
                                                    )}
                                                    maxLength={255}
                                                    value={
                                                        form.data.owner_email
                                                    }
                                                    onChange={(e) => {
                                                        clearClientError(
                                                            'owner_email',
                                                        );
                                                        form.setData(
                                                            'owner_email',
                                                            e.target.value.replace(
                                                                /\s+/g,
                                                                '',
                                                            ),
                                                        );
                                                    }}
                                                />
                                                <InputError
                                                    message={getError(
                                                        'owner_email',
                                                    )}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label htmlFor="edit-owner-name">
                                                    Nombre del Propietario
                                                </Label>
                                                <Input
                                                    id="edit-owner-name"
                                                    aria-invalid={Boolean(
                                                        getError('owner_name'),
                                                    )}
                                                    maxLength={255}
                                                    value={form.data.owner_name}
                                                    onChange={(e) => {
                                                        clearClientError(
                                                            'owner_name',
                                                        );
                                                        form.setData(
                                                            'owner_name',
                                                            sanitizePersonNameInput(
                                                                e.target.value,
                                                            ),
                                                        );
                                                    }}
                                                />
                                                <InputError
                                                    message={getError(
                                                        'owner_name',
                                                    )}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {editTab === 'legal_address' && (
                            <CompanyLegalFields
                                prefix="edit"
                                country={selectedCountry}
                                catalog={fiscalCatalog}
                                data={form.data}
                                errors={mergedLegalErrors}
                                section="legal_address"
                                onChange={(field, value) => {
                                    clearClientError(field);
                                    form.setData((prev) => ({
                                        ...prev,
                                        [field]: value,
                                    }));
                                }}
                            />
                        )}

                        {editTab === 'rep_notes' && (
                            <div className="space-y-4">
                                <CompanyImageUpload
                                    id="edit-rep-photo"
                                    label="Fotografía del Representante Legal (Opcional)"
                                    hint="PNG, JPG o WEBP hasta 2 MB. Identificación visual en el Expediente 360°."
                                    currentUrl={company.legal_rep_photo_url}
                                    file={form.data.legal_rep_photo}
                                    removed={form.data.remove_legal_rep_photo}
                                    aspect="avatar"
                                    maxSizeMb={2}
                                    error={getError('legal_rep_photo')}
                                    onFileChange={(file) => {
                                        clearClientError('legal_rep_photo');
                                        form.setData((prev) => ({
                                            ...prev,
                                            legal_rep_photo: file,
                                            remove_legal_rep_photo: false,
                                        }));
                                    }}
                                    onRemove={() => {
                                        clearClientError('legal_rep_photo');
                                        form.setData((prev) => ({
                                            ...prev,
                                            legal_rep_photo: null,
                                            remove_legal_rep_photo: true,
                                        }));
                                    }}
                                />

                                <CompanyLegalFields
                                    prefix="edit"
                                    country={selectedCountry}
                                    catalog={fiscalCatalog}
                                    data={form.data}
                                    errors={mergedLegalErrors}
                                    section="rep_notes"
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
                                Guardar Cambios
                            </Button>
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
