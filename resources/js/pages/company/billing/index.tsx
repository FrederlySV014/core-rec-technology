import { Head, router, useForm } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    Download,
    FileCheck2,
    FileText,
    Plus,
    Settings,
    Sliders,
} from 'lucide-react';
import { type FormEventHandler, useState } from 'react';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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

interface BillingSettingsData {
    provider: 'sunat_direct' | 'pse_ose_rest';
    environment: 'beta' | 'production';
    issuer_ruc: string;
    issuer_legal_name: string;
    issuer_trade_name: string | null;
    issuer_address: string | null;
    ubigeo: string | null;
    sol_user: string | null;
    has_sol_password: boolean;
    has_certificate: boolean;
    pse_endpoint_url: string | null;
    has_pse_token: boolean;
    is_active: boolean;
}

interface BillingSeriesItem {
    id: number;
    document_type: string;
    document_type_label: string;
    series: string;
    current_correlative: number;
    is_default: boolean;
    is_active: boolean;
}

interface ElectronicDocSummary {
    id: number;
    document_type: string;
    document_type_label: string;
    full_number: string;
    customer_name: string;
    customer_document_number: string | null;
    currency_code: string;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    provider: string;
    environment: string;
    status: string;
    status_label: string;
    sunat_response_code: string | null;
    sunat_response_description: string | null;
    has_xml: boolean;
    has_cdr: boolean;
    source_label: string;
    issued_at: string | null;
}

interface SalesNoteSummary {
    id: number;
    note_number: string;
    customer_name: string;
    customer_doc_type: string | null;
    customer_doc_number: string | null;
    warehouse_name: string;
    currency_code: string;
    total_amount: number;
    status: string;
    status_label: string;
    created_at: string;
}

interface BillingProps {
    company: {
        legal_name: string;
        trade_name: string | null;
        slug: string;
        tax_id: string;
    };
    settings: BillingSettingsData;
    series: BillingSeriesItem[];
    documents: ElectronicDocSummary[];
    sales_notes: SalesNoteSummary[];
    permissions: {
        can_issue: boolean;
        can_cancel: boolean;
    };
    is_read_only?: boolean;
}

