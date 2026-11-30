import { router, useForm } from '@inertiajs/react';
import {
    Edit2,
    ExternalLink,
    Loader2,
    Plus,
    Power,
    Save,
    Tag,
    Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { slugify } from '@/lib/fiscal-validation';
import {
    destroy as destroyBrandRoute,
    status as setBrandStatusRoute,
    store as storeBrandRoute,
    update as updateBrandRoute,
} from '@/routes/company/catalog/brands';
import type { BrandItem } from './types';

interface BrandsTabProps {
    companySlug: string;
    brands: BrandItem[];
    canManage: boolean;
    isReadOnly: boolean;
}

export function BrandsTab({
    companySlug,
    brands,
    canManage,
    isReadOnly,
}: BrandsTabProps) {
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingBrand, setEditingBrand] = useState<BrandItem | null>(null);
    const [deletingBrand, setDeletingBrand] = useState<BrandItem | null>(null);
    const [busyId, setBusyId] = useState<number | null>(null);

    const form = useForm({
        name: '',
        slug: '',
        website: '',
        description: '',
    });

    const canEdit = canManage && !isReadOnly;

    const openCreate = () => {
        setEditingBrand(null);
        form.clearErrors();
        form.setData({ name: '', slug: '', website: '', description: '' });
        setDialogOpen(true);
    };

    const openEdit = (brand: BrandItem) => {
        setEditingBrand(brand);
        form.clearErrors();
        form.setData({
            name: brand.name,
            slug: brand.slug,
            website: brand.website ?? '',
            description: brand.description ?? '',
        });
        setDialogOpen(true);
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        form.transform((data) => ({
            name: data.name.trim(),
            slug: data.slug.trim() || slugify(data.name),
            website: data.website.trim() || null,
            description: data.description.trim() || null,
        }));

        const callbacks = {
            preserveScroll: true,
            onSuccess: () => {
                toast.success(
                    editingBrand ? 'Marca actualizada.' : 'Marca registrada.',
                );
                setDialogOpen(false);
            },
            onError: (errors: Record<string, string>) =>
                toast.error(
                    Object.values(errors)[0] ?? 'Revisa los errores de la marca.',
                ),
        };

        if (editingBrand) {
            form.put(
                updateBrandRoute.url({
                    company: companySlug,
                    brand: editingBrand.id,
                }),
                callbacks,
            );
            return;
        }

        form.post(storeBrandRoute.url(companySlug), callbacks);
    };

    const handleToggleStatus = (brand: BrandItem) => {
        setBusyId(brand.id);
        router.patch(
            setBrandStatusRoute.url({
                company: companySlug,
                brand: brand.id,
            }),
            { is_active: !brand.is_active },
            {
                preserveScroll: true,
                onSuccess: () =>
                    toast.success(
                        brand.is_active
                            ? `Marca "${brand.name}" desactivada.`
                            : `Marca "${brand.name}" activada.`,
                    ),
                onFinish: () => setBusyId(null),
            },
        );
    };

    const confirmDelete = () => {
        if (!deletingBrand) {
            return;
        }
        const target = deletingBrand;
        setBusyId(target.id);
        router.delete(
            destroyBrandRoute.url({
                company: companySlug,
                brand: target.id,
            }),
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(`Marca "${target.name}" eliminada.`);
                    setDeletingBrand(null);
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo eliminar la marca.',
                    );
                    setDeletingBrand(null);
                },
                onFinish: () => setBusyId(null),
            },
        );
    };

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                    Gestiona fabricantes y marcas comerciales de tus artículos.
                </p>
                {canEdit && (
                    <Button size="sm" className="gap-1.5" onClick={openCreate}>
                        <Plus className="h-4 w-4" />
                        Nueva Marca
                    </Button>
                )}
            </div>

            {brands.length > 0 ? (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {brands.map((brand) => (
                        <Card
                            key={brand.id}
                            className={brand.is_active ? '' : 'opacity-75'}
                        >
                            <CardContent className="flex items-start justify-between gap-3 p-4">
                                <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Tag className="h-4 w-4 text-primary" />
                                        <span className="text-sm font-semibold">
                                            {brand.name}
                                        </span>
                                        <Badge
                                            variant={
                                                brand.is_active
                                                    ? 'secondary'
                                                    : 'outline'
                                            }
                                            className="text-[10px]"
                                        >
                                            {brand.is_active
                                                ? 'Activa'
                                                : 'Inactiva'}
                                        </Badge>
                                    </div>
                                    <p className="font-mono text-[11px] text-muted-foreground">
                                        {brand.slug} •{' '}
                                        {brand.products_count ?? 0} producto(s)
                                    </p>
                                    {brand.website && (
                                        <a
                                            href={brand.website}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                                        >
                                            Sitio web
                                            <ExternalLink className="h-3 w-3" />
                                        </a>
                                    )}
                                </div>

                                {canEdit && (
                                    <div className="flex items-center gap-1">
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            className="h-8 w-8"
                                            onClick={() => openEdit(brand)}
                                        >
                                            <Edit2 className="h-3.5 w-3.5" />
                                        </Button>
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            className="h-8 w-8"
                                            disabled={busyId === brand.id}
                                            onClick={() =>
                                                handleToggleStatus(brand)
                                            }
                                        >
                                            <Power className="h-3.5 w-3.5" />
                                        </Button>
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            className="h-8 w-8 text-destructive hover:text-destructive"
                                            disabled={busyId === brand.id}
                                            onClick={() =>
                                                setDeletingBrand(brand)
                                            }
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    ))}
                </div>
            ) : (
                <Card>
                    <CardContent className="py-10 text-center text-sm text-muted-foreground">
                        Aún no hay marcas registradas.
                    </CardContent>
                </Card>
            )}

            {/* Brand Form Dialog */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="sm:max-w-md">
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>
                                {editingBrand
                                    ? `Editar Marca: ${editingBrand.name}`
                                    : 'Nueva Marca'}
                            </DialogTitle>
                            <DialogDescription>
                                Registra los datos comerciales de la marca.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="brand-name">Nombre *</Label>
                                <Input
                                    id="brand-name"
                                    value={form.data.name}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        form.setData((prev) => ({
                                            ...prev,
                                            name: val,
                                            slug: editingBrand
                                                ? prev.slug
                                                : slugify(val),
                                        }));
                                    }}
                                    required
                                />
                                <InputError message={form.errors.name} />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="brand-slug">Slug</Label>
                                <Input
                                    id="brand-slug"
                                    value={form.data.slug}
                                    onChange={(e) =>
                                        form.setData('slug', e.target.value)
                                    }
                                />
                                <InputError message={form.errors.slug} />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="brand-web">Sitio Web</Label>
                                <Input
                                    id="brand-web"
                                    type="url"
                                    value={form.data.website}
                                    onChange={(e) =>
                                        form.setData('website', e.target.value)
                                    }
                                    placeholder="https://marca.com"
                                />
                                <InputError message={form.errors.website} />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="brand-desc">Descripción</Label>
                                <Input
                                    id="brand-desc"
                                    value={form.data.description}
                                    onChange={(e) =>
                                        form.setData(
                                            'description',
                                            e.target.value,
                                        )
                                    }
                                />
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
                open={deletingBrand !== null}
                onOpenChange={(open) => !open && setDeletingBrand(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Eliminar Marca</DialogTitle>
                        <DialogDescription>
                            ¿Confirmas eliminar la marca{' '}
                            <strong>{deletingBrand?.name}</strong>?
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDeletingBrand(null)}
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
