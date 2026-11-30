import { useForm } from '@inertiajs/react';
import { Building2, Loader2, Lock, Save } from 'lucide-react';
import type { FormEvent } from 'react';
import { toast } from 'sonner';
import InputError from '@/components/input-error';
import { CompanyImageUpload } from '@/components/platform/companies/company-image-upload';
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
import { Label } from '@/components/ui/label';
import {
    sanitizeDigitsInput,
    sanitizeGeneralTextInput,
    sanitizePhoneInput,
    sanitizePostalCodeInput,
    sanitizeTerritorialInput,
} from '@/lib/fiscal-validation';
import { update as updateProfileRoute } from '@/routes/company/settings/profile';
import type { CompanyProfileData, CountryMeta } from './types';

interface ProfileTabProps {
    company: CompanyProfileData;
    countryMeta: CountryMeta;
    canUpdate: boolean;
}

interface ProfileFormState {
    trade_name: string;
    contact_email: string;
    contact_phone: string;
    website_url: string;
    economic_activity: string;
    fiscal_address: string;
    ubigeo: string;
    state_region: string;
    city_province: string;
    district: string;
    postal_code: string;
    logo: File | null;
    cover_image: File | null;
    remove_logo: boolean;
    remove_cover_image: boolean;
}

export function ProfileTab({
    company,
    countryMeta,
    canUpdate,
}: ProfileTabProps) {
    const form = useForm<ProfileFormState>({
        trade_name: company.trade_name ?? '',
        contact_email: company.contact_email ?? '',
        contact_phone: company.contact_phone ?? '',
        website_url: company.website_url ?? '',
        economic_activity: company.economic_activity ?? '',
        fiscal_address: company.fiscal_address ?? '',
        ubigeo: company.ubigeo ?? '',
        state_region: company.state_region ?? '',
        city_province: company.city_province ?? '',
        district: company.district ?? '',
        postal_code: company.postal_code ?? '',
        logo: null,
        cover_image: null,
        remove_logo: false,
        remove_cover_image: false,
    });

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();

        form.post(updateProfileRoute.url(company.slug), {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                form.setData((prev) => ({
                    ...prev,
                    logo: null,
                    cover_image: null,
                    remove_logo: false,
                    remove_cover_image: false,
                }));
                toast.success('Perfil comercial actualizado correctamente.');
            },
            onError: () => {
                toast.error('Revisa los errores del perfil comercial.');
            },
        });
    };

    const territorial = countryMeta.territorial_labels;

    return (
        <div className="space-y-6">
            {/* Protected Fiscal Identity Read-Only Card */}
            <Card>
                <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Lock className="h-4 w-4 text-muted-foreground" />
                            Identidad Fiscal y Registral (Protegida)
                        </CardTitle>
                        <Badge variant="outline" className="text-xs">
                            Solo lectura desde el ERP
                        </Badge>
                    </div>
                    <CardDescription className="text-xs">
                        La razón social, identificador tributario y slug de
                        acceso están protegidos por integridad de plataforma.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-lg border bg-muted/20 p-3">
                            <span className="block text-[11px] text-muted-foreground">
                                Razón Social
                            </span>
                            <span className="font-semibold text-foreground">
                                {company.legal_name}
                            </span>
                        </div>
                        <div className="rounded-lg border bg-muted/20 p-3">
                            <span className="block text-[11px] text-muted-foreground">
                                Documento Tributario ({countryMeta.name})
                            </span>
                            <span className="font-mono font-semibold text-foreground">
                                {company.tax_id_type}: {company.tax_id}
                            </span>
                        </div>
                        <div className="rounded-lg border bg-muted/20 p-3">
                            <span className="block text-[11px] text-muted-foreground">
                                Identificador URL (Slug)
                            </span>
                            <span className="font-mono font-semibold text-foreground">
                                {company.slug}
                            </span>
                        </div>
                        <div className="rounded-lg border bg-muted/20 p-3">
                            <span className="block text-[11px] text-muted-foreground">
                                Régimen / Forma Societaria
                            </span>
                            <span className="font-semibold text-foreground">
                                {company.tax_regime || 'No especificado'}
                                {company.legal_entity_type
                                    ? ` • ${company.legal_entity_type}`
                                    : ''}
                            </span>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Editable Commercial Profile Form */}
            <form onSubmit={handleSubmit} className="space-y-6">
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Building2 className="h-4 w-4 text-primary" />
                            Marca, Contacto y Domicilio Comercial
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Personaliza el logotipo corporativo, imagen de
                            portada, canales de contacto y dirección fiscal
                            operativa de tu empresa.
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="space-y-5">
                        <div className="grid gap-4 md:grid-cols-2">
                            <CompanyImageUpload
                                id="company-profile-logo"
                                label="Logo Corporativo"
                                hint="PNG, JPG o WEBP. Máximo 2 MB."
                                currentUrl={company.logo_url}
                                file={form.data.logo}
                                removed={form.data.remove_logo}
                                aspect="square"
                                maxSizeMb={2}
                                error={form.errors.logo}
                                onFileChange={(file) =>
                                    form.setData((prev) => ({
                                        ...prev,
                                        logo: file,
                                        remove_logo: false,
                                    }))
                                }
                                onRemove={() =>
                                    form.setData((prev) => ({
                                        ...prev,
                                        logo: null,
                                        remove_logo: true,
                                    }))
                                }
                            />

                            <CompanyImageUpload
                                id="company-profile-cover"
                                label="Imagen de Portada / Fachada"
                                hint="PNG, JPG o WEBP. Máximo 4 MB."
                                currentUrl={company.cover_image_url}
                                file={form.data.cover_image}
                                removed={form.data.remove_cover_image}
                                aspect="wide"
                                maxSizeMb={4}
                                error={form.errors.cover_image}
                                onFileChange={(file) =>
                                    form.setData((prev) => ({
                                        ...prev,
                                        cover_image: file,
                                        remove_cover_image: false,
                                    }))
                                }
                                onRemove={() =>
                                    form.setData((prev) => ({
                                        ...prev,
                                        cover_image: null,
                                        remove_cover_image: true,
                                    }))
                                }
                            />
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="prof-trade-name">
                                    Nombre Comercial
                                </Label>
                                <Input
                                    id="prof-trade-name"
                                    disabled={!canUpdate}
                                    value={form.data.trade_name}
                                    onChange={(e) =>
                                        form.setData(
                                            'trade_name',
                                            sanitizeGeneralTextInput(
                                                e.target.value,
                                            ),
                                        )
                                    }
                                    placeholder="Nombre visible en sistema y comprobantes"
                                    maxLength={180}
                                />
                                <InputError message={form.errors.trade_name} />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="prof-economic-activity">
                                    Giro / Actividad Económica
                                </Label>
                                <Input
                                    id="prof-economic-activity"
                                    disabled={!canUpdate}
                                    value={form.data.economic_activity}
                                    onChange={(e) =>
                                        form.setData(
                                            'economic_activity',
                                            sanitizeGeneralTextInput(
                                                e.target.value,
                                            ),
                                        )
                                    }
                                    placeholder="Ej. Venta al por menor de artículos electrónicos"
                                    maxLength={255}
                                />
                                <InputError
                                    message={form.errors.economic_activity}
                                />
                            </div>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="prof-contact-email">
                                    Correo de Contacto{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="prof-contact-email"
                                    type="email"
                                    disabled={!canUpdate}
                                    value={form.data.contact_email}
                                    onChange={(e) =>
                                        form.setData(
                                            'contact_email',
                                            e.target.value,
                                        )
                                    }
                                    maxLength={180}
                                />
                                <InputError
                                    message={form.errors.contact_email}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="prof-contact-phone">
                                    Teléfono de Contacto
                                </Label>
                                <Input
                                    id="prof-contact-phone"
                                    disabled={!canUpdate}
                                    value={form.data.contact_phone}
                                    onChange={(e) =>
                                        form.setData(
                                            'contact_phone',
                                            sanitizePhoneInput(e.target.value),
                                        )
                                    }
                                    placeholder={`${countryMeta.phone_code} ${countryMeta.phone_placeholder}`}
                                    maxLength={50}
                                />
                                <InputError
                                    message={form.errors.contact_phone}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="prof-website">Sitio Web</Label>
                                <Input
                                    id="prof-website"
                                    type="url"
                                    disabled={!canUpdate}
                                    value={form.data.website_url}
                                    onChange={(e) =>
                                        form.setData(
                                            'website_url',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="https://miempresa.com"
                                    maxLength={255}
                                />
                                <InputError message={form.errors.website_url} />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="prof-fiscal-address">
                                Dirección Comercial / Domicilio
                            </Label>
                            <Input
                                id="prof-fiscal-address"
                                disabled={!canUpdate}
                                value={form.data.fiscal_address}
                                onChange={(e) =>
                                    form.setData(
                                        'fiscal_address',
                                        sanitizeGeneralTextInput(
                                            e.target.value,
                                        ),
                                    )
                                }
                                maxLength={300}
                            />
                            <InputError message={form.errors.fiscal_address} />
                        </div>

                        <div className="grid gap-3 sm:grid-cols-5">
                            <div className="space-y-1.5">
                                <Label htmlFor="prof-state">
                                    {territorial.state_region}
                                </Label>
                                <Input
                                    id="prof-state"
                                    disabled={!canUpdate}
                                    value={form.data.state_region}
                                    onChange={(e) =>
                                        form.setData(
                                            'state_region',
                                            sanitizeTerritorialInput(
                                                e.target.value,
                                            ),
                                        )
                                    }
                                    maxLength={100}
                                />
                                <InputError
                                    message={form.errors.state_region}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="prof-city">
                                    {territorial.city_province}
                                </Label>
                                <Input
                                    id="prof-city"
                                    disabled={!canUpdate}
                                    value={form.data.city_province}
                                    onChange={(e) =>
                                        form.setData(
                                            'city_province',
                                            sanitizeTerritorialInput(
                                                e.target.value,
                                            ),
                                        )
                                    }
                                    maxLength={100}
                                />
                                <InputError
                                    message={form.errors.city_province}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="prof-district">
                                    {territorial.district}
                                </Label>
                                <Input
                                    id="prof-district"
                                    disabled={!canUpdate}
                                    value={form.data.district}
                                    onChange={(e) =>
                                        form.setData(
                                            'district',
                                            sanitizeTerritorialInput(
                                                e.target.value,
                                            ),
                                        )
                                    }
                                    maxLength={100}
                                />
                                <InputError message={form.errors.district} />
                            </div>

                            {territorial.ubigeo && (
                                <div className="space-y-1.5">
                                    <Label htmlFor="prof-ubigeo">
                                        {territorial.ubigeo}
                                    </Label>
                                    <Input
                                        id="prof-ubigeo"
                                        disabled={!canUpdate}
                                        value={form.data.ubigeo}
                                        onChange={(e) =>
                                            form.setData(
                                                'ubigeo',
                                                sanitizeDigitsInput(
                                                    e.target.value,
                                                    12,
                                                ),
                                            )
                                        }
                                        maxLength={12}
                                    />
                                    <InputError message={form.errors.ubigeo} />
                                </div>
                            )}

                            <div className="space-y-1.5">
                                <Label htmlFor="prof-postal">
                                    {territorial.postal_code}
                                </Label>
                                <Input
                                    id="prof-postal"
                                    disabled={!canUpdate}
                                    value={form.data.postal_code}
                                    onChange={(e) =>
                                        form.setData(
                                            'postal_code',
                                            sanitizePostalCodeInput(
                                                e.target.value,
                                                countryMeta.code,
                                            ),
                                        )
                                    }
                                    maxLength={20}
                                />
                                <InputError message={form.errors.postal_code} />
                            </div>
                        </div>

                        {canUpdate && (
                            <div className="flex justify-end border-t pt-4">
                                <Button
                                    type="submit"
                                    disabled={form.processing}
                                    className="gap-1.5"
                                >
                                    {form.processing ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Save className="h-4 w-4" />
                                    )}
                                    Guardar Perfil Comercial
                                </Button>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </form>
        </div>
    );
}