export default function BillingIndex({
    company,
    settings,
    series,
    documents,
    sales_notes,
    permissions,
    is_read_only = false,
}: BillingProps) {
    const [activeTab, setActiveTab] = useState<
        'documents' | 'notes' | 'series' | 'settings'
    >('documents');
    const [seriesModalOpen, setSeriesModalOpen] = useState(false);
    const [correctionModal, setCorrectionModal] = useState<{
        type: 'credit_note' | 'debit_note';
        doc: ElectronicDocSummary;
    } | null>(null);
    const [corrReasonCode, setCorrReasonCode] = useState('01');
    const [corrReasonDesc, setCorrReasonDesc] = useState(
        'Anulación de la operación',
    );
    const [corrAmount, setCorrAmount] = useState('');
    const [corrRestock, setCorrRestock] = useState(true);
    const [corrSubmitting, setCorrSubmitting] = useState(false);

    const openCorrectionModal = (
        type: 'credit_note' | 'debit_note',
        doc: ElectronicDocSummary,
    ) => {
        setCorrectionModal({ type, doc });
        setCorrReasonCode(type === 'credit_note' ? '01' : '02');
        setCorrReasonDesc(
            type === 'credit_note'
                ? 'Anulación de la operación'
                : 'Aumento en el valor',
        );
        setCorrAmount(
            type === 'credit_note' ? String(doc.total_amount) : '10.00',
        );
        setCorrRestock(type === 'credit_note');
    };

    const submitCorrection: FormEventHandler = (e) => {
        e.preventDefault();
        if (!correctionModal) return;
        setCorrSubmitting(true);

        const endpoint =
            correctionModal.type === 'credit_note'
                ? `/app/${company.slug}/billing/documents/${correctionModal.doc.id}/credit-note`
                : `/app/${company.slug}/billing/documents/${correctionModal.doc.id}/debit-note`;

        router.post(
            endpoint,
            {
                reason_code: corrReasonCode,
                reason_description: corrReasonDesc,
                amount: Number(corrAmount),
                ...(correctionModal.type === 'credit_note'
                    ? { restock: corrRestock }
                    : {}),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setCorrectionModal(null);
                    setCorrSubmitting(false);
                },
                onError: () => setCorrSubmitting(false),
            },
        );
    };

    const settingsForm = useForm({
        provider: settings.provider,
        environment: settings.environment,
        issuer_ruc: settings.issuer_ruc,
        issuer_legal_name: settings.issuer_legal_name,
        issuer_trade_name: settings.issuer_trade_name || '',
        issuer_address: settings.issuer_address || '',
        ubigeo: settings.ubigeo || '',
        sol_user: settings.sol_user || '',
        sol_password: '',
        pse_endpoint_url: settings.pse_endpoint_url || '',
        pse_api_token: '',
    });

    const seriesForm = useForm({
        document_type: '01',
        series: 'F001',
        current_correlative: '0',
        is_default: true,
    });

    const submitSettings: FormEventHandler = (e) => {
        e.preventDefault();
        settingsForm.put(`/app/${company.slug}/billing/settings`, {
            preserveScroll: true,
        });
    };

    const submitSeries: FormEventHandler = (e) => {
        e.preventDefault();
        seriesForm.post(`/app/${company.slug}/billing/series`, {
            preserveScroll: true,
            onSuccess: () => setSeriesModalOpen(false),
        });
    };

    const statusBadge = (status: string, label: string) => {
        if (status === 'accepted') {
            return (
                <Badge className="border-emerald-200 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
                    {label}
                </Badge>
            );
        }
        if (status === 'observed') {
            return (
                <Badge className="border-amber-200 bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    {label}
                </Badge>
            );
        }
        if (status === 'rejected' || status === 'voided') {
            return <Badge variant="destructive">{label}</Badge>;
        }
        return <Badge variant="secondary">{label}</Badge>;
    };

    return (
        <>
            <Head title={`Facturación Electrónica - ${company.legal_name}`} />

            <div className="flex flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => router.visit(`/app/${company.slug}`)}
                        >
                            <ArrowLeft className="h-5 w-5" />
                        </Button>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-2xl font-bold tracking-tight">
                                    Facturación Electrónica & Notas de Venta
                                </h1>
                                <Badge
                                    variant="outline"
                                    className="font-mono text-xs"
                                >
                                    {settings.provider === 'sunat_direct'
                                        ? 'SUNAT Directo UBL 2.1'
                                        : 'PSE / OSE REST'}
                                </Badge>
                                <Badge variant="secondary" className="text-xs">
                                    {settings.environment === 'production'
                                        ? 'Producción'
                                        : 'Beta'}
                                </Badge>
                            </div>
                            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                                <Building2 className="h-3.5 w-3.5" />
                                {company.legal_name} • RUC {settings.issuer_ruc}
                            </p>
                        </div>
                    </div>

                    {permissions.can_issue && !is_read_only && (
                        <Button
                            variant="outline"
                            onClick={() => setSeriesModalOpen(true)}
                            className="gap-1.5"
                        >
                            <Plus className="h-4 w-4" />
                            Nueva Serie
                        </Button>
                    )}
                </div>

                {/* Tabs */}
                <div className="flex flex-wrap border-b">
                    {(
                        [
                            [
                                'documents',
                                `Comprobantes Electrónicos (${documents.length})`,
                                FileCheck2,
                            ],
                            [
                                'notes',
                                `Notas de Venta (${sales_notes.length})`,
                                FileText,
                            ],
                            [
                                'series',
                                `Series y Correlativos (${series.length})`,
                                Sliders,
                            ],
                            ['settings', 'Configuración Emisor', Settings],
                        ] as const
                    ).map(([key, label, Icon]) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setActiveTab(key)}
                            className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                                activeTab === key
                                    ? 'border-primary text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <Icon className="h-4 w-4" />
                            {label}
                        </button>
                    ))}
                </div>

                {/* Tab: Electronic Documents */}
                {activeTab === 'documents' && (
                    <div className="rounded-md border bg-card">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-4 py-3">
                                            Comprobante
                                        </th>
                                        <th className="px-4 py-3">Cliente</th>
                                        <th className="px-4 py-3">Origen</th>
                                        <th className="px-4 py-3 text-right">
                                            Total
                                        </th>
                                        <th className="px-4 py-3 text-center">
                                            Estado SUNAT
                                        </th>
                                        <th className="px-4 py-3 text-center">
                                            Archivos
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {documents.length > 0 ? (
                                        documents.map((doc) => (
                                            <tr
                                                key={doc.id}
                                                className="hover:bg-muted/30"
                                            >
                                                <td className="px-4 py-3">
                                                    <div className="font-mono font-bold">
                                                        {doc.full_number}
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {
                                                            doc.document_type_label
                                                        }
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-xs">
                                                    <div className="font-semibold">
                                                        {doc.customer_name}
                                                    </div>
                                                    <div className="font-mono text-muted-foreground">
                                                        {
                                                            doc.customer_document_number
                                                        }
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                                    {doc.source_label}
                                                </td>
                                                <td className="px-4 py-3 text-right font-mono font-semibold">
                                                    {doc.currency_code}{' '}
                                                    {doc.total_amount.toFixed(
                                                        2,
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    {statusBadge(
                                                        doc.status,
                                                        doc.status_label,
                                                    )}
                                                    {doc.sunat_response_description && (
                                                        <div className="mt-0.5 max-w-xs truncate text-[10px] text-muted-foreground">
                                                            {
                                                                doc.sunat_response_description
                                                            }
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    <div className="flex flex-wrap items-center justify-center gap-1">
                                                        {doc.has_xml && (
                                                            <a
                                                                href={`/app/${company.slug}/billing/documents/${doc.id}/xml`}
                                                                className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-muted"
                                                            >
                                                                <Download className="h-3 w-3" />
                                                                XML
                                                            </a>
                                                        )}
                                                        {doc.has_cdr && (
                                                            <a
                                                                href={`/app/${company.slug}/billing/documents/${doc.id}/cdr`}
                                                                className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-muted"
                                                            >
                                                                <Download className="h-3 w-3" />
                                                                CDR
                                                            </a>
                                                        )}
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            className="h-7 text-xs"
                                                            onClick={() =>
                                                                router.post(
                                                                    `/app/${company.slug}/billing/documents/${doc.id}/query-status`,
                                                                    {},
                                                                    {
                                                                        preserveScroll: true,
                                                                    },
                                                                )
                                                            }
                                                        >
                                                            Estado
                                                        </Button>
                                                        {(doc.status ===
                                                            'pending' ||
                                                            doc.status ===
                                                                'rejected') &&
                                                            permissions.can_issue &&
                                                            !is_read_only && (
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    className="h-7 text-xs"
                                                                    onClick={() =>
                                                                        router.post(
                                                                            `/app/${company.slug}/billing/documents/${doc.id}/retry`,
                                                                            {},
                                                                            {
                                                                                preserveScroll: true,
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    Reintentar
                                                                </Button>
                                                            )}
                                                        {(doc.document_type ===
                                                            '01' ||
                                                            doc.document_type ===
                                                                '03') &&
                                                            (doc.status ===
                                                                'accepted' ||
                                                                doc.status ===
                                                                    'observed') &&
                                                            !is_read_only && (
                                                                <>
                                                                    {permissions.can_cancel && (
                                                                        <Button
                                                                            variant="outline"
                                                                            size="sm"
                                                                            className="h-7 text-xs"
                                                                            onClick={() =>
                                                                                openCorrectionModal(
                                                                                    'credit_note',
                                                                                    doc,
                                                                                )
                                                                            }
                                                                        >
                                                                            NC
                                                                        </Button>
                                                                    )}
                                                                    {permissions.can_issue && (
                                                                        <Button
                                                                            variant="outline"
                                                                            size="sm"
                                                                            className="h-7 text-xs"
                                                                            onClick={() =>
                                                                                openCorrectionModal(
                                                                                    'debit_note',
                                                                                    doc,
                                                                                )
                                                                            }
                                                                        >
                                                                            ND
                                                                        </Button>
                                                                    )}
                                                                    {permissions.can_cancel && (
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            className="h-7 text-xs text-destructive"
                                                                            onClick={() => {
                                                                                const reason =
                                                                                    prompt(
                                                                                        `Motivo de baja para ${doc.full_number}:`,
                                                                                        'Error de emisión',
                                                                                    );
                                                                                if (
                                                                                    reason
                                                                                ) {
                                                                                    router.post(
                                                                                        `/app/${company.slug}/billing/documents/${doc.id}/void`,
                                                                                        {
                                                                                            reason,
                                                                                        },
                                                                                        {
                                                                                            preserveScroll: true,
                                                                                        },
                                                                                    );
                                                                                }
                                                                            }}
                                                                        >
                                                                            Baja
                                                                        </Button>
                                                                    )}
                                                                </>
                                                            )}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td
                                                colSpan={6}
                                                className="py-8 text-center text-muted-foreground"
                                            >
                                                No se han emitido comprobantes
                                                electrónicos aún.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Tab: Sales Notes & Formalization */}
                {activeTab === 'notes' && (
                    <div className="rounded-md border bg-card">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                                    <tr>
                                        <th className="px-4 py-3">N° Nota</th>
                                        <th className="px-4 py-3">Cliente</th>
                                        <th className="px-4 py-3">Sede</th>
                                        <th className="px-4 py-3 text-right">
                                            Total
                                        </th>
                                        <th className="px-4 py-3 text-center">
                                            Estado
                                        </th>
                                        <th className="px-4 py-3 text-center">
                                            Formalización
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {sales_notes.length > 0 ? (
                                        sales_notes.map((n) => (
                                            <tr
                                                key={n.id}
                                                className="hover:bg-muted/30"
                                            >
                                                <td className="px-4 py-3 font-mono font-bold">
                                                    {n.note_number}
                                                </td>
                                                <td className="px-4 py-3 text-xs">
                                                    <div className="font-semibold">
                                                        {n.customer_name}
                                                    </div>
                                                    {n.customer_doc_number && (
                                                        <div className="font-mono text-muted-foreground">
                                                            {n.customer_doc_type?.toUpperCase()}
                                                            :{' '}
                                                            {
                                                                n.customer_doc_number
                                                            }
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-xs text-muted-foreground">
                                                    {n.warehouse_name}
                                                </td>
                                                <td className="px-4 py-3 text-right font-mono font-semibold">
                                                    {n.currency_code}{' '}
                                                    {n.total_amount.toFixed(2)}
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    <Badge variant="outline">
                                                        {n.status_label}
                                                    </Badge>
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    {n.status === 'issued' &&
                                                        permissions.can_issue &&
                                                        !is_read_only && (
                                                            <div className="flex justify-center gap-1.5">
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    className="h-8 text-xs"
                                                                    onClick={() =>
                                                                        router.post(
                                                                            `/app/${company.slug}/billing/notes/${n.id}/formalize`,
                                                                            {
                                                                                document_type:
                                                                                    '03',
                                                                            },
                                                                            {
                                                                                preserveScroll: true,
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    Formalizar
                                                                    Boleta
                                                                </Button>
                                                                <Button
                                                                    size="sm"
                                                                    className="h-8 text-xs"
                                                                    onClick={() =>
                                                                        router.post(
                                                                            `/app/${company.slug}/billing/notes/${n.id}/formalize`,
                                                                            {
                                                                                document_type:
                                                                                    '01',
                                                                            },
                                                                            {
                                                                                preserveScroll: true,
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    Formalizar
                                                                    Factura
                                                                </Button>
                                                            </div>
                                                        )}
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td
                                                colSpan={6}
                                                className="py-8 text-center text-muted-foreground"
                                            >
                                                No hay notas de venta
                                                registradas.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Tab: Series */}
                {activeTab === 'series' && (
                    <div className="rounded-md border bg-card">
                        <table className="w-full text-left text-sm">
                            <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                                <tr>
                                    <th className="px-4 py-3">Tipo</th>
                                    <th className="px-4 py-3">Serie</th>
                                    <th className="px-4 py-3 text-right">
                                        Último Correlativo
                                    </th>
                                    <th className="px-4 py-3 text-center">
                                        Predeterminada
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {series.map((s) => (
                                    <tr key={s.id}>
                                        <td className="px-4 py-3">
                                            {s.document_type_label}
                                        </td>
                                        <td className="px-4 py-3 font-mono font-bold">
                                            {s.series}
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono">
                                            {String(
                                                s.current_correlative,
                                            ).padStart(8, '0')}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {s.is_default ? (
                                                <Badge>Principal</Badge>
                                            ) : (
                                                '—'
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* Tab: Settings */}
                {activeTab === 'settings' && (
                    <Card className="max-w-2xl">
                        <CardHeader>
                            <CardTitle className="text-base">
                                Proveedor de Emisión Electrónica y Datos
                                Fiscales
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <form
                                onSubmit={submitSettings}
                                className="space-y-4"
                            >
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <Label>Modalidad / Proveedor *</Label>
                                        <select
                                            value={settingsForm.data.provider}
                                            onChange={(e) =>
                                                settingsForm.setData(
                                                    'provider',
                                                    e.target.value as
                                                        | 'sunat_direct'
                                                        | 'pse_ose_rest',
                                                )
                                            }
                                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                                        >
                                            <option value="sunat_direct">
                                                SUNAT Directo (UBL 2.1)
                                            </option>
                                            <option value="pse_ose_rest">
                                                PSE / OSE Externo (API REST)
                                            </option>
                                        </select>
                                    </div>
                                    <div className="space-y-1">
                                        <Label>Entorno *</Label>
                                        <select
                                            value={
                                                settingsForm.data.environment
                                            }
                                            onChange={(e) =>
                                                settingsForm.setData(
                                                    'environment',
                                                    e.target.value as
                                                        | 'beta'
                                                        | 'production',
                                                )
                                            }
                                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                                        >
                                            <option value="beta">
                                                Beta / Homologación
                                            </option>
                                            <option value="production">
                                                Producción
                                            </option>
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <Label>RUC Emisor *</Label>
                                        <Input
                                            value={settingsForm.data.issuer_ruc}
                                            onChange={(e) =>
                                                settingsForm.setData(
                                                    'issuer_ruc',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                        <InputError
                                            message={
                                                settingsForm.errors.issuer_ruc
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label>Razón Social *</Label>
                                        <Input
                                            value={
                                                settingsForm.data
                                                    .issuer_legal_name
                                            }
                                            onChange={(e) =>
                                                settingsForm.setData(
                                                    'issuer_legal_name',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </div>
                                </div>

                                {settingsForm.data.provider ===
                                'sunat_direct' ? (
                                    <div className="grid grid-cols-2 gap-3 rounded-md border p-3">
                                        <div className="space-y-1">
                                            <Label>Usuario SOL</Label>
                                            <Input
                                                value={
                                                    settingsForm.data.sol_user
                                                }
                                                onChange={(e) =>
                                                    settingsForm.setData(
                                                        'sol_user',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="MODDATOS"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label>Clave SOL</Label>
                                            <Input
                                                type="password"
                                                value={
                                                    settingsForm.data
                                                        .sol_password
                                                }
                                                onChange={(e) =>
                                                    settingsForm.setData(
                                                        'sol_password',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder={
                                                    settings.has_sol_password
                                                        ? '•••••••• (configurada)'
                                                        : 'Ingresar clave SOL'
                                                }
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-2 gap-3 rounded-md border p-3">
                                        <div className="space-y-1">
                                            <Label>Endpoint API PSE/OSE</Label>
                                            <Input
                                                value={
                                                    settingsForm.data
                                                        .pse_endpoint_url
                                                }
                                                onChange={(e) =>
                                                    settingsForm.setData(
                                                        'pse_endpoint_url',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="https://api.pse.example/emit"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label>Token API PSE/OSE</Label>
                                            <Input
                                                type="password"
                                                value={
                                                    settingsForm.data
                                                        .pse_api_token
                                                }
                                                onChange={(e) =>
                                                    settingsForm.setData(
                                                        'pse_api_token',
                                                        e.target.value,
                                                    )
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

                                {permissions.can_issue && !is_read_only && (
                                    <Button
                                        type="submit"
                                        disabled={settingsForm.processing}
                                    >
                                        Guardar Configuración
                                    </Button>
                                )}
                            </form>
                        </CardContent>
                    </Card>
                )}
            </div>

            {/* Modal: Add Series */}
            <Dialog open={seriesModalOpen} onOpenChange={setSeriesModalOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Registrar Serie Electrónica</DialogTitle>
                        <DialogDescription>
                            Defina series de 4 caracteres alfanuméricos (ej.
                            F001, B001, FC01).
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitSeries} className="space-y-3">
                        <div className="space-y-1">
                            <Label>Tipo de Comprobante</Label>
                            <select
                                value={seriesForm.data.document_type}
                                onChange={(e) =>
                                    seriesForm.setData(
                                        'document_type',
                                        e.target.value,
                                    )
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                            >
                                <option value="01">01 — Factura</option>
                                <option value="03">03 — Boleta</option>
                                <option value="07">07 — Nota de Crédito</option>
                                <option value="08">08 — Nota de Débito</option>
                            </select>
                        </div>
                        <div className="space-y-1">
                            <Label>Serie *</Label>
                            <Input
                                maxLength={4}
                                value={seriesForm.data.series}
                                onChange={(e) =>
                                    seriesForm.setData(
                                        'series',
                                        e.target.value.toUpperCase(),
                                    )
                                }
                            />
                            <InputError message={seriesForm.errors.series} />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setSeriesModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={seriesForm.processing}
                            >
                                Guardar Serie
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
            {/* Modal: Credit / Debit Note */}
            <Dialog
                open={correctionModal !== null}
                onOpenChange={(open) => !open && setCorrectionModal(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {correctionModal?.type === 'credit_note'
                                ? 'Emitir Nota de Crédito Electrónica (07)'
                                : 'Emitir Nota de Débito Electrónica (08)'}
                        </DialogTitle>
                        <DialogDescription>
                            Documento de referencia:{' '}
                            <strong>{correctionModal?.doc.full_number}</strong>
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitCorrection} className="space-y-3">
                        <div className="space-y-1">
                            <Label>Código Motivo SUNAT</Label>
                            <select
                                value={corrReasonCode}
                                onChange={(e) =>
                                    setCorrReasonCode(e.target.value)
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                            >
                                {correctionModal?.type === 'credit_note' ? (
                                    <>
                                        <option value="01">
                                            01 — Anulación de la operación
                                        </option>
                                        <option value="04">
                                            04 — Descuento global
                                        </option>
                                        <option value="06">
                                            06 — Devolución total
                                        </option>
                                        <option value="07">
                                            07 — Devolución por ítem
                                        </option>
                                    </>
                                ) : (
                                    <>
                                        <option value="01">
                                            01 — Intereses por mora
                                        </option>
                                        <option value="02">
                                            02 — Aumento en el valor
                                        </option>
                                        <option value="03">
                                            03 — Penalidades / otros conceptos
                                        </option>
                                    </>
                                )}
                            </select>
                        </div>
                        <div className="space-y-1">
                            <Label>Sustento / Descripción *</Label>
                            <Input
                                value={corrReasonDesc}
                                onChange={(e) =>
                                    setCorrReasonDesc(e.target.value)
                                }
                                required
                            />
                        </div>
                        <div className="space-y-1">
                            <Label>Importe Total *</Label>
                            <Input
                                type="number"
                                step="0.01"
                                min="0.01"
                                value={corrAmount}
                                onChange={(e) => setCorrAmount(e.target.value)}
                                required
                            />
                        </div>
                        {correctionModal?.type === 'credit_note' && (
                            <label className="flex items-center gap-2 text-xs">
                                <input
                                    type="checkbox"
                                    checked={corrRestock}
                                    onChange={(e) =>
                                        setCorrRestock(e.target.checked)
                                    }
                                />
                                Reingresar existencias al almacén (Kardex)
                            </label>
                        )}
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setCorrectionModal(null)}
                            >
                                Cancelar
                            </Button>
                            <Button type="submit" disabled={corrSubmitting}>
                                {corrSubmitting
                                    ? 'Emitiendo...'
                                    : 'Emitir Documento'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
