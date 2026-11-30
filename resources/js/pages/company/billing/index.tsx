import { Head, Link, setLayoutProps, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Building2,
    CheckCircle2,
    Clock,
    DollarSign,
    FileCheck2,
    FileText,
    Plus,
    Settings,
    ShoppingCart,
    Sliders,
} from 'lucide-react';
import { type FormEventHandler, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
    CorrectionDialog,
    type CorrectionModalTarget,
} from '@/components/company/billing/correction-dialog';
import { DocumentsTab } from '@/components/company/billing/documents-tab';
import {
    IssueDocumentDialog,
    type IssueSourceTarget,
} from '@/components/company/billing/issue-document-dialog';
import { PendingSalesTab } from '@/components/company/billing/pending-sales-tab';
import { PrintableDocumentDialog } from '@/components/company/billing/printable-document-dialog';
import { BillingSalesNotesTab } from '@/components/company/billing/sales-notes-tab';
import { SeriesTab } from '@/components/company/billing/series-tab';
import { SettingsTab } from '@/components/company/billing/settings-tab';
import {
    DEFAULT_BILLING_CURRENCY,
    formatBillingMoney,
    type BillingCatalogs,
    type BillingCompany,
    type BillingFilters,
    type BillingPermissions,
    type BillingSalesNoteSummary,
    type BillingSeriesItem,
    type BillingSettingsData,
    type BillingStats,
    type ElectronicDocSummary,
    type PendingSalesOrderSummary,
    type PrintableDocumentDetail,
} from '@/components/company/billing/types';
import { VoidDialog } from '@/components/company/billing/void-dialog';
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
import { workspace } from '@/routes/company';
import { index as billingIndexRoute } from '@/routes/company/billing';
import { show as showDocumentRoute } from '@/routes/company/billing/documents';
import { store as storeSeriesRoute } from '@/routes/company/billing/series';
import { index as salesIndexRoute } from '@/routes/company/sales';

interface BillingProps {
    company: BillingCompany;
    settings: BillingSettingsData;
    series: BillingSeriesItem[];
    documents: ElectronicDocSummary[];
    pending_sales_orders?: PendingSalesOrderSummary[];
    sales_notes: BillingSalesNoteSummary[];
    catalogs?: BillingCatalogs;
    stats?: BillingStats;
    filters?: BillingFilters;
    permissions: BillingPermissions;
    is_read_only?: boolean;
}

const DEFAULT_CATALOGS: BillingCatalogs = {
    credit_note_reasons: [
        { code: '01', label: 'Anulación de la operación' },
        { code: '02', label: 'Anulación por error en el RUC' },
        { code: '03', label: 'Corrección por error en la descripción' },
        { code: '04', label: 'Descuento global' },
        { code: '06', label: 'Devolución total' },
        { code: '07', label: 'Devolución por ítem' },
    ],
    debit_note_reasons: [
        { code: '01', label: 'Intereses por mora' },
        { code: '02', label: 'Aumento en el valor' },
        { code: '03', label: 'Penalidades / otros conceptos' },
    ],
};

