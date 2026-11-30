import { Head, Link, setLayoutProps, useForm } from '@inertiajs/react';
import {
    Activity,
    ArrowLeft,
    Copy,
    DollarSign,
    Globe,
    KeyRound,
    Plus,
    ShoppingBag,
    ShoppingCart,
} from 'lucide-react';
import { type FormEventHandler, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ApiDocsTab } from '@/components/company/integrations/api-docs-tab';
import { ApiKeysTab } from '@/components/company/integrations/api-keys-tab';
import { OnlineOrdersTab } from '@/components/company/integrations/online-orders-tab';
import {
    DEFAULT_STOREFRONT_CURRENCY,
    formatIntegrationMoney,
    type ApiKeyItem,
    type OnlineOrderSummary,
    type StorefrontCompany,
    type StorefrontPriceListOption,
    type StorefrontStats,
    type StorefrontWarehouseOption,
} from '@/components/company/integrations/types';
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
import { index as storefrontIndexRoute } from '@/routes/company/integrations/storefront';
import { store as storeKeyRoute } from '@/routes/company/integrations/storefront/keys';
import { index as salesIndexRoute } from '@/routes/company/sales';

interface StorefrontProps {
    company: StorefrontCompany;
    api_keys: ApiKeyItem[];
    online_orders?: OnlineOrderSummary[];
    warehouses: StorefrontWarehouseOption[];
    price_lists: StorefrontPriceListOption[];
    stats?: StorefrontStats;
    api_base_url: string;
    plain_token?: string | null;
    is_read_only?: boolean;
}

