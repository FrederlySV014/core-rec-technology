import { Head, router, useForm } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    CheckCircle2,
    Globe,
    KeyRound,
    Plus,
    Trash2,
    XCircle,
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

interface ApiKeyItem {
    id: number;
    name: string;
    key_prefix: string;
    default_warehouse_id: number | null;
    default_price_list_id: number | null;
    is_active: boolean;
    last_used_at: string | null;
    expires_at: string | null;
    created_at: string;
}

interface StorefrontProps {
    company: {
        legal_name: string;
        trade_name: string | null;
        slug: string;
    };
    api_keys: ApiKeyItem[];
    warehouses: Array<{ id: number; name: string; code: string }>;
    price_lists: Array<{ id: number; name: string; currency_code: string }>;
    api_base_url: string;
    plain_token?: string | null;
    is_read_only?: boolean;
}

export default function StorefrontIntegration({
    company,
    api_keys,
    warehouses,
    price_lists,
    api_base_url,
    plain_token = null,
    is_read_only = false,
}: StorefrontProps) {
    const [createModalOpen, setCreateModalOpen] = useState(false);

    const keyForm = useForm({
        name: '',
        default_warehouse_id: warehouses[0] ? String(warehouses[0].id) : '',
        default_price_list_id: price_lists[0] ? String(price_lists[0].id) : '',
    });

    const submitKey: FormEventHandler = (e) => {
        e.preventDefault();
        keyForm.post(`/app/${company.slug}/integrations/storefront/keys`, {
            preserveScroll: true,
            onSuccess: () => {
                setCreateModalOpen(false);
                keyForm.reset('name');
            },
        });
    };

    return (
        <>
            <Head title={`API Tienda Virtual - ${company.legal_name}`} />

            <div className="flex flex-col gap-6 p-6">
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
                                    API de Integración — Tienda Virtual
                                </h1>
                                <Badge
                                    variant="outline"
                                    className="font-mono text-xs"
                                >
                                    REST v1
                                </Badge>
                            </div>
                            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                                <Building2 className="h-3.5 w-3.5" />
                                {company.legal_name} • {company.slug}
                            </p>
                        </div>
                    </div>

                    {!is_read_only && (
                        <Button
                            onClick={() => setCreateModalOpen(true)}
                            className="gap-1.5"
                        >
                            <Plus className="h-4 w-4" />
                            Generar Credencial API
                        </Button>
                    )}
                </div>

                {plain_token && (
                    <Card className="border-emerald-400 bg-emerald-500/10">
                        <CardHeader className="pb-2">
                            <CardTitle className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
                                <KeyRound className="h-4 w-4" />
                                Nuevo Token API Generado (copie ahora, no se
                                volverá a mostrar)
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <code className="block rounded border bg-background p-2.5 font-mono text-xs break-all">
                                {plain_token}
                            </code>
                        </CardContent>
                    </Card>
                )}

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="flex items-center gap-2 text-sm">
                            <Globe className="h-4 w-4 text-primary" />
                            Endpoints REST Disponibles para tu Tienda Virtual
                            Externa
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-1.5 font-mono text-xs text-muted-foreground">
                        <div>
                            <Badge variant="outline" className="mr-2">
                                GET
                            </Badge>
                            {api_base_url}/products
                        </div>
                        <div>
                            <Badge variant="outline" className="mr-2">
                                GET
                            </Badge>
                            {api_base_url}/products/{'{sku}'}
                        </div>
                        <div>
                            <Badge variant="outline" className="mr-2">
                                GET
                            </Badge>
                            {api_base_url}/stock?skus=SKU1,SKU2
                        </div>
                        <div>
                            <Badge variant="outline" className="mr-2">
                                POST
                            </Badge>
                            {api_base_url}/orders
                        </div>
                        <div>
                            <Badge variant="outline" className="mr-2">
                                GET
                            </Badge>
                            {api_base_url}/orders/{'{external_reference}'}
                        </div>
                    </CardContent>
                </Card>

                <div className="rounded-md border bg-card">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                                <tr>
                                    <th className="px-4 py-3">Nombre</th>
                                    <th className="px-4 py-3">Prefijo Token</th>
                                    <th className="px-4 py-3">Último Uso</th>
                                    <th className="px-4 py-3 text-center">
                                        Estado
                                    </th>
                                    <th className="px-4 py-3 text-center">
                                        Acciones
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {api_keys.length > 0 ? (
                                    api_keys.map((k) => (
                                        <tr
                                            key={k.id}
                                            className="hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3 font-semibold">
                                                {k.name}
                                            </td>
                                            <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                                {k.key_prefix}••••••••
                                            </td>
                                            <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                                {k.last_used_at
                                                    ? new Date(
                                                          k.last_used_at,
                                                      ).toLocaleString('es-PE')
                                                    : 'Nunca'}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <Badge
                                                    variant={
                                                        k.is_active
                                                            ? 'outline'
                                                            : 'secondary'
                                                    }
                                                >
                                                    {k.is_active
                                                        ? 'Activa'
                                                        : 'Suspendida'}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                {!is_read_only && (
                                                    <div className="flex justify-center gap-1">
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8"
                                                            onClick={() =>
                                                                router.patch(
                                                                    `/app/${company.slug}/integrations/storefront/keys/${k.id}/toggle`,
                                                                    {},
                                                                    {
                                                                        preserveScroll: true,
                                                                    },
                                                                )
                                                            }
                                                        >
                                                            {k.is_active ? (
                                                                <XCircle className="h-4 w-4 text-amber-600" />
                                                            ) : (
                                                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                                            )}
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-destructive"
                                                            onClick={() => {
                                                                if (
                                                                    confirm(
                                                                        `¿Revocar y eliminar la llave "${k.name}"?`,
                                                                    )
                                                                ) {
                                                                    router.delete(
                                                                        `/app/${company.slug}/integrations/storefront/keys/${k.id}`,
                                                                        {
                                                                            preserveScroll: true,
                                                                        },
                                                                    );
                                                                }
                                                            }}
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td
                                            colSpan={5}
                                            className="py-8 text-center text-muted-foreground"
                                        >
                                            No hay credenciales API generadas
                                            aún.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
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
                            <Label>Nombre de la Integración *</Label>
                            <Input
                                value={keyForm.data.name}
                                onChange={(e) =>
                                    keyForm.setData('name', e.target.value)
                                }
                                placeholder="Ej. Tienda Web WooCommerce"
                            />
                            <InputError message={keyForm.errors.name} />
                        </div>
                        <div className="space-y-1">
                            <Label>Almacén por Defecto</Label>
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
                        </div>
                        <div className="space-y-1">
                            <Label>Lista de Precios por Defecto</Label>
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
