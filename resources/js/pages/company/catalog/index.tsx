import { Head, Link, router, setLayoutProps } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Coins,
    FolderTree,
    Grid2x2Plus,
    Loader2,
    Package,
    Plus,
    Scale,
    Sparkles,
    Tag,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BrandsTab } from '@/components/company/catalog/brands-tab';
import { CategoriesTab } from '@/components/company/catalog/categories-tab';
import { PriceListsTab } from '@/components/company/catalog/price-lists-tab';
import { ProductFormDialog } from '@/components/company/catalog/product-form-dialog';
import { ProductsTab } from '@/components/company/catalog/products-tab';
import {
    DEFAULT_CATALOG_CURRENCY,
    type BrandItem,
    type CatalogCompany,
    type CatalogFilters,
    type CatalogPermissions,
    type CatalogStats,
    type CategoryItem,
    type PriceListItem,
    type ProductItem,
    type UnitItem,
} from '@/components/company/catalog/types';
import { UnitsTab } from '@/components/company/catalog/units-tab';
import { VariantMatrixDialog } from '@/components/company/catalog/variant-matrix-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { workspace } from '@/routes/company';
import {
    bootstrapDefaults as bootstrapDefaultsRoute,
    index as catalogIndexRoute,
} from '@/routes/company/catalog';

interface CatalogProps {
    company: CatalogCompany;
    products: ProductItem[];
    categories: CategoryItem[];
    brands: BrandItem[];
    price_lists: PriceListItem[];
    units: UnitItem[];
    stats: CatalogStats;
    filters: CatalogFilters;
    can: CatalogPermissions;
    is_read_only: boolean;
}

