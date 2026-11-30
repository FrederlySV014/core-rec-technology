import { router, useForm } from '@inertiajs/react';
import {
    Coins,
    Edit2,
    Loader2,
    Plus,
    Power,
    Save,
    Star,
    Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    defaultMethod as setDefaultPriceListRoute,
    destroy as destroyPriceListRoute,
    status as setPriceListStatusRoute,
    store as storePriceListRoute,
    update as updatePriceListRoute,
} from '@/routes/company/catalog/price-lists';
import type { PriceListItem } from './types';

interface PriceListsTabProps {
    companySlug: string;
    defaultCurrencyCode: string;
    priceLists: PriceListItem[];
    canManage: boolean;
    isReadOnly: boolean;
}

export function PriceListsTab({
    companySlug,
    defaultCurrencyCode,
    priceLists,
    canManage,
    isReadOnly,
}: PriceListsTabProps) {
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingList, setEditingList] = useState<PriceListItem | null>(
        null,
    );
    const [deletingList, setDeletingList] = useState<PriceListItem | null>(
        null,
    );
    const [busyId, setBusyId] = useState<number | null>(null);

    const form = useForm({
        name: '',
        code: '',
        currency_code: defaultCurrencyCode || 'PEN',
        description: '',
        is_default: false,
    });

    const canEdit = canManage && !isReadOnly;

    const openCreate = () => {
        setEditingList(null);
        form.clearErrors();
        form.setData({
            name: '',
            code: '',
            currency_code: defaultCurrencyCode || 'PEN',
            description: '',
            is_default: priceLists.length === 0,
        });
        setDialogOpen(true);
    };

    const openEdit = (pl: PriceListItem) => {
        setEditingList(pl);
        form.clearErrors();
        form.setData({
            name: pl.name,
            code: pl.code,
            currency_code: pl.currency_code,
            description: pl.description ?? '',
            is_default: pl.is_default,
        });
        setDialogOpen(true);
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        form.transform((data) => ({
            name: data.name.trim(),
            code: data.code.trim().toUpperCase(),
            currency_code: data.currency_code,
            description: data.description.trim() || null,
            is_default: data.is_default,
        }));

        const callbacks = {
            preserveScroll: true,
            onSuccess: () => {
                toast.success(
                    editingList
                        ? 'Lista de precios actualizada.'
                        : 'Lista de precios creada.',
                );
                setDialogOpen(false);
            },
            onError: (errors: Record<string, string>) =>
                toast.error(
                    Object.values(errors)[0] ??
                        'Revisa los errores de la lista de precios.',
                ),
        };

        if (editingList) {
            form.put(
                updatePriceListRoute.url({
                    company: companySlug,
                    price_list: editingList.id,
                }),
                callbacks,
            );
            return;
        }

        form.post(storePriceListRoute.url(companySlug), callbacks);
    };

    const handleSetDefault = (pl: PriceListItem) => {
        setBusyId(pl.id);
        router.post(
            setDefaultPriceListRoute.url({
                company: companySlug,
                price_list: pl.id,
            }),
            {},
            {
                preserveScroll: true,
                onSuccess: () =>
                    toast.success(
                        `"${pl.name}" marcada como lista predeterminada.`,
                    ),
                onFinish: () => setBusyId(null),
            },
        );
    };

    const handleToggleStatus = (pl: PriceListItem) => {
        setBusyId(pl.id);
        router.patch(
            setPriceListStatusRoute.url({
                company: companySlug,
                price_list: pl.id,
            }),
            { is_active: !pl.is_active },
            {
                preserveScroll: true,
                onSuccess: () =>
                    toast.success(
                        pl.is_active
                            ? `Lista "${pl.name}" desactivada.`
                            : `Lista "${pl.name}" activada.`,
                    ),
                onError: (errors) =>
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo cambiar el estado.',
                    ),
                onFinish: () => setBusyId(null),
            },
        );
    };

    const confirmDelete = () => {
        if (!deletingList) {
            return;
        }
        const target = deletingList;
        setBusyId(target.id);
        router.delete(
            destroyPriceListRoute.url({
                company: companySlug,
                price_list: target.id,
            }),
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(`Lista "${target.name}" eliminada.`);
                    setDeletingList(null);
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo eliminar la lista.',
                    );
                    setDeletingList(null);
                },
                onFinish: () => setBusyId(null),
            },
        );
    };

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                    Configura tarifas para venta minorista, mayorista, VIP o por
                    canal.
                </p>
                {canEdit && (
                    <Button size="sm" className="gap-1.5" onClick={openCreate}>
                        <Plus className="h-4 w-4" />
                        Nueva Lista de Precios
                    </Button>
                )}
            </div>

            {priceLists.length > 0 ? (
                <div className="grid gap-3 md:grid-cols-2">
                    {priceLists.map((pl) => (
                        <Card
                            key={pl.id}
                            className={pl.is_active ? '' : 'opacity-75'}
                        >
                            <CardContent className="flex items-start justify-between gap-3 p-4">
                                <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Coins className="h-4 w-4 text-primary" />
                                        <span className="text-sm font-semibold">
                                            {pl.name}
                                        </span>
                                        <Badge
                                            variant="outline"
                                            className="font-mono text-[10px]"
                                        >
                                            {pl.currency_code}
                                        </Badge>
                                        {pl.is_default && (
                                            <Badge className="bg-emerald-600 text-[10px] text-white hover:bg-emerald-600">
                                                Predeterminada
                                            </Badge>
                                        )}
                                        <Badge
                                            variant={
                                                pl.is_active
                                                    ? 'secondary'
                                                    : 'outline'
                                            }
                                            className="text-[10px]"
                                        >
                                            {pl.is_active
                                                ? 'Activa'
                                                : 'Inactiva'}
                                        </Badge>
                                    </div>
                                    <p className="font-mono text-[11px] text-muted-foreground">
                                        Cód: {pl.code} • {pl.prices_count ?? 0}{' '}
                                        precio(s) asignado(s)
                                    </p>
                                </div>

                                {canEdit && (
                                    <div className="flex items-center gap-1">
                                        {!pl.is_default && (
                                            <Button
                                                size="icon"
                                                variant="ghost"
                                                className="h-8 w-8"
                                                title="Marcar predeterminada"
                                                disabled={busyId === pl.id}
                                                onClick={() =>
                                                    handleSetDefault(pl)
                                                }
                                            >
                                                <Star className="h-3.5 w-3.5 text-amber-500" />
                                            </Button>
                                        )}
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            className="h-8 w-8"
                                            onClick={() => openEdit(pl)}
                                        >
                                            <Edit2 className="h-3.5 w-3.5" />
                                        </Button>
                                        {!pl.is_default && (
                                            <>
                                                <Button
                                                    size="icon"
                                                    variant="ghost"
                                                    className="h-8 w-8"
                                                    disabled={busyId === pl.id}
                                                    onClick={() =>
                                                        handleToggleStatus(pl)
                                                    }
                                                >
                                                    <Power className="h-3.5 w-3.5" />
                                                </Button>
                                                <Button
                                                    size="icon"
                                                    variant="ghost"
                                                    className="h-8 w-8 text-destructive hover:text-destructive"
                                                    disabled={busyId === pl.id}
                                                    onClick={() =>
                                                        setDeletingList(pl)
                                                    }
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    ))}
                </div>
            ) : (
                <Card>
                    <CardContent className="py-10 text-center text-sm text-muted-foreground">
                        No hay listas de precios registradas.
                    </CardContent>
                </Card>
            )}

            {/* Price List Form Dialog */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="sm:max-w-md">
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>
                                {editingList
                                    ? `Editar Lista: ${editingList.name}`
                                    : 'Nueva Lista de Precios'}
                            </DialogTitle>
                            <DialogDescription>
                                Configura el código y moneda de la tarifa.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="pl-name">Nombre *</Label>
                                <Input
                                    id="pl-name"
                                    value={form.data.name}
                                    onChange={(e) =>
                                        form.setData('name', e.target.value)
                                    }
                                    placeholder="Precio Público General"
                                    required
                                />
                                <InputError message={form.errors.name} />
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label htmlFor="pl-code">Código *</Label>
                                    <Input
                                        id="pl-code"
                                        value={form.data.code}
                                        onChange={(e) =>
                                            form.setData(
                                                'code',
                                                e.target.value.toUpperCase(),
                                            )
                                        }
                                        placeholder="PUBLICO"
                                        required
                                    />
                                    <InputError message={form.errors.code} />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="pl-currency">Moneda</Label>
                                    <Select
                                        value={form.data.currency_code}
                                        onValueChange={(value) =>
                                            form.setData('currency_code', value)
                                        }
                                    >
                                        <SelectTrigger id="pl-currency">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="PEN">
                                                PEN (S/)
                                            </SelectItem>
                                            <SelectItem value="USD">
                                                USD ($)
                                            </SelectItem>
                                            <SelectItem value="COP">
                                                COP ($)
                                            </SelectItem>
                                            <SelectItem value="CLP">
                                                CLP ($)
                                            </SelectItem>
                                            <SelectItem value="MXN">
                                                MXN ($)
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <InputError
                                        message={form.errors.currency_code}
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="pl-desc">Descripción</Label>
                                <Input
                                    id="pl-desc"
                                    value={form.data.description}
                                    onChange={(e) =>
                                        form.setData(
                                            'description',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>

                            <div className="flex items-center space-x-2 pt-1">
                                <Checkbox
                                    id="pl-default"
                                    checked={form.data.is_default}
                                    disabled={Boolean(editingList?.is_default)}
                                    onCheckedChange={(checked) =>
                                        form.setData(
                                            'is_default',
                                            Boolean(checked),
                                        )
                                    }
                                />
                                <Label
                                    htmlFor="pl-default"
                                    className="cursor-pointer text-xs"
                                >
                                    Establecer como lista predeterminada
                                </Label>
                            </div>
                        </div>

                        <DialogFooter className="gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setDialogOpen(false)}
                            >
                                Cancelar
                            </Button>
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
                                Guardar
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation Dialog */}
            <Dialog
                open={deletingList !== null}
                onOpenChange={(open) => !open && setDeletingList(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Eliminar Lista de Precios</DialogTitle>
                        <DialogDescription>
                            ¿Confirmas eliminar la lista{' '}
                            <strong>{deletingList?.name}</strong>?
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDeletingList(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={busyId !== null}
                            onClick={confirmDelete}
                        >
                            Eliminar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