export default function StorefrontIntegration({
    company,
    api_keys,
    online_orders = [],
    warehouses,
    price_lists,
    stats,
    api_base_url,
    plain_token = null,
    is_read_only = false,
}: StorefrontProps) {
    const [activeTab, setActiveTab] = useState<'keys' | 'orders' | 'docs'>(
        'keys',
    );
    const [createModalOpen, setCreateModalOpen] = useState(false);

    const displayName = company.trade_name || company.legal_name;
    const companyCurrency = company.currency ?? DEFAULT_STOREFRONT_CURRENCY;

    useEffect(() => {
        setLayoutProps({
            breadcrumbs: [
                {
                    title: displayName,
                    href: workspace.url(company.slug),
                },
                {
                    title: 'API Tienda Virtual',
                    href: storefrontIndexRoute.url(company.slug),
                },
            ],
        });
    }, [company.slug, displayName]);

    const keyForm = useForm({
        name: '',
        default_warehouse_id: warehouses[0] ? String(warehouses[0].id) : '',
        default_price_list_id: price_lists[0] ? String(price_lists[0].id) : '',
        expires_at: '',
    });

    const submitKey: FormEventHandler = (e) => {
        e.preventDefault();
        keyForm.post(storeKeyRoute.url(company.slug), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Credencial API generada exitosamente.');
                setCreateModalOpen(false);
                keyForm.reset('name', 'expires_at');
            },
            onError: (errs) => {
                toast.error(
                    Object.values(errs)[0] ||
                        'No se pudo generar la credencial API.',
                );
            },
        });
    };

    const copyToken = () => {
        if (!plain_token) {
            return;
        }
        navigator.clipboard
            ?.writeText(plain_token)
            .then(() => toast.success('Token API copiado al portapapeles.'))
            .catch(() => toast.error('No se pudo copiar el token.'));
    };

    const effectiveStats: StorefrontStats = stats ?? {
        active_keys_count: api_keys.filter((k) => k.is_active && !k.is_expired)
            .length,
        total_keys_count: api_keys.length,
        online_orders_count: online_orders.length,
        online_orders_month_total: online_orders.reduce(
            (acc, o) => (o.status !== 'cancelled' ? acc + o.total_amount : acc),
            0,
        ),
    };

    return (
        <>
            <Head title={`API Tienda Virtual - ${displayName}`} />

            <div className="flex flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Globe className="h-5 w-5 text-primary" />
                            <h1 className="text-2xl font-bold tracking-tight">
                                Integración API — Tienda Virtual
                            </h1>
                            <Badge
                                variant="outline"
                                className="font-mono text-xs"
                            >
                                REST v1
                            </Badge>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                            {company.legal_name} • Sincronización omnicanal de
                            catálogo, imágenes, stock y pedidos ecommerce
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
                                Ventas / POS
                            </Link>
                        </Button>
                        {!is_read_only && (
                            <Button
                                size="sm"
                                onClick={() => setCreateModalOpen(true)}
                                className="gap-1.5"
                            >
                                <Plus className="h-4 w-4" />
                                Generar Credencial API
                            </Button>
                        )}
                    </div>
                </div>

                {/* New Token Alert */}
                {plain_token && (
                    <Card className="border-emerald-400 bg-emerald-500/10">
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
                                <KeyRound className="h-4 w-4" />
                                Nuevo Token API Generado (copie ahora, no se
                                volverá a mostrar)
                            </CardTitle>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 gap-1 text-xs"
                                onClick={copyToken}
                            >
                                <Copy className="h-3 w-3" />
                                Copiar Token
                            </Button>
                        </CardHeader>
                        <CardContent>
                            <code className="block rounded border bg-background p-2.5 font-mono text-xs break-all">
                                {plain_token}
                            </code>
                        </CardContent>
                    </Card>
                )}

                {/* KPIs */}
                <div className="grid gap-4 md:grid-cols-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Credenciales Activas
                            </CardTitle>
                            <KeyRound className="h-4 w-4 text-emerald-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {effectiveStats.active_keys_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                de {effectiveStats.total_keys_count} llaves
                                creadas
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Pedidos Online
                            </CardTitle>
                            <ShoppingBag className="h-4 w-4 text-primary" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {effectiveStats.online_orders_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Órdenes ingresadas por canal storefront_api
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Ventas Online del Mes
                            </CardTitle>
                            <DollarSign className="h-4 w-4 text-amber-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {formatIntegrationMoney(
                                    effectiveStats.online_orders_month_total,
                                    companyCurrency,
                                )}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Pedidos confirmados / completados del mes
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-muted-foreground">
                                Estado API
                            </CardTitle>
                            <Activity className="h-4 w-4 text-sky-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                {is_read_only ? 'Solo Lectura' : 'Operativa'}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Límite: 120 req/min · Idempotente
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Tabs */}
                <div className="flex flex-wrap gap-1 border-b">
                    {(
                        [
                            [
                                'keys',
                                `Credenciales API (${api_keys.length})`,
                                KeyRound,
                            ],
                            [
                                'orders',
                                `Pedidos Online (${online_orders.length})`,
                                ShoppingBag,
                            ],
                            ['docs', 'Documentación REST v1', Globe],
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

                {activeTab === 'keys' && (
                    <ApiKeysTab
                        companySlug={company.slug}
                        apiKeys={api_keys}
                        isReadOnly={is_read_only}
                    />
                )}

                {activeTab === 'orders' && (
                    <OnlineOrdersTab
                        companySlug={company.slug}
                        companyCurrency={companyCurrency}
                        onlineOrders={online_orders}
                    />
                )}

                {activeTab === 'docs' && (
                    <ApiDocsTab apiBaseUrl={api_base_url} />
                )}
            </div>

            <Dialog open={createModalOpen} onOpenChange={setCreateModalOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Generar Credencial API</DialogTitle>
                        <DialogDescription>
                            Vincule su tienda virtual externa seleccionando el
                            almacén y lista de precios por defecto.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitKey} className="space-y-3">
                        <div className="space-y-1">
                            <Label className="text-xs font-semibold">
                                Nombre de la Integración *
                            </Label>
                            <Input
                                value={keyForm.data.name}
                                onChange={(e) =>
                                    keyForm.setData('name', e.target.value)
                                }
                                placeholder="Ej. Tienda Web WooCommerce / Next.js"
                                required
                            />
                            <InputError message={keyForm.errors.name} />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs font-semibold">
                                Almacén por Defecto
                            </Label>
                            <select
                                value={keyForm.data.default_warehouse_id}
                                onChange={(e) =>
                                    keyForm.setData(
                                        'default_warehouse_id',
                                        e.target.value,
                                    )
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                            >
                                <option value="">
                                    Almacén principal de la empresa
                                </option>
                                {warehouses.map((w) => (
                                    <option key={w.id} value={w.id}>
                                        {w.name} ({w.code})
                                    </option>
                                ))}
                            </select>
                            <InputError
                                message={keyForm.errors.default_warehouse_id}
                            />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs font-semibold">
                                Lista de Precios por Defecto
                            </Label>
                            <select
                                value={keyForm.data.default_price_list_id}
                                onChange={(e) =>
                                    keyForm.setData(
                                        'default_price_list_id',
                                        e.target.value,
                                    )
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                            >
                                <option value="">Lista predeterminada</option>
                                {price_lists.map((pl) => (
                                    <option key={pl.id} value={pl.id}>
                                        {pl.name} ({pl.currency_code})
                                    </option>
                                ))}
                            </select>
                            <InputError
                                message={keyForm.errors.default_price_list_id}
                            />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs font-semibold">
                                Expiración (Opcional)
                            </Label>
                            <Input
                                type="date"
                                value={keyForm.data.expires_at}
                                onChange={(e) =>
                                    keyForm.setData(
                                        'expires_at',
                                        e.target.value,
                                    )
                                }
                            />
                            <InputError message={keyForm.errors.expires_at} />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setCreateModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button type="submit" disabled={keyForm.processing}>
                                Generar Token
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