export default function CatalogIndex({
    company,
    products,
    categories,
    brands,
    price_lists,
    units,
    stats,
    filters,
    can,
    is_read_only,
}: CatalogProps) {
    const [activeTab, setActiveTab] = useState<
        'products' | 'categories' | 'brands' | 'price-lists' | 'units'
    >('products');
    const [productDialogOpen, setProductDialogOpen] = useState(false);
    const [variantDialogOpen, setVariantDialogOpen] = useState(false);
    const [editingProductId, setEditingProductId] = useState<number | null>(
        null,
    );
    const [bootstrapping, setBootstrapping] = useState(false);

    const displayName = company.trade_name || company.legal_name;
    const currency = company.currency ?? DEFAULT_CATALOG_CURRENCY;

    useEffect(() => {
        setLayoutProps({
            breadcrumbs: [
                {
                    title: displayName,
                    href: workspace.url(company.slug),
                },
                {
                    title: 'Catálogo de Productos',
                    href: catalogIndexRoute.url(company.slug),
                },
            ],
        });
    }, [company.slug, displayName]);

    // Resolve live product object from props so image uploads / gallery changes refresh inside the open dialog
    const editingProduct =
        editingProductId !== null
            ? (products.find((p) => p.id === editingProductId) ?? null)
            : null;

    const needsBootstrap =
        (units.length === 0 || price_lists.length === 0) &&
        Boolean(can.bootstrap_defaults) &&
        !is_read_only;

    const handleBootstrapDefaults = () => {
        setBootstrapping(true);
        router.post(
            bootstrapDefaultsRoute.url(company.slug),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        'Unidades estándar y lista de precios base inicializadas.',
                    );
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudo inicializar el catálogo base.',
                    );
                },
                onFinish: () => setBootstrapping(false),
            },
        );
    };

    const openCreateProduct = () => {
        setEditingProductId(null);
        setProductDialogOpen(true);
    };

    const openEditProduct = (prod: ProductItem) => {
        setEditingProductId(prod.id);
        setProductDialogOpen(true);
    };

    return (
        <>
            <Head title={`Catálogo de Productos - ${displayName}`} />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Package className="h-5 w-5 text-primary" />
                            <h1 className="text-2xl font-bold tracking-tight">
                                Catálogo de Productos
                            </h1>
                            <Badge
                                variant="outline"
                                className="font-mono text-xs"
                            >
                                {currency.code}
                            </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {company.legal_name} • Maestro de artículos,
                            categorías, marcas, tarifas y unidades
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" asChild>
                            <Link
                                href={workspace(company.slug)}
                                className="gap-1.5"
                            >
                                <ArrowLeft className="h-4 w-4" />
                                Espacio Comercial
                            </Link>
                        </Button>
                        {can.manage_products && !is_read_only && (
                            <>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="gap-1.5"
                                    onClick={() => setVariantDialogOpen(true)}
                                >
                                    <Grid2x2Plus className="h-4 w-4" />
                                    Generar Variantes
                                </Button>
                                <Button
                                    size="sm"
                                    className="gap-1.5"
                                    onClick={openCreateProduct}
                                >
                                    <Plus className="h-4 w-4" />
                                    Nuevo Producto
                                </Button>
                            </>
                        )}
                    </div>
                </div>

                {is_read_only && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
                        <p className="flex items-center gap-2 text-sm font-medium">
                            <AlertTriangle className="h-4 w-4" />
                            Modo Solo Lectura (Período de Gracia)
                        </p>
                        <p className="mt-0.5">
                            Puedes consultar productos, tarifas y
                            especificaciones, pero crear o modificar registros
                            está pausado hasta regularizar la suscripción.
                        </p>
                    </div>
                )}

                {needsBootstrap && (
                    <Card className="border-emerald-500/40 bg-emerald-500/5">
                        <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between">
                            <div className="space-y-1">
                                <p className="flex items-center gap-2 text-sm font-semibold">
                                    <Sparkles className="h-4 w-4 text-emerald-600" />
                                    Inicialización Rápida del Catálogo
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    Aún faltan unidades de medida o una lista de
                                    precios predeterminada. Carga con un clic 6
                                    unidades estándar (NIU, KGM, LTR, MTR, BX,
                                    ZZ) y la lista &quot;Precio Público
                                    General&quot;.
                                </p>
                            </div>
                            <Button
                                size="sm"
                                disabled={bootstrapping}
                                onClick={handleBootstrapDefaults}
                                className="gap-1.5"
                            >
                                {bootstrapping ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <Sparkles className="h-4 w-4" />
                                )}
                                Inicializar Catálogo Base
                            </Button>
                        </CardContent>
                    </Card>
                )}

                {/* Summary KPI Strip */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <Card>
                        <CardContent className="pt-4">
                            <div className="text-xs text-muted-foreground">
                                Productos Activos
                            </div>
                            <div className="mt-1 text-xl font-bold">
                                {stats.active_products} /{' '}
                                <span className="text-sm font-normal text-muted-foreground">
                                    {stats.total_products}
                                </span>
                            </div>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="pt-4">
                            <div className="text-xs text-muted-foreground">
                                Categorías
                            </div>
                            <div className="mt-1 text-xl font-bold">
                                {stats.active_categories} /{' '}
                                <span className="text-sm font-normal text-muted-foreground">
                                    {stats.total_categories}
                                </span>
                            </div>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="pt-4">
                            <div className="text-xs text-muted-foreground">
                                Marcas
                            </div>
                            <div className="mt-1 text-xl font-bold">
                                {stats.active_brands} /{' '}
                                <span className="text-sm font-normal text-muted-foreground">
                                    {stats.total_brands}
                                </span>
                            </div>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="pt-4">
                            <div className="text-xs text-muted-foreground">
                                Listas de Precios
                            </div>
                            <div className="mt-1 text-xl font-bold">
                                {stats.active_price_lists} /{' '}
                                <span className="text-sm font-normal text-muted-foreground">
                                    {stats.total_price_lists}
                                </span>
                            </div>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="pt-4">
                            <div className="text-xs text-muted-foreground">
                                Unidades de Medida
                            </div>
                            <div className="mt-1 text-xl font-bold">
                                {stats.active_units} /{' '}
                                <span className="text-sm font-normal text-muted-foreground">
                                    {stats.total_units}
                                </span>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Navigation Tabs */}
                <div className="flex flex-wrap gap-2 border-b pb-3">
                    <Button
                        type="button"
                        size="sm"
                        variant={
                            activeTab === 'products' ? 'default' : 'ghost'
                        }
                        className="gap-1.5"
                        onClick={() => setActiveTab('products')}
                    >
                        <Package className="h-4 w-4" />
                        Productos ({products.length})
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant={
                            activeTab === 'categories' ? 'default' : 'ghost'
                        }
                        className="gap-1.5"
                        onClick={() => setActiveTab('categories')}
                    >
                        <FolderTree className="h-4 w-4" />
                        Categorías ({categories.length})
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant={activeTab === 'brands' ? 'default' : 'ghost'}
                        className="gap-1.5"
                        onClick={() => setActiveTab('brands')}
                    >
                        <Tag className="h-4 w-4" />
                        Marcas ({brands.length})
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant={
                            activeTab === 'price-lists' ? 'default' : 'ghost'
                        }
                        className="gap-1.5"
                        onClick={() => setActiveTab('price-lists')}
                    >
                        <Coins className="h-4 w-4" />
                        Listas de Precios ({price_lists.length})
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant={activeTab === 'units' ? 'default' : 'ghost'}
                        className="gap-1.5"
                        onClick={() => setActiveTab('units')}
                    >
                        <Scale className="h-4 w-4" />
                        Unidades ({units.length})
                    </Button>
                </div>

                {activeTab === 'products' && (
                    <ProductsTab
                        companySlug={company.slug}
                        currency={currency}
                        products={products}
                        categories={categories}
                        brands={brands}
                        filters={filters}
                        canManage={can.manage_products}
                        isReadOnly={is_read_only}
                        onOpenCreate={openCreateProduct}
                        onOpenEdit={openEditProduct}
                    />
                )}

                {activeTab === 'categories' && (
                    <CategoriesTab
                        companySlug={company.slug}
                        categories={categories}
                        canManage={can.manage_categories}
                        isReadOnly={is_read_only}
                    />
                )}

                {activeTab === 'brands' && (
                    <BrandsTab
                        companySlug={company.slug}
                        brands={brands}
                        canManage={can.manage_brands}
                        isReadOnly={is_read_only}
                    />
                )}

                {activeTab === 'price-lists' && (
                    <PriceListsTab
                        companySlug={company.slug}
                        defaultCurrencyCode={currency.code}
                        priceLists={price_lists}
                        canManage={can.manage_prices}
                        isReadOnly={is_read_only}
                    />
                )}

                {activeTab === 'units' && (
                    <UnitsTab
                        companySlug={company.slug}
                        units={units}
                        canManage={can.manage_units}
                        isReadOnly={is_read_only}
                    />
                )}

                <ProductFormDialog
                    open={productDialogOpen}
                    onOpenChange={setProductDialogOpen}
                    companySlug={company.slug}
                    currency={currency}
                    editingProduct={editingProduct}
                    categories={categories}
                    brands={brands}
                    units={units}
                    priceLists={price_lists}
                    canManagePrices={can.manage_prices}
                    canEdit={can.manage_products && !is_read_only}
                />

                <VariantMatrixDialog
                    open={variantDialogOpen}
                    onOpenChange={setVariantDialogOpen}
                    companySlug={company.slug}
                    currency={currency}
                    categories={categories}
                    brands={brands}
                    units={units}
                    priceLists={price_lists}
                />
            </div>
        </>
    );
}