export default function BillingIndex({
    company,
    settings,
    series,
    documents,
    pending_sales_orders = [],
    sales_notes,
    catalogs = DEFAULT_CATALOGS,
    stats,
    filters = {
        search: '',
        document_type: 'all',
        status: 'all',
        date: '',
    },
    permissions,
    is_read_only = false,
}: BillingProps) {
    const [activeTab, setActiveTab] = useState<
        'documents' | 'pending_orders' | 'notes' | 'series' | 'settings'
    >('documents');

    const [seriesModalOpen, setSeriesModalOpen] = useState(false);
    const [issueTarget, setIssueTarget] = useState<IssueSourceTarget | null>(
        null,
    );
    const [correctionTarget, setCorrectionTarget] =
        useState<CorrectionModalTarget | null>(null);
    const [voidTarget, setVoidTarget] = useState<ElectronicDocSummary | null>(
        null,
    );

    const [printableOpen, setPrintableOpen] = useState(false);
    const [printableLoading, setPrintableLoading] = useState(false);
    const [printableDetail, setPrintableDetail] =
        useState<PrintableDocumentDetail | null>(null);

    const displayName = company.trade_name || company.legal_name;
    const companyCurrency = company.currency ?? DEFAULT_BILLING_CURRENCY;

    useEffect(() => {
        setLayoutProps({
            breadcrumbs: [
                {
                    title: displayName,
                    href: workspace.url(company.slug),
                },
                {
                    title: 'Facturación Electrónica SUNAT',
                    href: billingIndexRoute.url(company.slug),
                },
            ],
        });
    }, [company.slug, displayName]);

    const seriesForm = useForm({
        document_type: '01',
        series: 'F001',
        current_correlative: '0',
        is_default: true,
    });

    const handleSeriesDocTypeChange = (nextType: string) => {
        const defaultSeries =
            nextType === '01'
                ? 'F001'
                : nextType === '03'
                  ? 'B001'
                  : nextType === '07'
                    ? 'FC01'
                    : 'FD01';
        seriesForm.setData({
            ...seriesForm.data,
            document_type: nextType,
            series: defaultSeries,
        });
    };

    const submitSeries: FormEventHandler = (e) => {
        e.preventDefault();
        seriesForm.post(storeSeriesRoute.url(company.slug), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Serie electrónica registrada.');
                setSeriesModalOpen(false);
            },
            onError: (errs) => {
                toast.error(
                    Object.values(errs)[0] ||
                        'No se pudo registrar la serie.',
                );
            },
        });
    };

    const openPrintable = async (docId: number) => {
        setPrintableOpen(true);
        setPrintableLoading(true);
        setPrintableDetail(null);

        try {
            const res = await fetch(
                showDocumentRoute.url([company.slug, docId]),
                { headers: { Accept: 'application/json' } },
            );
            if (!res.ok) {
                throw new Error('No se pudo cargar el comprobante.');
            }
            const json = await res.json();
            if (json.document) {
                setPrintableDetail(json.document);
            }
        } catch {
            toast.error('Error al cargar la representación impresa.');
            setPrintableOpen(false);
        } finally {
            setPrintableLoading(false);
        }
    };

    const effectiveStats: BillingStats = stats ?? {
        accepted_count: documents.filter(
            (d) => d.status === 'accepted' || d.status === 'observed',
        ).length,
        pending_rejected_count: documents.filter(
            (d) =>
                d.status === 'pending' ||
                d.status === 'sent' ||
                d.status === 'rejected',
        ).length,
        voided_count: documents.filter((d) => d.status === 'voided').length,
        month_billed_total: documents.reduce(
            (acc, d) =>
                d.status === 'accepted' || d.status === 'observed'
                    ? acc + d.total_amount
                    : acc,
            0,
        ),
        pending_orders_count: pending_sales_orders.length,
        pending_notes_count: sales_notes.filter((n) => n.status === 'issued')
            .length,
    };

    return (
        <>
            <Head title={`Facturación Electrónica - ${displayName}`} />

            <div className="flex flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <FileCheck2 className="h-5 w-5 text-primary" />
                            <h1 className="text-2xl font-bold tracking-tight">
                                Facturación Electrónica SUNAT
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
                        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                            <Building2 className="h-3.5 w-3.5" />
                            {company.legal_name} • RUC {settings.issuer_ruc}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" asChild>
                            <Link
                                href={workspace.url(company.slug)}
                                className="gap-1.5"
                            >
                                <ArrowLeft className="h-4 w-4" />
                                Espacio Comercial
                            </Link>
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                            <Link
                                href={salesIndexRoute.url(company.slug)}
                                className="gap-1.5"
                            >
                                <ShoppingCart className="h-4 w-4" />
                                Terminal POS
                            </Link>
                        </Button>
                        {permissions.can_issue && !is_read_only && (
                            <Button
                                size="sm"
                                onClick={() => setSeriesModalOpen(true)}
                                className="gap-1.5"
                            >
                                <Plus className="h-4 w-4" />
                                Nueva Serie
                            </Button>
                        )}
                    </div>
                </div>

                {/* Fiscal KPIs */}
                <div className="grid gap-4 md:grid-cols-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                CPE Aceptados
                            </CardTitle>
                            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {effectiveStats.accepted_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {effectiveStats.voided_count} dados de baja
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Pendientes / Rechazados
                            </CardTitle>
                            <AlertTriangle
                                className={`h-4 w-4 ${
                                    effectiveStats.pending_rejected_count > 0
                                        ? 'text-amber-500'
                                        : 'text-muted-foreground'
                                }`}
                            />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {effectiveStats.pending_rejected_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Plazo legal SUNAT: 3d Factura / 7d Boleta
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Facturado del Mes
                            </CardTitle>
                            <DollarSign className="h-4 w-4 text-primary" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {formatBillingMoney(
                                    effectiveStats.month_billed_total,
                                    companyCurrency,
                                )}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Facturas y Boletas aceptadas este mes
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Por Facturar
                            </CardTitle>
                            <Clock className="h-4 w-4 text-sky-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {effectiveStats.pending_orders_count +
                                    effectiveStats.pending_notes_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {effectiveStats.pending_orders_count} ventas POS
                                · {effectiveStats.pending_notes_count} notas
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Tabs */}
                <div className="flex flex-wrap gap-1 border-b">
                    {(
                        [
                            [
                                'documents',
                                `Comprobantes (${documents.length})`,
                                FileCheck2,
                            ],
                            [
                                'pending_orders',
                                `Ventas por Facturar (${pending_sales_orders.length})`,
                                ShoppingCart,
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

                {activeTab === 'documents' && (
                    <DocumentsTab
                        companySlug={company.slug}
                        companyCurrency={companyCurrency}
                        documents={documents}
                        filters={filters}
                        permissions={permissions}
                        isReadOnly={is_read_only}
                        onOpenPrintable={openPrintable}
                        onOpenCorrection={setCorrectionTarget}
                        onOpenVoid={setVoidTarget}
                    />
                )}

                {activeTab === 'pending_orders' && (
                    <PendingSalesTab
                        companyCurrency={companyCurrency}
                        orders={pending_sales_orders}
                        permissions={permissions}
                        isReadOnly={is_read_only}
                        onIssueOrder={(order) =>
                            setIssueTarget({ kind: 'order', record: order })
                        }
                    />
                )}

                {activeTab === 'notes' && (
                    <BillingSalesNotesTab
                        companyCurrency={companyCurrency}
                        salesNotes={sales_notes}
                        permissions={permissions}
                        isReadOnly={is_read_only}
                        onFormalizeNote={(note) =>
                            setIssueTarget({ kind: 'note', record: note })
                        }
                    />
                )}

                {activeTab === 'series' && (
                    <SeriesTab
                        companySlug={company.slug}
                        series={series}
                        permissions={permissions}
                        isReadOnly={is_read_only}
                    />
                )}

                {activeTab === 'settings' && (
                    <SettingsTab
                        companySlug={company.slug}
                        settings={settings}
                        permissions={permissions}
                        isReadOnly={is_read_only}
                    />
                )}
            </div>

            {/* Modal: Add Series */}
            <Dialog open={seriesModalOpen} onOpenChange={setSeriesModalOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Registrar Serie Electrónica</DialogTitle>
                        <DialogDescription>
                            Defina series SUNAT de 4 caracteres alfanuméricos
                            (ej. F001, B001, FC01, FD01).
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitSeries} className="space-y-3">
                        <div className="space-y-1">
                            <Label className="text-xs font-semibold">
                                Tipo de Comprobante
                            </Label>
                            <select
                                value={seriesForm.data.document_type}
                                onChange={(e) =>
                                    handleSeriesDocTypeChange(e.target.value)
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                            >
                                <option value="01">01 — Factura (F...)</option>
                                <option value="03">03 — Boleta (B...)</option>
                                <option value="07">
                                    07 — Nota de Crédito (F/B...)
                                </option>
                                <option value="08">
                                    08 — Nota de Débito (F/B...)
                                </option>
                            </select>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <Label className="text-xs font-semibold">
                                    Serie *
                                </Label>
                                <Input
                                    maxLength={4}
                                    value={seriesForm.data.series}
                                    onChange={(e) =>
                                        seriesForm.setData(
                                            'series',
                                            e.target.value.toUpperCase(),
                                        )
                                    }
                                    className="font-mono"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs font-semibold">
                                    Correlativo Inicial
                                </Label>
                                <Input
                                    type="number"
                                    min="0"
                                    value={seriesForm.data.current_correlative}
                                    onChange={(e) =>
                                        seriesForm.setData(
                                            'current_correlative',
                                            e.target.value,
                                        )
                                    }
                                    className="font-mono"
                                />
                            </div>
                        </div>
                        <InputError message={seriesForm.errors.series} />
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

            <IssueDocumentDialog
                companySlug={company.slug}
                companyCurrency={companyCurrency}
                target={issueTarget}
                series={series}
                onClose={() => setIssueTarget(null)}
            />

            <CorrectionDialog
                companySlug={company.slug}
                companyCurrency={companyCurrency}
                target={correctionTarget}
                catalogs={catalogs}
                onClose={() => setCorrectionTarget(null)}
            />

            <VoidDialog
                companySlug={company.slug}
                doc={voidTarget}
                onClose={() => setVoidTarget(null)}
            />

            <PrintableDocumentDialog
                open={printableOpen}
                onOpenChange={setPrintableOpen}
                loading={printableLoading}
                detail={printableDetail}
                companyCurrency={companyCurrency}
            />
        </>
    );
}
