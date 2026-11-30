import { router } from '@inertiajs/react';
import {
    Edit2,
    Image as ImageIcon,
    Layers,
    Package,
    Plus,
    Power,
    Search,
    Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { index as catalogIndexRoute } from '@/routes/company/catalog';
import {
    destroy as destroyProductRoute,
    status as setProductStatusRoute,
} from '@/routes/company/catalog/products';
import {
    formatCatalogMoney,
    type BrandItem,
    type CatalogCurrency,
    type CatalogFilters,
    type CategoryItem,
    type ProductItem,
} from './types';

interface ProductsTabProps {
    companySlug: string;
    currency: CatalogCurrency;
    products: ProductItem[];
    categories: CategoryItem[];
    brands: BrandItem[];
    filters: CatalogFilters;
    canManage: boolean;
    isReadOnly: boolean;
    onOpenCreate: () => void;
    onOpenEdit: (product: ProductItem) => void;
}

const TAX_LABELS: Record<ProductItem['tax_classification'], string> = {
    taxable_18: 'IGV 18%',
    exempt: 'Exonerado',
    unaffected: 'Inafecto',
};

export function ProductsTab({
    companySlug,
    currency,
    products,
    categories,
    brands,
    filters,
    canManage,
    isReadOnly,
    onOpenCreate,
    onOpenEdit,
}: ProductsTabProps) {
    const [searchQuery, setSearchQuery] = useState(filters.search || '');
    const [statusFilter, setStatusFilter] = useState(filters.status || 'all');
    const [itemTypeFilter, setItemTypeFilter] = useState(
        filters.item_type || 'all',
    );
    const [categoryFilter, setCategoryFilter] = useState(
        filters.category_id ? String(filters.category_id) : 'all',
    );
    const [brandFilter, setBrandFilter] = useState(
        filters.brand_id ? String(filters.brand_id) : 'all',
    );
    const [deletingProduct, setDeletingProduct] = useState<ProductItem | null>(
        null,
    );
    const [busyId, setBusyId] = useState<number | null>(null);

    const canEdit = canManage && !isReadOnly;

    const applyFilters = (overrides?: Partial<Record<string, string>>) => {
        const nextSearch = overrides?.search ?? searchQuery;
        const nextStatus = overrides?.status ?? statusFilter;
        const nextType = overrides?.item_type ?? itemTypeFilter;
        const nextCat = overrides?.category_id ?? categoryFilter;
        const nextBrand = overrides?.brand_id ?? brandFilter;

        router.get(
            catalogIndexRoute.url(companySlug),
            {
                search: nextSearch.trim() || undefined,
                status: nextStatus !== 'all' ? nextStatus : undefined,
                item_type: nextType !== 'all' ? nextType : undefined,
                category_id: nextCat !== 'all' ? nextCat : undefined,
                brand_id: nextBrand !== 'all' ? nextBrand : undefined,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    const handleToggleStatus = (prod: ProductItem) => {
        setBusyId(prod.id);
        router.patch(
            setProductStatusRoute.url({
                company: companySlug,
                product: prod.id,
            }),
            { is_active: !prod.is_active },
            {
                preserveScroll: true,
                onSuccess: () =>
                    toast.success(
                        prod.is_active
                            ? `Producto "${prod.name}" desactivado.`
                            : `Producto "${prod.name}" activado.`,
                    ),
                onError: (errors) =>
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo cambiar el estado del producto.',
                    ),
                onFinish: () => setBusyId(null),
            },
        );
    };

    const confirmDelete = () => {
        if (!deletingProduct) {
            return;
        }
        const target = deletingProduct;
        setBusyId(target.id);
        router.delete(
            destroyProductRoute.url({
                company: companySlug,
                product: target.id,
            }),
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(`Producto "${target.name}" eliminado.`);
                    setDeletingProduct(null);
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo eliminar el producto.',
                    );
                    setDeletingProduct(null);
                },
                onFinish: () => setBusyId(null),
            },
        );
    };

    return (
        <div className="space-y-4">
            {/* Filters Bar */}
            <Card>
                <CardContent className="grid gap-3 pt-5 sm:grid-cols-2 lg:grid-cols-6">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            applyFilters();
                        }}
                        className="relative sm:col-span-2"
                    >
                        <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Buscar SKU, nombre o código de barras..."
                            className="pl-9"
                        />
                    </form>

                    <Select
                        value={itemTypeFilter}
                        onValueChange={(value) => {
                            setItemTypeFilter(value);
                            applyFilters({ item_type: value });
                        }}
                    >
                        <SelectTrigger>
                            <SelectValue placeholder="Tipo" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Todos los tipos</SelectItem>
                            <SelectItem value="standard">Bienes</SelectItem>
                            <SelectItem value="service">Servicios</SelectItem>
                        </SelectContent>
                    </Select>

                    <Select
                        value={statusFilter}
                        onValueChange={(value) => {
                            setStatusFilter(value);
                            applyFilters({ status: value });
                        }}
                    >
                        <SelectTrigger>
                            <SelectValue placeholder="Estado" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Todos los estados</SelectItem>
                            <SelectItem value="active">Activos</SelectItem>
                            <SelectItem value="inactive">Inactivos</SelectItem>
                        </SelectContent>
                    </Select>

                    <Select
                        value={categoryFilter}
                        onValueChange={(value) => {
                            setCategoryFilter(value);
                            applyFilters({ category_id: value });
                        }}
                    >
                        <SelectTrigger>
                            <SelectValue placeholder="Categoría" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">
                                Todas las categorías
                            </SelectItem>
                            {categories.map((c) => (
                                <SelectItem key={c.id} value={String(c.id)}>
                                    {c.full_path || c.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    <Select
                        value={brandFilter}
                        onValueChange={(value) => {
                            setBrandFilter(value);
                            applyFilters({ brand_id: value });
                        }}
                    >
                        <SelectTrigger>
                            <SelectValue placeholder="Marca" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Todas las marcas</SelectItem>
                            {brands.map((b) => (
                                <SelectItem key={b.id} value={String(b.id)}>
                                    {b.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </CardContent>
            </Card>

            {/* Products List */}
            {products.length > 0 ? (
                <div className="grid gap-3">
                    {products.map((prod) => {
                        const isBusy = busyId === prod.id;
                        const marginPercent =
                            prod.default_price !== null &&
                            prod.cost_price !== null &&
                            prod.cost_price > 0
                                ? Math.round(
                                      ((prod.default_price - prod.cost_price) /
                                          prod.cost_price) *
                                          100,
                                  )
                                : null;

                        return (
                            <Card
                                key={prod.id}
                                className={prod.is_active ? '' : 'opacity-75'}
                            >
                                <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                                    <div className="flex items-start gap-3.5">
                                        <div className="relative shrink-0">
                                            {prod.primary_image_url ? (
                                                <img
                                                    src={prod.primary_image_url}
                                                    alt={prod.name}
                                                    className="h-14 w-14 rounded-lg border object-cover"
                                                />
                                            ) : (
                                                <div className="flex h-14 w-14 items-center justify-center rounded-lg border bg-muted/40">
                                                    <ImageIcon className="h-5 w-5 text-muted-foreground/60" />
                                                </div>
                                            )}
                                            {prod.images.length > 1 && (
                                                <Badge
                                                    variant="secondary"
                                                    className="absolute -right-1.5 -bottom-1.5 h-5 px-1.5 text-[10px]"
                                                >
                                                    {prod.images.length} fotos
                                                </Badge>
                                            )}
                                        </div>

                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-mono text-xs font-semibold text-primary">
                                                    {prod.sku}
                                                </span>
                                                <h3 className="text-sm font-semibold text-foreground">
                                                    {prod.name}
                                                </h3>
                                                <Badge
                                                    variant={
                                                        prod.is_active
                                                            ? 'secondary'
                                                            : 'outline'
                                                    }
                                                    className="text-[10px]"
                                                >
                                                    {prod.is_active
                                                        ? 'Activo'
                                                        : 'Inactivo'}
                                                </Badge>
                                                <Badge
                                                    variant="outline"
                                                    className="text-[10px]"
                                                >
                                                    {prod.item_type ===
                                                    'service'
                                                        ? 'Servicio'
                                                        : 'Bien'}
                                                </Badge>
                                                <Badge
                                                    variant="outline"
                                                    className="text-[10px]"
                                                >
                                                    {
                                                        TAX_LABELS[
                                                            prod
                                                                .tax_classification
                                                        ]
                                                    }
                                                </Badge>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                                <span>
                                                    Unidad:{' '}
                                                    <strong className="text-foreground">
                                                        {
                                                            prod.unit_of_measure
                                                                .code
                                                        }
                                                    </strong>
                                                </span>
                                                {prod.category && (
                                                    <span>
                                                        Cat:{' '}
                                                        {prod.category
                                                            .full_path ||
                                                            prod.category.name}
                                                    </span>
                                                )}
                                                {prod.brand && (
                                                    <span>
                                                        Marca:{' '}
                                                        {prod.brand.name}
                                                    </span>
                                                )}
                                                {prod.barcode && (
                                                    <span className="font-mono">
                                                        CB: {prod.barcode}
                                                    </span>
                                                )}
                                                {prod.presentations.length >
                                                    0 && (
                                                    <span
                                                        className="inline-flex items-center gap-1"
                                                        title={prod.presentations
                                                            .map(
                                                                (pr) =>
                                                                    `${pr.name} (×${pr.conversion_factor})`,
                                                            )
                                                            .join(', ')}
                                                    >
                                                        <Layers className="h-3 w-3" />
                                                        {
                                                            prod.presentations
                                                                .length
                                                        }{' '}
                                                        empaque(s)
                                                    </span>
                                                )}
                                            </div>

                                            {prod.attributes &&
                                                Object.keys(prod.attributes)
                                                    .length > 0 && (
                                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                                        {Object.entries(
                                                            prod.attributes,
                                                        )
                                                            .slice(0, 4)
                                                            .map(([k, v]) => (
                                                                <Badge
                                                                    key={k}
                                                                    variant={
                                                                        k ===
                                                                        'grupo_variante'
                                                                            ? 'secondary'
                                                                            : 'outline'
                                                                    }
                                                                    className="text-[10px] font-normal"
                                                                >
                                                                    {k}:{' '}
                                                                    {String(v)}
                                                                </Badge>
                                                            ))}
                                                    </div>
                                                )}
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-4 sm:justify-end">
                                        <div className="text-left sm:text-right">
                                            <div className="font-mono text-sm font-bold text-foreground">
                                                {prod.default_price !== null
                                                    ? formatCatalogMoney(
                                                          prod.default_price,
                                                          currency,
                                                      )
                                                    : 'Sin tarifa base'}
                                            </div>
                                            <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground sm:justify-end">
                                                {prod.item_type ===
                                                    'standard' && (
                                                    <span>
                                                        Stock:{' '}
                                                        <strong className="text-foreground">
                                                            {(
                                                                prod.total_stock ??
                                                                0
                                                            ).toLocaleString(
                                                                currency.locale,
                                                                {
                                                                    maximumFractionDigits: 2,
                                                                },
                                                            )}{' '}
                                                            {
                                                                prod
                                                                    .unit_of_measure
                                                                    .code
                                                            }
                                                        </strong>
                                                    </span>
                                                )}
                                                {marginPercent !== null && (
                                                    <span>
                                                        Margen: {marginPercent}%
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                className="h-8 gap-1 px-2.5 text-xs"
                                                onClick={() => onOpenEdit(prod)}
                                            >
                                                <Edit2 className="h-3.5 w-3.5" />
                                                {canEdit ? 'Editar' : 'Ver'}
                                            </Button>

                                            {canEdit && (
                                                <>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-8 w-8"
                                                        disabled={isBusy}
                                                        title={
                                                            prod.is_active
                                                                ? 'Desactivar'
                                                                : 'Activar'
                                                        }
                                                        onClick={() =>
                                                            handleToggleStatus(
                                                                prod,
                                                            )
                                                        }
                                                    >
                                                        <Power className="h-3.5 w-3.5" />
                                                    </Button>

                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-8 w-8 text-destructive hover:text-destructive"
                                                        disabled={isBusy}
                                                        title="Eliminar producto"
                                                        onClick={() =>
                                                            setDeletingProduct(
                                                                prod,
                                                            )
                                                        }
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </Button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            ) : (
                <Card>
                    <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                        <Package className="h-10 w-10 text-muted-foreground/50" />
                        <div className="space-y-1">
                            <p className="text-sm font-semibold">
                                No hay productos registrados para los filtros
                                actuales
                            </p>
                            <p className="text-xs text-muted-foreground">
                                Registra tu primer artículo o servicio en el
                                catálogo comercial.
                            </p>
                        </div>
                        {canEdit && (
                            <Button
                                size="sm"
                                className="gap-1.5"
                                onClick={onOpenCreate}
                            >
                                <Plus className="h-4 w-4" />
                                Nuevo Producto
                            </Button>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Delete Confirmation Dialog */}
            <Dialog
                open={deletingProduct !== null}
                onOpenChange={(open) => !open && setDeletingProduct(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Eliminar Producto</DialogTitle>
                        <DialogDescription>
                            ¿Confirmas eliminar el producto{' '}
                            <strong>{deletingProduct?.name}</strong> (SKU:{' '}
                            {deletingProduct?.sku})? Si tiene movimientos de
                            inventario, compras o ventas, el sistema protegerá la
                            trazabilidad y te sugerirá desactivarlo.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDeletingProduct(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={busyId !== null}
                            onClick={confirmDelete}
                        >
                            Eliminar Producto
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
