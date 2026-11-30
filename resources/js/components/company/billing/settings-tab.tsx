import { router } from '@inertiajs/react';
import { CheckCircle2, ShieldCheck, Upload } from 'lucide-react';
import { type FormEventHandler, useState } from 'react';
import { toast } from 'sonner';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { update as updateSettingsRoute } from '@/routes/company/billing/settings';
import type { BillingPermissions, BillingSettingsData } from './types';

interface SettingsTabProps {
    companySlug: string;
    settings: BillingSettingsData;
    permissions: BillingPermissions;
    isReadOnly: boolean;
}

export function SettingsTab({
    companySlug,
    settings,
    permissions,
    isReadOnly,
}: SettingsTabProps) {
    const [provider, setProvider] = useState<'sunat_direct' | 'pse_ose_rest'>(
        settings.provider,
    );
    const [environment, setEnvironment] = useState<'beta' | 'production'>(
        settings.environment,
    );
    const [issuerRuc, setIssuerRuc] = useState(settings.issuer_ruc);
    const [issuerLegalName, setIssuerLegalName] = useState(
        settings.issuer_legal_name,
    );
    const [issuerTradeName, setIssuerTradeName] = useState(
        settings.issuer_trade_name || '',
    );
    const [issuerAddress, setIssuerAddress] = useState(
        settings.issuer_address || '',
    );
    const [ubigeo, setUbigeo] = useState(settings.ubigeo || '');

    const [solUser, setSolUser] = useState(settings.sol_user || '');
    const [solPassword, setSolPassword] = useState('');
    const [certificateFile, setCertificateFile] = useState<File | null>(null);
    const [certificatePassword, setCertificatePassword] = useState('');

    const [pseEndpointUrl, setPseEndpointUrl] = useState(
        settings.pse_endpoint_url || '',
    );
    const [pseApiToken, setPseApiToken] = useState('');

    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const submitSettings: FormEventHandler = (e) => {
        e.preventDefault();
        setProcessing(true);
        setErrors({});

        router.post(
            updateSettingsRoute.url(companySlug),
            {
                _method: 'put',
                provider,
                environment,
                issuer_ruc: issuerRuc,
                issuer_legal_name: issuerLegalName,
                issuer_trade_name: issuerTradeName || null,
                issuer_address: issuerAddress || null,
                ubigeo: ubigeo || null,
                sol_user: solUser || null,
                sol_password: solPassword || null,
                certificate_file: certificateFile,
                certificate_password: certificatePassword || null,
                pse_endpoint_url: pseEndpointUrl || null,
                pse_api_token: pseApiToken || null,
            },
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        'Configuración tributaria y credenciales actualizadas.',
                    );
                    setSolPassword('');
                    setCertificatePassword('');
                    setCertificateFile(null);
                    setPseApiToken('');
                },
                onError: (errs) => {
                    setErrors(errs as Record<string, string>);
                    toast.error(
                        Object.values(errs)[0] ||
                            'No se pudo guardar la configuración.',
                    );
                },
                onFinish: () => setProcessing(false),
            },
        );
    };

    return (
        <Card className="max-w-3xl">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                    <ShieldCheck className="h-5 w-5 text-primary" />
                    Proveedor de Emisión Electrónica, Firma Digital y Datos
                    Fiscales
                </CardTitle>
            </CardHeader>
            <CardContent>
                <form onSubmit={submitSettings} className="space-y-5">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                            <Label className="text-xs font-semibold">
                                Modalidad / Proveedor *
                            </Label>
                            <select
                                value={provider}
                                onChange={(e) =>
                                    setProvider(
                                        e.target.value as
                                            | 'sunat_direct'
                                            | 'pse_ose_rest',
                                    )
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                            >
                                <option value="sunat_direct">
                                    SUNAT Directo (SEE Contribuyente UBL 2.1)
                                </option>
                                <option value="pse_ose_rest">
                                    PSE / OSE Externo (API REST)
                                </option>
                            </select>
                        </div>

                        <div className="space-y-1">
                            <Label className="text-xs font-semibold">
                                Entorno *
                            </Label>
                            <select
                                value={environment}
                                onChange={(e) =>
                                    setEnvironment(
                                        e.target.value as 'beta' | 'production',
                                    )
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                            >
                                <option value="beta">
                                    Beta / Homologación
                                </option>
                                <option value="production">Producción</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                            <Label className="text-xs font-semibold">
                                RUC Emisor *
                            </Label>
                            <Input
                                value={issuerRuc}
                                onChange={(e) => setIssuerRuc(e.target.value)}
                                maxLength={11}
                                className="font-mono"
                            />
                            <InputError message={errors.issuer_ruc} />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs font-semibold">
                                Razón Social *
                            </Label>
                            <Input
                                value={issuerLegalName}
                                onChange={(e) =>
                                    setIssuerLegalName(e.target.value)
                                }
                            />
                            <InputError message={errors.issuer_legal_name} />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                        <div className="space-y-1 sm:col-span-4">
                            <Label className="text-xs font-semibold">
                                Nombre Comercial
                            </Label>
                            <Input
                                value={issuerTradeName}
                                onChange={(e) =>
                                    setIssuerTradeName(e.target.value)
                                }
                                placeholder="Opcional"
                            />
                        </div>
                        <div className="space-y-1 sm:col-span-5">
                            <Label className="text-xs font-semibold">
                                Domicilio Fiscal (XML)
                            </Label>
                            <Input
                                value={issuerAddress}
                                onChange={(e) =>
                                    setIssuerAddress(e.target.value)
                                }
                                placeholder="Av. Principal 123, Lima"
                            />
                        </div>
                        <div className="space-y-1 sm:col-span-3">
                            <Label className="text-xs font-semibold">
                                Ubigeo INEI (6 díg.)
                            </Label>
                            <Input
                                value={ubigeo}
                                onChange={(e) => setUbigeo(e.target.value)}
                                placeholder="150101"
                                maxLength={6}
                                className="font-mono"
                            />
                            <InputError message={errors.ubigeo} />
                        </div>
                    </div>

                    {provider === 'sunat_direct' ? (
                        <div className="space-y-4 rounded-md border bg-muted/20 p-4">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div className="space-y-1">
                                    <Label className="text-xs font-semibold">
                                        Usuario SOL (Secundario)
                                    </Label>
                                    <Input
                                        value={solUser}
                                        onChange={(e) =>
                                            setSolUser(e.target.value)
                                        }
                                        placeholder="MODDATOS"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-semibold">
                                        Clave SOL
                                    </Label>
                                    <Input
                                        type="password"
                                        value={solPassword}
                                        onChange={(e) =>
                                            setSolPassword(e.target.value)
                                        }
                                        placeholder={
                                            settings.has_sol_password
                                                ? '•••••••• (configurada)'
                                                : 'Ingresar clave SOL'
                                        }
                                    />
                                </div>
                            </div>

                            {/* Digital Certificate Upload */}
                            <div className="space-y-2 border-t pt-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <Label className="text-xs font-semibold">
                                        Certificado Digital Tributario
                                        (.pfx / .p12 / .pem)
                                    </Label>
                                    {settings.has_certificate && (
                                        <Badge
                                            variant="outline"
                                            className={`gap-1 text-[10px] ${
                                                settings.certificate_info
                                                    ?.is_expired
                                                    ? 'border-rose-300 bg-rose-500/10 text-rose-700'
                                                    : 'border-emerald-300 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                            }`}
                                        >
                                            <CheckCircle2 className="h-3 w-3" />
                                            {settings.certificate_info
                                                ?.subject_cn ||
                                                'Certificado cargado'}
                                            {settings.certificate_info?.valid_to
                                                ? ` (Vence ${settings.certificate_info.valid_to})`
                                                : ''}
                                        </Badge>
                                    )}
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <div className="space-y-1">
                                        <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-dashed border-input bg-background px-3 text-xs text-muted-foreground hover:bg-muted/40">
                                            <Upload className="h-3.5 w-3.5 shrink-0" />
                                            <span className="truncate">
                                                {certificateFile
                                                    ? certificateFile.name
                                                    : 'Seleccionar .pfx, .p12 o .pem'}
                                            </span>
                                            <input
                                                type="file"
                                                accept=".pfx,.p12,.pem,.crt"
                                                className="hidden"
                                                onChange={(e) =>
                                                    setCertificateFile(
                                                        e.target.files?.[0] ??
                                                            null,
                                                    )
                                                }
                                            />
                                        </label>
                                        <InputError
                                            message={errors.certificate_file}
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <Input
                                            type="password"
                                            value={certificatePassword}
                                            onChange={(e) =>
                                                setCertificatePassword(
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="Contraseña del certificado .pfx/.p12"
                                        />
                                        <InputError
                                            message={
                                                errors.certificate_password
                                            }
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-3 rounded-md border bg-muted/20 p-4 sm:grid-cols-2">
                            <div className="space-y-1">
                                <Label className="text-xs font-semibold">
                                    Endpoint API PSE/OSE
                                </Label>
                                <Input
                                    value={pseEndpointUrl}
                                    onChange={(e) =>
                                        setPseEndpointUrl(e.target.value)
                                    }
                                    placeholder="https://api.pse.example/emit"
                                />
                                <InputError message={errors.pse_endpoint_url} />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs font-semibold">
                                    Token API PSE/OSE
                                </Label>
                                <Input
                                    type="password"
                                    value={pseApiToken}
                                    onChange={(e) =>
                                        setPseApiToken(e.target.value)
                                    }
                                    placeholder={
                                        settings.has_pse_token
                                            ? '•••••••• (configurado)'
                                            : 'Bearer token'
                                    }
                                />
                            </div>
                        </div>
                    )}

                    {permissions.can_issue && !isReadOnly && (
                        <Button type="submit" disabled={processing}>
                            {processing
                                ? 'Guardando...'
                                : 'Guardar Configuración'}
                        </Button>
                    )}
                </form>
            </CardContent>
        </Card>
    );
}
