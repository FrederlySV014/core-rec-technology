import { router, useForm } from '@inertiajs/react';
import {
    Edit2,
    FolderTree,
    Loader2,
    Plus,
    Power,
    Save,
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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    destroy as destroyCategoryRoute,
    status as setCategoryStatusRoute,
    store as storeCategoryRoute,
    update as updateCategoryRoute,
} from '@/routes/company/catalog/categories';
import type { CategoryItem } from './types';

interface CategoriesTabProps {
    companySlug: string;
    categories: CategoryItem[];
    canManage: boolean;
    isReadOnly: boolean;
}

export function CategoriesTab({
    companySlug,
    categories,
    canManage,
    isReadOnly,
}: CategoriesTabProps) {
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(
        null,
    );
    const [deletingCategory, setDeletingCategory] =
        useState<CategoryItem | null>(null);
    const [busyId, setBusyId] = useState<number | null>(null);

    const form = useForm({
        name: '',
        parent_id: '',
        sort_order: '0',
        description: '',
    });

    const canEdit = canManage && !isReadOnly;

    const openCreate = () => {
        setEditingCategory(null);
        form.clearErrors();
        form.setData({
            name: '',
            parent_id: '',
            sort_order: '0',
            description: '',
        });
        setDialogOpen(true);
    };

    const openEdit = (cat: CategoryItem) => {
        setEditingCategory(cat);
        form.clearErrors();
        form.setData({
            name: cat.name,
            parent_id: cat.parent_id ? String(cat.parent_id) : '',
            sort_order: String(cat.sort_order),
            description: cat.description ?? '',
        });
        setDialogOpen(true);
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        form.transform((data) => ({
            name: data.name.trim(),
            parent_id: data.parent_id ? Number(data.parent_id) : null,
            sort_order: Number(data.sort_order || 0),
            description: data.description.trim() || null,
        }));

        const callbacks = {
            preserveScroll: true,
            onSuccess: () => {
                toast.success(
                    editingCategory
                        ? 'Categoría actualizada.'
                        : 'Categoría creada.',
                );
                setDialogOpen(false);
            },
            onError: (errors: Record<string, string>) =>
                toast.error(
                    Object.values(errors)[0] ??
                        'Revisa los errores de la categoría.',
                ),
        };

        if (editingCategory) {
            form.put(
                updateCategoryRoute.url({
                    company: companySlug,
                    category: editingCategory.id,
                }),
                callbacks,
            );
            return;
        }

        form.post(storeCategoryRoute.url(companySlug), callbacks);
    };

    const handleToggleStatus = (cat: CategoryItem) => {
        setBusyId(cat.id);
        router.patch(
            setCategoryStatusRoute.url({
                company: companySlug,
                category: cat.id,
            }),
            { is_active: !cat.is_active },
            {
                preserveScroll: true,
                onSuccess: () =>
                    toast.success(
                        cat.is_active
                            ? `Categoría "${cat.name}" desactivada.`
                            : `Categoría "${cat.name}" activada.`,
                    ),
                onFinish: () => setBusyId(null),
            },
        );
    };

    const confirmDelete = () => {
        if (!deletingCategory) {
            return;
        }
        const target = deletingCategory;
        setBusyId(target.id);
        router.delete(
            destroyCategoryRoute.url({
                company: companySlug,
                category: target.id,
            }),
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(`Categoría "${target.name}" eliminada.`);
                    setDeletingCategory(null);
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo eliminar la categoría.',
                    );
                    setDeletingCategory(null);
                },
                onFinish: () => setBusyId(null),
            },
        );
    };

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                    Organiza tus productos en categorías y subcategorías
                    jerárquicas.
                </p>
                {canEdit && (
                    <Button size="sm" className="gap-1.5" onClick={openCreate}>
                        <Plus className="h-4 w-4" />
                        Nueva Categoría
                    </Button>
                )}
            </div>

            {categories.length > 0 ? (
                <div className="grid gap-3 md:grid-cols-2">
                    {categories.map((cat) => (
                        <Card
                            key={cat.id}
                            className={cat.is_active ? '' : 'opacity-75'}
                        >
                            <CardContent className="flex items-center justify-between gap-3 p-4">
                                <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <FolderTree className="h-4 w-4 text-primary" />
                                        <span className="text-sm font-semibold">
                                            {cat.full_path || cat.name}
                                        </span>
                                        <Badge
                                            variant={
                                                cat.is_active
                                                    ? 'secondary'
                                                    : 'outline'
                                            }
                                            className="text-[10px]"
                                        >
                                            {cat.is_active
                                                ? 'Activa'
                                                : 'Inactiva'}
                                        </Badge>
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        {cat.products_count ?? 0} producto(s) •{' '}
                                        {cat.children_count ?? 0} subcategoría(s)
                                        {cat.description
                                            ? ` • ${cat.description}`
                                            : ''}
                                    </p>
                                </div>

                                {canEdit && (
                                    <div className="flex items-center gap-1">
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            className="h-8 w-8"
                                            onClick={() => openEdit(cat)}
                                        >
                                            <Edit2 className="h-3.5 w-3.5" />
                                        </Button>
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            className="h-8 w-8"
                                            disabled={busyId === cat.id}
                                            onClick={() =>
                                                handleToggleStatus(cat)
                                            }
                                        >
                                            <Power className="h-3.5 w-3.5" />
                                        </Button>
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            className="h-8 w-8 text-destructive hover:text-destructive"
                                            disabled={busyId === cat.id}
                                            onClick={() =>
                                                setDeletingCategory(cat)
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
                        Aún no has creado categorías de productos.
                    </CardContent>
                </Card>
            )}

            {/* Category Form Dialog */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="sm:max-w-md">
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>
                                {editingCategory
                                    ? `Editar Categoría: ${editingCategory.name}`
                                    : 'Nueva Categoría'}
                            </DialogTitle>
                            <DialogDescription>
                                Define el nombre y nivel jerárquico en el árbol
                                del catálogo.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="cat-name">Nombre *</Label>
                                <Input
                                    id="cat-name"
                                    value={form.data.name}
                                    onChange={(e) =>
                                        form.setData('name', e.target.value)
                                    }
                                    required
                                />
                                <InputError message={form.errors.name} />
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label htmlFor="cat-parent">
                                        Categoría Padre
                                    </Label>
                                    <Select
                                        value={
                                            form.data.parent_id || '__none__'
                                        }
                                        onValueChange={(value) =>
                                            form.setData(
                                                'parent_id',
                                                value === '__none__'
                                                    ? ''
                                                    : value,
                                            )
                                        }
                                    >
                                        <SelectTrigger id="cat-parent">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="__none__">
                                                Categoría Raíz
                                            </SelectItem>
                                            {categories
                                                .filter(
                                                    (c) =>
                                                        c.id !==
                                                        editingCategory?.id,
                                                )
                                                .map((c) => (
                                                    <SelectItem
                                                        key={c.id}
                                                        value={String(c.id)}
                                                    >
                                                        {c.full_path || c.name}
                                                    </SelectItem>
                                                ))}
                                        </SelectContent>
                                    </Select>
                                    <InputError
                                        message={form.errors.parent_id}
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="cat-order">Orden</Label>
                                    <Input
                                        id="cat-order"
                                        type="number"
                                        min="0"
                                        value={form.data.sort_order}
                                        onChange={(e) =>
                                            form.setData(
                                                'sort_order',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="cat-desc">Descripción</Label>
                                <Input
                                    id="cat-desc"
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
                open={deletingCategory !== null}
                onOpenChange={(open) => !open && setDeletingCategory(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Eliminar Categoría</DialogTitle>
                        <DialogDescription>
                            ¿Confirmas eliminar la categoría{' '}
                            <strong>{deletingCategory?.name}</strong>?
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDeletingCategory(null)}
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
