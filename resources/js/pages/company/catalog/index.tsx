import { Head, router, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
import { Checkbox } from '@/components/ui/checkbox';
import InputError from '@/components/input-error';
import {
    Package,
    FolderTree,
    Scale,
    Plus,
    Search,
    Edit2,
    Building2,
    AlertTriangle,
    Info,
    ArrowLeft,
    Check,
    X,
    Tag,
    Trash2,
    ExternalLink,
    GitBranch,
    Coins,
    DollarSign,
    Star,
    BadgePercent,
    Image as ImageIcon,
    Upload,
    Layers,
    Sparkles,
} from 'lucide-react';
import { useState, useMemo, FormEventHandler } from 'react';

interface CategoryItem {
    id: number;
    name: string;
    description: string | null;
    parent_id: number | null;
    parent?: { id: number; name: string } | null;
    full_path: string;
    sort_order: number;
    is_active: boolean;
    products_count?: number;
    children_count?: number;
}

interface BrandItem {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    website: string | null;
    is_active: boolean;
    products_count?: number;
}

interface PriceListItem {
    id: number;
    name: string;
    code: string;
    currency_code: string;
    description: string | null;
    is_default: boolean;
    is_active: boolean;
    prices_count?: number;
}

interface ProductPriceItem {
    id?: number;
    price_list_id: number;
    min_quantity: number;
    unit_price: number;
    price_list?: {
        id: number;
        name: string;
        code: string;
        currency_code: string;
    };
}

interface ProductImageItem {
    id: number;
    file_path: string;
    file_name?: string | null;
    file_size?: number | null;
    mime_type?: string | null;
    is_primary: boolean;
    sort_order: number;
    alt_text?: string | null;
    url: string;
}

interface ProductPresentationItem {
    id?: number;
    name: string;
    barcode?: string | null;
    conversion_factor: number;
    unit_price?: number | null;
    unit_of_measure_id: number;
    unit_of_measure?: {
        id: number;
        code: string;
        name: string;
    };
    is_active: boolean;
}

interface UnitItem {
    id: number;
    code: string;
    name: string;
    allows_decimal: boolean;
    is_active: boolean;
    products_count?: number;
}

interface ProductItem {
    id: number;
    sku: string;
    name: string;
    item_type: 'standard' | 'service';
    tax_classification: 'taxable_18' | 'exempt' | 'unaffected';
    price_includes_tax: boolean;
    cost_price: number | null;
    description: string | null;
    attributes?: Record<string, any> | null;
    barcode: string | null;
    category_id: number | null;
    category: {
        id: number;
        name: string;
        full_path?: string;
        is_active: boolean;
    } | null;
    brand_id: number | null;
    brand: {
        id: number;
        name: string;
        slug: string;
        is_active: boolean;
    } | null;
    unit_of_measure_id: number;
    unit_of_measure: {
        id: number;
        code: string;
        name: string;
        allows_decimal: boolean;
        is_active: boolean;
    };
    prices: ProductPriceItem[];
    images: ProductImageItem[];
    primary_image_url?: string | null;
    presentations: ProductPresentationItem[];
    default_price: number | null;
    is_active: boolean;
    created_at: string | null;
}

interface CatalogProps {
    company: {
        legal_name: string;
        trade_name?: string | null;
        slug: string;
    };
    products: ProductItem[];
    categories: CategoryItem[];
    brands: BrandItem[];
    price_lists: PriceListItem[];
    units: UnitItem[];
    stats: {
        total_products: number;
        active_products: number;
        total_categories: number;
        active_categories: number;
        total_brands: number;
        active_brands: number;
        total_price_lists: number;
        active_price_lists: number;
        total_units: number;
        active_units: number;
    };
    filters: {
        search: string;
        status: string;
        category_id: number | null;
        brand_id: number | null;
    };
    can: {
        manage_products: boolean;
        manage_categories: boolean;
        manage_brands: boolean;
        manage_prices: boolean;
        manage_units: boolean;
    };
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
    const [searchQuery, setSearchQuery] = useState(filters.search || '');
    const [statusFilter, setStatusFilter] = useState(filters.status || 'all');
    const [categoryFilter, setCategoryFilter] = useState<string>(
        filters.category_id ? String(filters.category_id) : 'all',
    );
    const [brandFilter, setBrandFilter] = useState<string>(
        filters.brand_id ? String(filters.brand_id) : 'all',
    );

    // Dialog States
    const [productModalOpen, setProductModalOpen] = useState(false);
    const [editingProduct, setEditingProduct] = useState<ProductItem | null>(
        null,
    );

    const [categoryModalOpen, setCategoryModalOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(
        null,
    );

    const [brandModalOpen, setBrandModalOpen] = useState(false);
    const [editingBrand, setEditingBrand] = useState<BrandItem | null>(null);

    const [priceListModalOpen, setPriceListModalOpen] = useState(false);
    const [editingPriceList, setEditingPriceList] =
        useState<PriceListItem | null>(null);

    const [unitModalOpen, setUnitModalOpen] = useState(false);
    const [editingUnit, setEditingUnit] = useState<UnitItem | null>(null);

    // Dynamic price tier list for product modal
    const [productPricesState, setProductPricesState] = useState<
        Array<{
            price_list_id: number;
            min_quantity: number;
            unit_price: number;
        }>
    >([]);

    const [productModalTab, setProductModalTab] = useState<
        'general' | 'prices' | 'presentations' | 'attributes' | 'media'
    >('general');
    const [productPresentationsState, setProductPresentationsState] = useState<
        ProductPresentationItem[]
    >([]);
    const [productAttributesState, setProductAttributesState] = useState<
        Array<{ key: string; value: string }>
    >([]);
    const [uploadingImage, setUploadingImage] = useState(false);

    // Forms
    const productForm = useForm({
        sku: '',
        name: '',
        item_type: 'standard' as 'standard' | 'service',
        tax_classification: 'taxable_18' as
            | 'taxable_18'
            | 'exempt'
            | 'unaffected',
        price_includes_tax: true,
        cost_price: '' as string | number,
        description: '',
        barcode: '',
        category_id: '',
        brand_id: '',
        unit_of_measure_id: '',
        is_active: true,
    });

    const categoryForm = useForm({
        name: '',
        description: '',
        parent_id: '',
        sort_order: 0,
        is_active: true,
    });

    const brandForm = useForm({
        name: '',
        slug: '',
        description: '',
        website: '',
        is_active: true,
    });

    const priceListForm = useForm({
        name: '',
        code: '',
        currency_code: 'PEN',
        description: '',
        is_default: false,
        is_active: true,
    });

    const unitForm = useForm({
        code: '',
        name: '',
        allows_decimal: false,
        is_active: true,
    });

    // Filtering handler
    const applyFilters = (
        newSearch?: string,
        newStatus?: string,
        newCategory?: string,
        newBrand?: string,
    ) => {
        const s = newSearch !== undefined ? newSearch : searchQuery;
        const st = newStatus !== undefined ? newStatus : statusFilter;
        const cat = newCategory !== undefined ? newCategory : categoryFilter;
        const br = newBrand !== undefined ? newBrand : brandFilter;

        router.get(
            `/app/${company.slug}/catalog`,
            {
                search: s || undefined,
                status: st !== 'all' ? st : undefined,
                category_id: cat !== 'all' ? cat : undefined,
                brand_id: br !== 'all' ? br : undefined,
            },
            {
                preserveState: true,
                preserveScroll: true,
            },
        );
    };

    // Open Product Modal
    const defaultList = useMemo(
        () => price_lists.find((p) => p.is_default) || price_lists[0],
        [price_lists],
    );

    const openCreateProduct = () => {
        setEditingProduct(null);
        setProductModalTab('general');
        setProductPresentationsState([]);
        setProductAttributesState([]);
        productForm.setData({
            sku: '',
            name: '',
            item_type: 'standard',
            tax_classification: 'taxable_18',
            price_includes_tax: true,
            cost_price: '',
            description: '',
            barcode: '',
            category_id: '',
            brand_id: '',
            unit_of_measure_id: units.find((u) => u.is_active)?.id
                ? String(units.find((u) => u.is_active)!.id)
                : '',
            is_active: true,
        });

        // Initialize with default price list base tier
        if (defaultList) {
            setProductPricesState([
                {
                    price_list_id: defaultList.id,
                    min_quantity: 1,
                    unit_price: 0,
                },
            ]);
        } else {
            setProductPricesState([]);
        }

        productForm.clearErrors();
        setProductModalOpen(true);
    };

    const openEditProduct = (prod: ProductItem) => {
        setEditingProduct(prod);
        setProductModalTab('general');
        setProductPresentationsState(prod.presentations || []);
        setProductAttributesState(
            prod.attributes
                ? Object.entries(prod.attributes).map(([key, value]) => ({
                      key,
                      value:
                          typeof value === 'object'
                              ? JSON.stringify(value)
                              : String(value),
                  }))
                : [],
        );
        productForm.setData({
            sku: prod.sku,
            name: prod.name,
            item_type: prod.item_type || 'standard',
            tax_classification: prod.tax_classification || 'taxable_18',
            price_includes_tax: prod.price_includes_tax ?? true,
            cost_price: prod.cost_price !== null ? prod.cost_price : '',
            description: prod.description || '',
            barcode: prod.barcode || '',
            category_id: prod.category_id ? String(prod.category_id) : '',
            brand_id: prod.brand_id ? String(prod.brand_id) : '',
            unit_of_measure_id: String(prod.unit_of_measure_id),
            is_active: prod.is_active,
        });

        // Load existing prices
        if (prod.prices && prod.prices.length > 0) {
            setProductPricesState(
                prod.prices.map((pr) => ({
                    price_list_id: pr.price_list_id,
                    min_quantity: pr.min_quantity,
                    unit_price: pr.unit_price,
                })),
            );
        } else if (defaultList) {
            setProductPricesState([
                {
                    price_list_id: defaultList.id,
                    min_quantity: 1,
                    unit_price: 0,
                },
            ]);
        } else {
            setProductPricesState([]);
        }

        productForm.clearErrors();
        setProductModalOpen(true);
    };

    const addPriceTier = () => {
        const targetListId = defaultList ? defaultList.id : price_lists[0]?.id;
        if (!targetListId) return;
        setProductPricesState((prev) => [
            ...prev,
            { price_list_id: targetListId, min_quantity: 1, unit_price: 0 },
        ]);
    };

    const removePriceTier = (index: number) => {
        setProductPricesState((prev) => prev.filter((_, i) => i !== index));
    };

    const updatePriceTier = (
        index: number,
        field: 'price_list_id' | 'min_quantity' | 'unit_price',
        value: number,
    ) => {
        setProductPricesState((prev) =>
            prev.map((item, i) =>
                i === index ? { ...item, [field]: value } : item,
            ),
        );
    };

    // Presentation Helpers
    const addPresentation = () => {
        const defaultUnitId =
            units.find((u) => u.is_active)?.id || units[0]?.id;
        if (!defaultUnitId) return;
        setProductPresentationsState((prev) => [
            ...prev,
            {
                name: '',
                unit_of_measure_id: defaultUnitId,
                conversion_factor: 1,
                barcode: '',
                unit_price: null,
                is_active: true,
            },
        ]);
    };

    const removePresentation = (index: number) => {
        setProductPresentationsState((prev) =>
            prev.filter((_, i) => i !== index),
        );
    };

    const updatePresentation = (
        index: number,
        field: keyof ProductPresentationItem,
        value: any,
    ) => {
        setProductPresentationsState((prev) =>
            prev.map((item, i) =>
                i === index ? { ...item, [field]: value } : item,
            ),
        );
    };

    // Attribute Helpers
    const addAttribute = () => {
        setProductAttributesState((prev) => [...prev, { key: '', value: '' }]);
    };

    const removeAttribute = (index: number) => {
        setProductAttributesState((prev) => prev.filter((_, i) => i !== index));
    };

    const updateAttribute = (
        index: number,
        field: 'key' | 'value',
        value: string,
    ) => {
        setProductAttributesState((prev) =>
            prev.map((item, i) =>
                i === index ? { ...item, [field]: value } : item,
            ),
        );
    };

    // Media Handlers
    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!editingProduct || !e.target.files || e.target.files.length === 0)
            return;
        const file = e.target.files[0];
        const formData = new FormData();
        formData.append('image', file);
        formData.append('alt_text', editingProduct.name);

        setUploadingImage(true);
        router.post(
            `/app/${company.slug}/catalog/products/${editingProduct.id}/images`,
            formData,
            {
                preserveScroll: true,
                onSuccess: () => {
                    setUploadingImage(false);
                    if (e.target) e.target.value = '';
                },
                onError: () => setUploadingImage(false),
            },
        );
    };

    const handleSetPrimaryImage = (imageId: number) => {
        if (!editingProduct) return;
        router.post(
            `/app/${company.slug}/catalog/products/${editingProduct.id}/images/${imageId}/primary`,
            {},
            { preserveScroll: true },
        );
    };

    const handleDeleteImage = (imageId: number) => {
        if (!editingProduct) return;
        if (!confirm('¿Está seguro de eliminar esta imagen?')) return;
        router.delete(
            `/app/${company.slug}/catalog/products/${editingProduct.id}/images/${imageId}`,
            { preserveScroll: true },
        );
    };

    // Submit Product
    const submitProduct: FormEventHandler = (e) => {
        e.preventDefault();

        const attributesObject = productAttributesState.reduce(
            (acc, curr) => {
                const k = curr.key.trim();
                if (k) {
                    acc[k] = curr.value.trim();
                }
                return acc;
            },
            {} as Record<string, string>,
        );

        const payload = {
            sku: productForm.data.sku,
            name: productForm.data.name,
            item_type: productForm.data.item_type,
            tax_classification: productForm.data.tax_classification,
            price_includes_tax: productForm.data.price_includes_tax,
            cost_price:
                productForm.data.cost_price !== ''
                    ? Number(productForm.data.cost_price)
                    : null,
            description: productForm.data.description || null,
            barcode: productForm.data.barcode || null,
            category_id: productForm.data.category_id
                ? Number(productForm.data.category_id)
                : null,
            brand_id: productForm.data.brand_id
                ? Number(productForm.data.brand_id)
                : null,
            unit_of_measure_id: Number(productForm.data.unit_of_measure_id),
            is_active: productForm.data.is_active,
            prices: productPricesState,
            presentations: productPresentationsState,
            attributes: attributesObject,
        };

        productForm.transform(() => payload);

        if (editingProduct) {
            productForm.put(
                `/app/${company.slug}/catalog/products/${editingProduct.id}`,
                {
                    onSuccess: () => setProductModalOpen(false),
                },
            );
        } else {
            productForm.post(`/app/${company.slug}/catalog/products`, {
                onSuccess: () => setProductModalOpen(false),
            });
        }
    };

    // Explicit Status Updates (Idempotent)
    const setProductStatus = (prod: ProductItem, targetStatus: boolean) => {
        router.patch(
            `/app/${company.slug}/catalog/products/${prod.id}/status`,
            { is_active: targetStatus },
            { preserveScroll: true },
        );
    };

    const deleteProduct = (prod: ProductItem) => {
        if (
            confirm(
                `¿Está seguro de eliminar el producto "${prod.name}" (${prod.sku})?`,
            )
        ) {
            router.delete(`/app/${company.slug}/catalog/products/${prod.id}`, {
                preserveScroll: true,
            });
        }
    };

    // Category Modal Handlers
    const openCreateCategory = () => {
        setEditingCategory(null);
        categoryForm.setData({
            name: '',
            description: '',
            parent_id: '',
            sort_order: 0,
            is_active: true,
        });
        categoryForm.clearErrors();
        setCategoryModalOpen(true);
    };

    const openEditCategory = (cat: CategoryItem) => {
        setEditingCategory(cat);
        categoryForm.setData({
            name: cat.name,
            description: cat.description || '',
            parent_id: cat.parent_id ? String(cat.parent_id) : '',
            sort_order: cat.sort_order ?? 0,
            is_active: cat.is_active,
        });
        categoryForm.clearErrors();
        setCategoryModalOpen(true);
    };

    const submitCategory: FormEventHandler = (e) => {
        e.preventDefault();
        const payload = {
            name: categoryForm.data.name,
            description: categoryForm.data.description || null,
            parent_id: categoryForm.data.parent_id
                ? Number(categoryForm.data.parent_id)
                : null,
            sort_order: Number(categoryForm.data.sort_order) || 0,
            is_active: categoryForm.data.is_active,
        };

        categoryForm.transform(() => payload);

        if (editingCategory) {
            categoryForm.put(
                `/app/${company.slug}/catalog/categories/${editingCategory.id}`,
                {
                    onSuccess: () => setCategoryModalOpen(false),
                },
            );
        } else {
            categoryForm.post(`/app/${company.slug}/catalog/categories`, {
                onSuccess: () => setCategoryModalOpen(false),
            });
        }
    };

    const setCategoryStatus = (cat: CategoryItem, targetStatus: boolean) => {
        router.patch(
            `/app/${company.slug}/catalog/categories/${cat.id}/status`,
            { is_active: targetStatus },
            { preserveScroll: true },
        );
    };

    const deleteCategory = (cat: CategoryItem) => {
        if (
            confirm(
                `¿Está seguro de eliminar la categoría "${cat.name}"? Esta acción es irreversible.`,
            )
        ) {
            router.delete(`/app/${company.slug}/catalog/categories/${cat.id}`, {
                preserveScroll: true,
            });
        }
    };

    // Brand Modal Handlers
    const openCreateBrand = () => {
        setEditingBrand(null);
        brandForm.setData({
            name: '',
            slug: '',
            description: '',
            website: '',
            is_active: true,
        });
        brandForm.clearErrors();
        setBrandModalOpen(true);
    };

    const openEditBrand = (brand: BrandItem) => {
        setEditingBrand(brand);
        brandForm.setData({
            name: brand.name,
            slug: brand.slug,
            description: brand.description || '',
            website: brand.website || '',
            is_active: brand.is_active,
        });
        brandForm.clearErrors();
        setBrandModalOpen(true);
    };

    const submitBrand: FormEventHandler = (e) => {
        e.preventDefault();
        const payload = {
            name: brandForm.data.name,
            slug: brandForm.data.slug || null,
            description: brandForm.data.description || null,
            website: brandForm.data.website || null,
            is_active: brandForm.data.is_active,
        };

        brandForm.transform(() => payload);

        if (editingBrand) {
            brandForm.put(
                `/app/${company.slug}/catalog/brands/${editingBrand.id}`,
                {
                    onSuccess: () => setBrandModalOpen(false),
                },
            );
        } else {
            brandForm.post(`/app/${company.slug}/catalog/brands`, {
                onSuccess: () => setBrandModalOpen(false),
            });
        }
    };

    const setBrandStatus = (brand: BrandItem, targetStatus: boolean) => {
        router.patch(
            `/app/${company.slug}/catalog/brands/${brand.id}/status`,
            { is_active: targetStatus },
            { preserveScroll: true },
        );
    };

    const deleteBrand = (brand: BrandItem) => {
        if (
            confirm(
                `¿Está seguro de eliminar la marca "${brand.name}"? Esta acción es irreversible.`,
            )
        ) {
            router.delete(`/app/${company.slug}/catalog/brands/${brand.id}`, {
                preserveScroll: true,
            });
        }
    };

    // Price List Modal Handlers
    const openCreatePriceList = () => {
        setEditingPriceList(null);
        priceListForm.setData({
            name: '',
            code: '',
            currency_code: 'PEN',
            description: '',
            is_default: price_lists.length === 0,
            is_active: true,
        });
        priceListForm.clearErrors();
        setPriceListModalOpen(true);
    };

    const openEditPriceList = (pl: PriceListItem) => {
        setEditingPriceList(pl);
        priceListForm.setData({
            name: pl.name,
            code: pl.code,
            currency_code: pl.currency_code,
            description: pl.description || '',
            is_default: pl.is_default,
            is_active: pl.is_active,
        });
        priceListForm.clearErrors();
        setPriceListModalOpen(true);
    };

    const submitPriceList: FormEventHandler = (e) => {
        e.preventDefault();
        if (editingPriceList) {
            priceListForm.put(
                `/app/${company.slug}/catalog/price-lists/${editingPriceList.id}`,
                {
                    onSuccess: () => setPriceListModalOpen(false),
                },
            );
        } else {
            priceListForm.post(`/app/${company.slug}/catalog/price-lists`, {
                onSuccess: () => setPriceListModalOpen(false),
            });
        }
    };

    const setPriceListStatus = (pl: PriceListItem, targetStatus: boolean) => {
        router.patch(
            `/app/${company.slug}/catalog/price-lists/${pl.id}/status`,
            { is_active: targetStatus },
            { preserveScroll: true },
        );
    };

    const setDefaultPriceList = (pl: PriceListItem) => {
        router.post(
            `/app/${company.slug}/catalog/price-lists/${pl.id}/default`,
            {},
            { preserveScroll: true },
        );
    };

    const deletePriceList = (pl: PriceListItem) => {
        if (
            confirm(
                `¿Está seguro de eliminar la lista de precios "${pl.name}"?`,
            )
        ) {
            router.delete(`/app/${company.slug}/catalog/price-lists/${pl.id}`, {
                preserveScroll: true,
            });
        }
    };

    // Unit Modal Handlers
    const openCreateUnit = () => {
        setEditingUnit(null);
        unitForm.setData({
            code: '',
            name: '',
            allows_decimal: false,
            is_active: true,
        });
        unitForm.clearErrors();
        setUnitModalOpen(true);
    };

    const openEditUnit = (u: UnitItem) => {
        setEditingUnit(u);
        unitForm.setData({
            code: u.code,
            name: u.name,
            allows_decimal: u.allows_decimal,
            is_active: u.is_active,
        });
        unitForm.clearErrors();
        setUnitModalOpen(true);
    };

    const submitUnit: FormEventHandler = (e) => {
        e.preventDefault();
        if (editingUnit) {
            unitForm.put(
                `/app/${company.slug}/catalog/units/${editingUnit.id}`,
                {
                    onSuccess: () => setUnitModalOpen(false),
                },
            );
        } else {
            unitForm.post(`/app/${company.slug}/catalog/units`, {
                onSuccess: () => setUnitModalOpen(false),
            });
        }
    };

    const setUnitStatus = (u: UnitItem, targetStatus: boolean) => {
        router.patch(
            `/app/${company.slug}/catalog/units/${u.id}/status`,
            { is_active: targetStatus },
            { preserveScroll: true },
        );
    };

    // Inactive references computation for Product Edit modal
    const selectableCategories = useMemo(() => {
        return categories.filter((c) => {
            if (c.is_active) return true;
            return editingProduct && editingProduct.category_id === c.id;
        });
    }, [categories, editingProduct]);

    const selectableBrands = useMemo(() => {
        return brands.filter((b) => {
            if (b.is_active) return true;
            return editingProduct && editingProduct.brand_id === b.id;
        });
    }, [brands, editingProduct]);

    const selectableUnits = useMemo(() => {
        return units.filter((u) => {
            if (u.is_active) return true;
            return editingProduct && editingProduct.unit_of_measure_id === u.id;
        });
    }, [units, editingProduct]);

    // Eligible parents for category modal (exclude self)
    const eligibleParentCategories = useMemo(() => {
        if (!editingCategory) return categories;
        return categories.filter((c) => c.id !== editingCategory.id);
    }, [categories, editingCategory]);

    const hasCurrentInactiveCategory =
        editingProduct &&
        editingProduct.category &&
        !editingProduct.category.is_active &&
        Number(productForm.data.category_id) === editingProduct.category_id;

    const hasCurrentInactiveBrand =
        editingProduct &&
        editingProduct.brand &&
        !editingProduct.brand.is_active &&
        Number(productForm.data.brand_id) === editingProduct.brand_id;

    const hasCurrentInactiveUnit =
        editingProduct &&
        editingProduct.unit_of_measure &&
        !editingProduct.unit_of_measure.is_active &&
        Number(productForm.data.unit_of_measure_id) ===
            editingProduct.unit_of_measure_id;

    return (
        <>
            <Head title={`Catálogo de Productos - ${company.legal_name}`} />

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
                                    Catálogo Comercial
                                </h1>
                                <Badge
                                    variant="outline"
                                    className="font-mono text-xs"
                                >
                                    Gestión Comercial
                                </Badge>
                                {is_read_only && (
                                    <Badge
                                        variant="destructive"
                                        className="text-xs"
                                    >
                                        Solo Lectura
                                    </Badge>
                                )}
                            </div>
                            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                                <Building2 className="h-3.5 w-3.5" />
                                {company.legal_name} • {company.slug}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        {activeTab === 'products' &&
                            can.manage_products &&
                            !is_read_only && (
                                <Button
                                    onClick={openCreateProduct}
                                    className="gap-1.5"
                                >
                                    <Plus className="h-4 w-4" />
                                    Nuevo Producto
                                </Button>
                            )}
                        {activeTab === 'categories' &&
                            can.manage_categories &&
                            !is_read_only && (
                                <Button
                                    onClick={openCreateCategory}
                                    className="gap-1.5"
                                >
                                    <Plus className="h-4 w-4" />
                                    Nueva Categoría
                                </Button>
                            )}
                        {activeTab === 'brands' &&
                            can.manage_brands &&
                            !is_read_only && (
                                <Button
                                    onClick={openCreateBrand}
                                    className="gap-1.5"
                                >
                                    <Plus className="h-4 w-4" />
                                    Nueva Marca
                                </Button>
                            )}
                        {activeTab === 'price-lists' &&
                            can.manage_prices &&
                            !is_read_only && (
                                <Button
                                    onClick={openCreatePriceList}
                                    className="gap-1.5"
                                >
                                    <Plus className="h-4 w-4" />
                                    Nueva Lista
                                </Button>
                            )}
                        {activeTab === 'units' &&
                            can.manage_units &&
                            !is_read_only && (
                                <Button
                                    onClick={openCreateUnit}
                                    className="gap-1.5"
                                >
                                    <Plus className="h-4 w-4" />
                                    Nueva Unidad
                                </Button>
                            )}
                    </div>
                </div>

                {/* Read Only Notice Banner */}
                {is_read_only && (
                    <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-amber-900 dark:text-amber-200">
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                        <div className="text-sm">
                            <p className="font-semibold">
                                Modo de Solo Lectura Activo
                            </p>
                            <p>
                                La empresa se encuentra en período de gracia o
                                con licencia restringida. Las operaciones de
                                creación, edición o cambio de estado de catálogo
                                están deshabilitadas.
                            </p>
                        </div>
                    </div>
                )}

                {/* KPI Stat Cards (5 columns) */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                    <Card
                        className={`cursor-pointer transition-all ${
                            activeTab === 'products'
                                ? 'border-primary ring-2 ring-primary'
                                : 'hover:border-primary/50'
                        }`}
                        onClick={() => setActiveTab('products')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium">
                                Productos
                            </CardTitle>
                            <Package className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {stats.total_products}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                <span className="font-medium text-emerald-600">
                                    {stats.active_products} activos
                                </span>{' '}
                                • {stats.total_products - stats.active_products}{' '}
                                inactivos
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className={`cursor-pointer transition-all ${
                            activeTab === 'categories'
                                ? 'border-primary ring-2 ring-primary'
                                : 'hover:border-primary/50'
                        }`}
                        onClick={() => setActiveTab('categories')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium">
                                Categorías
                            </CardTitle>
                            <FolderTree className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {stats.total_categories}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                <span className="font-medium text-emerald-600">
                                    {stats.active_categories} activas
                                </span>{' '}
                                •{' '}
                                {stats.total_categories -
                                    stats.active_categories}{' '}
                                inactivas
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className={`cursor-pointer transition-all ${
                            activeTab === 'brands'
                                ? 'border-primary ring-2 ring-primary'
                                : 'hover:border-primary/50'
                        }`}
                        onClick={() => setActiveTab('brands')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium">
                                Marcas
                            </CardTitle>
                            <Tag className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {stats.total_brands}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                <span className="font-medium text-emerald-600">
                                    {stats.active_brands} activas
                                </span>{' '}
                                • {stats.total_brands - stats.active_brands}{' '}
                                inactivas
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className={`cursor-pointer transition-all ${
                            activeTab === 'price-lists'
                                ? 'border-primary ring-2 ring-primary'
                                : 'hover:border-primary/50'
                        }`}
                        onClick={() => setActiveTab('price-lists')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium">
                                Listas de Precios
                            </CardTitle>
                            <Coins className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {stats.total_price_lists}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                <span className="font-medium text-emerald-600">
                                    {stats.active_price_lists} activas
                                </span>{' '}
                                •{' '}
                                {stats.total_price_lists -
                                    stats.active_price_lists}{' '}
                                inactivas
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className={`cursor-pointer transition-all ${
                            activeTab === 'units'
                                ? 'border-primary ring-2 ring-primary'
                                : 'hover:border-primary/50'
                        }`}
                        onClick={() => setActiveTab('units')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-sm font-medium">
                                Unidades de Medida
                            </CardTitle>
                            <Scale className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">
                                {stats.total_units}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                <span className="font-medium text-emerald-600">
                                    {stats.active_units} activas
                                </span>{' '}
                                • {stats.total_units - stats.active_units}{' '}
                                inactivas
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Tab Navigation */}
                <div className="flex border-b border-border">
                    <button
                        onClick={() => setActiveTab('products')}
                        className={`flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
                            activeTab === 'products'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        <Package className="h-4 w-4" />
                        Productos ({products.length})
                    </button>
                    <button
                        onClick={() => setActiveTab('categories')}
                        className={`flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
                            activeTab === 'categories'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        <FolderTree className="h-4 w-4" />
                        Categorías ({categories.length})
                    </button>
                    <button
                        onClick={() => setActiveTab('brands')}
                        className={`flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
                            activeTab === 'brands'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        <Tag className="h-4 w-4" />
                        Marcas ({brands.length})
                    </button>
                    <button
                        onClick={() => setActiveTab('price-lists')}
                        className={`flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
                            activeTab === 'price-lists'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        <Coins className="h-4 w-4" />
                        Listas de Precios ({price_lists.length})
                    </button>
                    <button
                        onClick={() => setActiveTab('units')}
                        className={`flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
                            activeTab === 'units'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        <Scale className="h-4 w-4" />
                        Unidades ({units.length})
                    </button>
                </div>

                {/* TAB CONTENT: PRODUCTS */}
                {activeTab === 'products' && (
                    <div className="space-y-4">
                        {/* Filters Bar */}
                        <div className="flex flex-col gap-3 sm:flex-row">
                            <div className="relative flex-1">
                                <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Buscar por SKU, nombre o código de barras..."
                                    value={searchQuery}
                                    onChange={(e) =>
                                        setSearchQuery(e.target.value)
                                    }
                                    onKeyDown={(e) =>
                                        e.key === 'Enter' &&
                                        applyFilters(searchQuery)
                                    }
                                    className="pl-9"
                                />
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <select
                                    value={statusFilter}
                                    onChange={(e) => {
                                        setStatusFilter(e.target.value);
                                        applyFilters(undefined, e.target.value);
                                    }}
                                    className="rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus:ring-1 focus:ring-ring focus:outline-hidden"
                                >
                                    <option value="all">
                                        Todos los estados
                                    </option>
                                    <option value="active">Solo activos</option>
                                    <option value="inactive">
                                        Solo inactivos
                                    </option>
                                </select>

                                <select
                                    value={categoryFilter}
                                    onChange={(e) => {
                                        setCategoryFilter(e.target.value);
                                        applyFilters(
                                            undefined,
                                            undefined,
                                            e.target.value,
                                        );
                                    }}
                                    className="rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus:ring-1 focus:ring-ring focus:outline-hidden"
                                >
                                    <option value="all">
                                        Todas las categorías
                                    </option>
                                    {categories.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.full_path || c.name}{' '}
                                            {!c.is_active ? '(Inactiva)' : ''}
                                        </option>
                                    ))}
                                </select>

                                <select
                                    value={brandFilter}
                                    onChange={(e) => {
                                        setBrandFilter(e.target.value);
                                        applyFilters(
                                            undefined,
                                            undefined,
                                            undefined,
                                            e.target.value,
                                        );
                                    }}
                                    className="rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus:ring-1 focus:ring-ring focus:outline-hidden"
                                >
                                    <option value="all">
                                        Todas las marcas
                                    </option>
                                    {brands.map((b) => (
                                        <option key={b.id} value={b.id}>
                                            {b.name}{' '}
                                            {!b.is_active ? '(Inactiva)' : ''}
                                        </option>
                                    ))}
                                </select>

                                <Button
                                    variant="secondary"
                                    onClick={() => applyFilters()}
                                >
                                    Filtrar
                                </Button>
                            </div>
                        </div>

                        {/* Products Table */}
                        <div className="rounded-md border bg-card">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                                        <tr>
                                            <th className="p-3 font-semibold">
                                                SKU
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Nombre & Marca
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Tipo / SUNAT
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Categoría
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Precio Base
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Unidad
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Estado
                                            </th>
                                            <th className="p-3 text-right font-semibold">
                                                Acciones
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {products.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={8}
                                                    className="p-8 text-center text-muted-foreground"
                                                >
                                                    No se encontraron productos
                                                    con los filtros aplicados.
                                                </td>
                                            </tr>
                                        ) : (
                                            products.map((p) => (
                                                <tr
                                                    key={p.id}
                                                    className="transition-colors hover:bg-muted/30"
                                                >
                                                    <td className="p-3 font-mono font-medium text-foreground">
                                                        {p.sku}
                                                    </td>
                                                    <td className="p-3">
                                                        <div className="flex items-center gap-3">
                                                            {p.primary_image_url ? (
                                                                <img
                                                                    src={
                                                                        p.primary_image_url
                                                                    }
                                                                    alt={p.name}
                                                                    className="h-10 w-10 shrink-0 rounded-md border bg-muted object-cover"
                                                                />
                                                            ) : (
                                                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-muted/60 text-muted-foreground/60">
                                                                    <Package className="h-5 w-5" />
                                                                </div>
                                                            )}
                                                            <div className="min-w-0 flex-1">
                                                                <div className="font-medium text-foreground">
                                                                    {p.name}
                                                                </div>
                                                                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                                                                    {p.brand ? (
                                                                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                                                            <Tag className="h-3 w-3" />
                                                                            {
                                                                                p
                                                                                    .brand
                                                                                    .name
                                                                            }
                                                                        </span>
                                                                    ) : (
                                                                        <span className="text-xs text-muted-foreground italic">
                                                                            Sin
                                                                            marca
                                                                        </span>
                                                                    )}
                                                                    {p.barcode && (
                                                                        <span className="font-mono text-[11px] text-muted-foreground">
                                                                            •{' '}
                                                                            {
                                                                                p.barcode
                                                                            }
                                                                        </span>
                                                                    )}
                                                                    {p.presentations &&
                                                                        p
                                                                            .presentations
                                                                            .length >
                                                                            0 && (
                                                                            <span className="inline-flex items-center gap-1 rounded bg-secondary/60 px-1.5 py-0.5 text-[10px] font-medium text-secondary-foreground">
                                                                                <Layers className="h-3 w-3 text-primary" />
                                                                                {
                                                                                    p
                                                                                        .presentations
                                                                                        .length
                                                                                }{' '}
                                                                                {p
                                                                                    .presentations
                                                                                    .length ===
                                                                                1
                                                                                    ? 'presentación'
                                                                                    : 'presentaciones'}
                                                                            </span>
                                                                        )}
                                                                    {p.attributes &&
                                                                        Object.keys(
                                                                            p.attributes,
                                                                        )
                                                                            .length >
                                                                            0 && (
                                                                            <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                                                                <Sparkles className="h-3 w-3 text-amber-500" />
                                                                                {Object.entries(
                                                                                    p.attributes,
                                                                                )
                                                                                    .slice(
                                                                                        0,
                                                                                        2,
                                                                                    )
                                                                                    .map(
                                                                                        ([
                                                                                            k,
                                                                                            v,
                                                                                        ]) =>
                                                                                            `${k}: ${v}`,
                                                                                    )
                                                                                    .join(
                                                                                        ' | ',
                                                                                    )}
                                                                                {Object.keys(
                                                                                    p.attributes,
                                                                                )
                                                                                    .length >
                                                                                    2 &&
                                                                                    '...'}
                                                                            </span>
                                                                        )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="p-3">
                                                        <div className="flex flex-col gap-1">
                                                            <div className="flex items-center gap-1.5">
                                                                <Badge
                                                                    variant={
                                                                        p.item_type ===
                                                                        'service'
                                                                            ? 'secondary'
                                                                            : 'outline'
                                                                    }
                                                                    className="text-[11px]"
                                                                >
                                                                    {p.item_type ===
                                                                    'service'
                                                                        ? 'Servicio'
                                                                        : 'Producto'}
                                                                </Badge>
                                                                <Badge
                                                                    variant="outline"
                                                                    className={`text-[10px] ${
                                                                        p.tax_classification ===
                                                                        'taxable_18'
                                                                            ? 'border-emerald-500/40 text-emerald-700'
                                                                            : 'border-blue-500/40 text-blue-700'
                                                                    }`}
                                                                >
                                                                    {p.tax_classification ===
                                                                    'taxable_18'
                                                                        ? 'IGV 18%'
                                                                        : p.tax_classification ===
                                                                            'exempt'
                                                                          ? 'Exonerado'
                                                                          : 'Inafecto'}
                                                                </Badge>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="p-3">
                                                        {p.category ? (
                                                            <div className="flex flex-col">
                                                                <span className="text-xs font-medium">
                                                                    {p.category
                                                                        .full_path ||
                                                                        p
                                                                            .category
                                                                            .name}
                                                                </span>
                                                                {!p.category
                                                                    .is_active && (
                                                                    <span className="text-[10px] text-amber-600">
                                                                        (Inactiva)
                                                                    </span>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-xs text-muted-foreground italic">
                                                                Sin categoría
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-3 font-mono text-sm">
                                                        {p.default_price !==
                                                        null ? (
                                                            <div>
                                                                <span className="font-semibold text-foreground">
                                                                    {defaultList?.currency_code ||
                                                                        'PEN'}{' '}
                                                                    {Number(
                                                                        p.default_price,
                                                                    ).toFixed(
                                                                        2,
                                                                    )}
                                                                </span>
                                                                <span className="block text-[10px] text-muted-foreground">
                                                                    {p.price_includes_tax
                                                                        ? 'Inc. IGV'
                                                                        : '+ IGV'}
                                                                    {p.prices &&
                                                                        p.prices
                                                                            .length >
                                                                            1 && (
                                                                            <span>
                                                                                {' '}
                                                                                •{' '}
                                                                                {
                                                                                    p
                                                                                        .prices
                                                                                        .length
                                                                                }{' '}
                                                                                escalas
                                                                            </span>
                                                                        )}
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-xs text-muted-foreground italic">
                                                                Sin precio
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-3 font-mono text-xs">
                                                        {p.unit_of_measure.code}
                                                    </td>
                                                    <td className="p-3">
                                                        {p.is_active ? (
                                                            <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20">
                                                                Activo
                                                            </Badge>
                                                        ) : (
                                                            <Badge
                                                                variant="secondary"
                                                                className="text-muted-foreground"
                                                            >
                                                                Inactivo
                                                            </Badge>
                                                        )}
                                                    </td>
                                                    <td className="p-3 text-right">
                                                        <div className="flex items-center justify-end gap-1">
                                                            {can.manage_products &&
                                                                !is_read_only && (
                                                                    <>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            onClick={() =>
                                                                                openEditProduct(
                                                                                    p,
                                                                                )
                                                                            }
                                                                            className="h-8 px-2"
                                                                        >
                                                                            <Edit2 className="mr-1 h-3.5 w-3.5" />
                                                                            Editar
                                                                        </Button>

                                                                        {p.is_active ? (
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="sm"
                                                                                onClick={() =>
                                                                                    setProductStatus(
                                                                                        p,
                                                                                        false,
                                                                                    )
                                                                                }
                                                                                className="h-8 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30"
                                                                                title="Desactivar producto"
                                                                            >
                                                                                <X className="mr-1 h-3.5 w-3.5" />
                                                                                Desactivar
                                                                            </Button>
                                                                        ) : (
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="sm"
                                                                                onClick={() =>
                                                                                    setProductStatus(
                                                                                        p,
                                                                                        true,
                                                                                    )
                                                                                }
                                                                                className="h-8 px-2 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/30"
                                                                                title="Activar producto"
                                                                            >
                                                                                <Check className="mr-1 h-3.5 w-3.5" />
                                                                                Activar
                                                                            </Button>
                                                                        )}

                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            onClick={() =>
                                                                                deleteProduct(
                                                                                    p,
                                                                                )
                                                                            }
                                                                            className="h-8 px-2 text-destructive hover:bg-destructive/10"
                                                                            title="Eliminar producto"
                                                                        >
                                                                            <Trash2 className="h-3.5 w-3.5" />
                                                                        </Button>
                                                                    </>
                                                                )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* TAB CONTENT: CATEGORIES (Hierarchical Árbol N-Niveles) */}
                {activeTab === 'categories' && (
                    <div className="space-y-4">
                        <div className="flex items-start gap-3 rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-4 text-indigo-950 dark:text-indigo-200">
                            <FolderTree className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
                            <div className="text-sm">
                                <p className="font-semibold">
                                    Estructura Jerárquica N-Niveles de
                                    Categorías
                                </p>
                                <p>
                                    Permite clasificar los productos en
                                    categorías principales y subcategorías
                                    anidadas (ej. Computación &gt; Componentes
                                    &gt; Procesadores) adaptándose a cualquier
                                    rubro comercial.
                                </p>
                            </div>
                        </div>

                        <div className="rounded-md border bg-card">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                                        <tr>
                                            <th className="p-3 font-semibold">
                                                Nombre & Jerarquía
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Ruta Completa
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Descripción
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Subcategorías
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Productos
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Estado
                                            </th>
                                            <th className="p-3 text-right font-semibold">
                                                Acciones
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {categories.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={7}
                                                    className="p-8 text-center text-muted-foreground"
                                                >
                                                    No hay categorías
                                                    registradas en esta empresa.
                                                </td>
                                            </tr>
                                        ) : (
                                            categories.map((c) => (
                                                <tr
                                                    key={c.id}
                                                    className="transition-colors hover:bg-muted/30"
                                                >
                                                    <td className="p-3">
                                                        <div className="flex items-center gap-2">
                                                            {c.parent ? (
                                                                <GitBranch className="h-4 w-4 shrink-0 text-muted-foreground" />
                                                            ) : (
                                                                <FolderTree className="h-4 w-4 shrink-0 text-primary" />
                                                            )}
                                                            <span className="font-medium text-foreground">
                                                                {c.name}
                                                            </span>
                                                        </div>
                                                        {c.parent && (
                                                            <div className="mt-0.5 text-xs text-muted-foreground">
                                                                Superior:{' '}
                                                                <span className="font-medium text-foreground/80">
                                                                    {
                                                                        c.parent
                                                                            .name
                                                                    }
                                                                </span>
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="p-3 font-mono text-xs text-muted-foreground">
                                                        {c.full_path}
                                                    </td>
                                                    <td className="p-3 text-xs text-muted-foreground">
                                                        {c.description || (
                                                            <span className="italic">
                                                                Sin descripción
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-3 font-mono text-xs">
                                                        {c.children_count ?? 0}{' '}
                                                        subcategoría(s)
                                                    </td>
                                                    <td className="p-3 font-mono text-xs">
                                                        {c.products_count ?? 0}{' '}
                                                        producto(s)
                                                    </td>
                                                    <td className="p-3">
                                                        {c.is_active ? (
                                                            <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20">
                                                                Activa
                                                            </Badge>
                                                        ) : (
                                                            <Badge
                                                                variant="secondary"
                                                                className="text-muted-foreground"
                                                            >
                                                                Inactiva
                                                            </Badge>
                                                        )}
                                                    </td>
                                                    <td className="p-3 text-right">
                                                        <div className="flex items-center justify-end gap-1">
                                                            {can.manage_categories &&
                                                                !is_read_only && (
                                                                    <>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            onClick={() =>
                                                                                openEditCategory(
                                                                                    c,
                                                                                )
                                                                            }
                                                                            className="h-8 px-2"
                                                                        >
                                                                            <Edit2 className="mr-1 h-3.5 w-3.5" />
                                                                            Editar
                                                                        </Button>

                                                                        {c.is_active ? (
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="sm"
                                                                                onClick={() =>
                                                                                    setCategoryStatus(
                                                                                        c,
                                                                                        false,
                                                                                    )
                                                                                }
                                                                                className="h-8 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30"
                                                                                title="Desactivar categoría"
                                                                            >
                                                                                <X className="mr-1 h-3.5 w-3.5" />
                                                                                Desactivar
                                                                            </Button>
                                                                        ) : (
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="sm"
                                                                                onClick={() =>
                                                                                    setCategoryStatus(
                                                                                        c,
                                                                                        true,
                                                                                    )
                                                                                }
                                                                                className="h-8 px-2 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/30"
                                                                                title="Activar categoría"
                                                                            >
                                                                                <Check className="mr-1 h-3.5 w-3.5" />
                                                                                Activar
                                                                            </Button>
                                                                        )}

                                                                        {(c.products_count ??
                                                                            0) ===
                                                                            0 &&
                                                                            (c.children_count ??
                                                                                0) ===
                                                                                0 && (
                                                                                <Button
                                                                                    variant="ghost"
                                                                                    size="sm"
                                                                                    onClick={() =>
                                                                                        deleteCategory(
                                                                                            c,
                                                                                        )
                                                                                    }
                                                                                    className="h-8 px-2 text-destructive hover:bg-destructive/10"
                                                                                    title="Eliminar categoría"
                                                                                >
                                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                                </Button>
                                                                            )}
                                                                    </>
                                                                )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* TAB CONTENT: BRANDS (Marcas Comerciales) */}
                {activeTab === 'brands' && (
                    <div className="space-y-4">
                        <div className="flex items-start gap-3 rounded-lg border border-purple-500/30 bg-purple-500/10 p-4 text-purple-950 dark:text-purple-200">
                            <Tag className="mt-0.5 h-5 w-5 shrink-0 text-purple-600" />
                            <div className="text-sm">
                                <p className="font-semibold">
                                    Catálogo de Marcas y Fabricantes
                                </p>
                                <p>
                                    Gestione las marcas de los productos
                                    comercializados. Las marcas permiten
                                    clasificar los inventarios de forma
                                    transversal entre diferentes rubros
                                    (electrónica, alimentos, herramientas,
                                    etc.).
                                </p>
                            </div>
                        </div>

                        <div className="rounded-md border bg-card">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                                        <tr>
                                            <th className="p-3 font-semibold">
                                                Nombre de Marca
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Slug Identificador
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Sitio Web
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Descripción
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Productos
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Estado
                                            </th>
                                            <th className="p-3 text-right font-semibold">
                                                Acciones
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {brands.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={7}
                                                    className="p-8 text-center text-muted-foreground"
                                                >
                                                    No hay marcas registradas en
                                                    esta empresa.
                                                </td>
                                            </tr>
                                        ) : (
                                            brands.map((b) => (
                                                <tr
                                                    key={b.id}
                                                    className="transition-colors hover:bg-muted/30"
                                                >
                                                    <td className="p-3 font-medium text-foreground">
                                                        {b.name}
                                                    </td>
                                                    <td className="p-3 font-mono text-xs text-muted-foreground">
                                                        {b.slug}
                                                    </td>
                                                    <td className="p-3 text-xs">
                                                        {b.website ? (
                                                            <a
                                                                href={b.website}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center gap-1 text-primary hover:underline"
                                                            >
                                                                {b.website}
                                                                <ExternalLink className="h-3 w-3" />
                                                            </a>
                                                        ) : (
                                                            <span className="text-muted-foreground italic">
                                                                -
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-3 text-xs text-muted-foreground">
                                                        {b.description || (
                                                            <span className="italic">
                                                                Sin descripción
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-3 font-mono text-xs">
                                                        {b.products_count ?? 0}{' '}
                                                        producto(s)
                                                    </td>
                                                    <td className="p-3">
                                                        {b.is_active ? (
                                                            <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20">
                                                                Activa
                                                            </Badge>
                                                        ) : (
                                                            <Badge
                                                                variant="secondary"
                                                                className="text-muted-foreground"
                                                            >
                                                                Inactiva
                                                            </Badge>
                                                        )}
                                                    </td>
                                                    <td className="p-3 text-right">
                                                        <div className="flex items-center justify-end gap-1">
                                                            {can.manage_brands &&
                                                                !is_read_only && (
                                                                    <>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            onClick={() =>
                                                                                openEditBrand(
                                                                                    b,
                                                                                )
                                                                            }
                                                                            className="h-8 px-2"
                                                                        >
                                                                            <Edit2 className="mr-1 h-3.5 w-3.5" />
                                                                            Editar
                                                                        </Button>

                                                                        {b.is_active ? (
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="sm"
                                                                                onClick={() =>
                                                                                    setBrandStatus(
                                                                                        b,
                                                                                        false,
                                                                                    )
                                                                                }
                                                                                className="h-8 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30"
                                                                                title="Desactivar marca"
                                                                            >
                                                                                <X className="mr-1 h-3.5 w-3.5" />
                                                                                Desactivar
                                                                            </Button>
                                                                        ) : (
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="sm"
                                                                                onClick={() =>
                                                                                    setBrandStatus(
                                                                                        b,
                                                                                        true,
                                                                                    )
                                                                                }
                                                                                className="h-8 px-2 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/30"
                                                                                title="Activar marca"
                                                                            >
                                                                                <Check className="mr-1 h-3.5 w-3.5" />
                                                                                Activar
                                                                            </Button>
                                                                        )}

                                                                        {(b.products_count ??
                                                                            0) ===
                                                                            0 && (
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="sm"
                                                                                onClick={() =>
                                                                                    deleteBrand(
                                                                                        b,
                                                                                    )
                                                                                }
                                                                                className="h-8 px-2 text-destructive hover:bg-destructive/10"
                                                                                title="Eliminar marca"
                                                                            >
                                                                                <Trash2 className="h-3.5 w-3.5" />
                                                                            </Button>
                                                                        )}
                                                                    </>
                                                                )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* TAB CONTENT: PRICE LISTS (Motor Económico Multi-Lista) */}
                {activeTab === 'price-lists' && (
                    <div className="space-y-4">
                        <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-amber-950 dark:text-amber-200">
                            <Coins className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                            <div className="text-sm">
                                <p className="font-semibold">
                                    Motor de Listas de Precios y Escalas por
                                    Volumen
                                </p>
                                <p>
                                    Configure listas de precios diferenciadas
                                    por canal comercial (ej. Precio General B2C,
                                    Mayorista, Distribuidores o listas en USD).
                                    Cada lista puede definir precios unitarios y
                                    escalas a partir de cantidades mínimas.
                                </p>
                            </div>
                        </div>

                        <div className="rounded-md border bg-card">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                                        <tr>
                                            <th className="p-3 font-semibold">
                                                Nombre de Lista
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Código
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Moneda
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Predeterminada
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Precios Asignados
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Estado
                                            </th>
                                            <th className="p-3 text-right font-semibold">
                                                Acciones
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {price_lists.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={7}
                                                    className="p-8 text-center text-muted-foreground"
                                                >
                                                    No hay listas de precios
                                                    registradas en esta empresa.
                                                </td>
                                            </tr>
                                        ) : (
                                            price_lists.map((pl) => (
                                                <tr
                                                    key={pl.id}
                                                    className="transition-colors hover:bg-muted/30"
                                                >
                                                    <td className="p-3">
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-medium text-foreground">
                                                                {pl.name}
                                                            </span>
                                                            {pl.is_default && (
                                                                <Badge
                                                                    variant="outline"
                                                                    className="border-amber-500/40 text-amber-700 dark:text-amber-300"
                                                                >
                                                                    <Star className="mr-1 h-3 w-3 fill-amber-500 text-amber-500" />
                                                                    Por Defecto
                                                                </Badge>
                                                            )}
                                                        </div>
                                                        {pl.description && (
                                                            <div className="mt-0.5 text-xs text-muted-foreground">
                                                                {pl.description}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="p-3 font-mono text-xs text-muted-foreground">
                                                        {pl.code}
                                                    </td>
                                                    <td className="p-3 font-mono text-xs font-semibold">
                                                        {pl.currency_code}
                                                    </td>
                                                    <td className="p-3">
                                                        {pl.is_default ? (
                                                            <span className="text-xs font-medium text-emerald-600">
                                                                Sí
                                                            </span>
                                                        ) : (
                                                            <span className="text-xs text-muted-foreground">
                                                                No
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-3 font-mono text-xs">
                                                        {pl.prices_count ?? 0}{' '}
                                                        precio(s)
                                                    </td>
                                                    <td className="p-3">
                                                        {pl.is_active ? (
                                                            <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20">
                                                                Activa
                                                            </Badge>
                                                        ) : (
                                                            <Badge
                                                                variant="secondary"
                                                                className="text-muted-foreground"
                                                            >
                                                                Inactiva
                                                            </Badge>
                                                        )}
                                                    </td>
                                                    <td className="p-3 text-right">
                                                        <div className="flex items-center justify-end gap-1">
                                                            {can.manage_prices &&
                                                                !is_read_only && (
                                                                    <>
                                                                        {!pl.is_default && (
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="sm"
                                                                                onClick={() =>
                                                                                    setDefaultPriceList(
                                                                                        pl,
                                                                                    )
                                                                                }
                                                                                className="h-8 px-2 text-amber-600 hover:bg-amber-50"
                                                                                title="Establecer como lista por defecto"
                                                                            >
                                                                                <Star className="mr-1 h-3.5 w-3.5" />
                                                                                Defecto
                                                                            </Button>
                                                                        )}

                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            onClick={() =>
                                                                                openEditPriceList(
                                                                                    pl,
                                                                                )
                                                                            }
                                                                            className="h-8 px-2"
                                                                        >
                                                                            <Edit2 className="mr-1 h-3.5 w-3.5" />
                                                                            Editar
                                                                        </Button>

                                                                        {!pl.is_default &&
                                                                            (pl.is_active ? (
                                                                                <Button
                                                                                    variant="ghost"
                                                                                    size="sm"
                                                                                    onClick={() =>
                                                                                        setPriceListStatus(
                                                                                            pl,
                                                                                            false,
                                                                                        )
                                                                                    }
                                                                                    className="h-8 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30"
                                                                                    title="Desactivar lista"
                                                                                >
                                                                                    <X className="mr-1 h-3.5 w-3.5" />
                                                                                    Desactivar
                                                                                </Button>
                                                                            ) : (
                                                                                <Button
                                                                                    variant="ghost"
                                                                                    size="sm"
                                                                                    onClick={() =>
                                                                                        setPriceListStatus(
                                                                                            pl,
                                                                                            true,
                                                                                        )
                                                                                    }
                                                                                    className="h-8 px-2 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/30"
                                                                                    title="Activar lista"
                                                                                >
                                                                                    <Check className="mr-1 h-3.5 w-3.5" />
                                                                                    Activar
                                                                                </Button>
                                                                            ))}

                                                                        {!pl.is_default &&
                                                                            (pl.prices_count ??
                                                                                0) ===
                                                                                0 && (
                                                                                <Button
                                                                                    variant="ghost"
                                                                                    size="sm"
                                                                                    onClick={() =>
                                                                                        deletePriceList(
                                                                                            pl,
                                                                                        )
                                                                                    }
                                                                                    className="h-8 px-2 text-destructive hover:bg-destructive/10"
                                                                                    title="Eliminar lista"
                                                                                >
                                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                                </Button>
                                                                            )}
                                                                    </>
                                                                )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* TAB CONTENT: UNITS OF MEASURE */}
                {activeTab === 'units' && (
                    <div className="space-y-4">
                        <div className="flex items-start gap-3 rounded-lg border border-sky-500/30 bg-sky-500/10 p-4 text-sky-950 dark:text-sky-200">
                            <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
                            <div className="text-sm">
                                <p className="font-semibold">
                                    Control Interno de Unidades de Medida
                                </p>
                                <p>
                                    Los códigos de esta entrega son de uso y
                                    administración interna dentro del Sistema de
                                    Gestión Comercial empresarial. No se asumen
                                    equivalencias fiscales automáticas por usar
                                    ejemplos como NIU o KGM. La correspondencia
                                    tributaria y normativa (ej. catálogos SUNAT
                                    Anexo 6 / UBL) se definirá posteriormente en
                                    la fase respectiva.
                                </p>
                            </div>
                        </div>

                        <div className="rounded-md border bg-card">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                                        <tr>
                                            <th className="p-3 font-semibold">
                                                Código Interno
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Nombre
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Permite Decimales
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Productos Asociados
                                            </th>
                                            <th className="p-3 font-semibold">
                                                Estado
                                            </th>
                                            <th className="p-3 text-right font-semibold">
                                                Acciones
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {units.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={6}
                                                    className="p-8 text-center text-muted-foreground"
                                                >
                                                    No hay unidades de medida
                                                    registradas en esta empresa.
                                                </td>
                                            </tr>
                                        ) : (
                                            units.map((u) => (
                                                <tr
                                                    key={u.id}
                                                    className="transition-colors hover:bg-muted/30"
                                                >
                                                    <td className="p-3 font-mono font-medium text-foreground">
                                                        {u.code}
                                                    </td>
                                                    <td className="p-3 font-medium text-foreground">
                                                        {u.name}
                                                    </td>
                                                    <td className="p-3 text-xs">
                                                        {u.allows_decimal ? (
                                                            <Badge
                                                                variant="outline"
                                                                className="border-sky-500/40 text-sky-700"
                                                            >
                                                                Sí
                                                                (Fraccionable)
                                                            </Badge>
                                                        ) : (
                                                            <span className="text-muted-foreground">
                                                                No (Enteros)
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-3 font-mono text-xs">
                                                        {u.products_count ?? 0}{' '}
                                                        producto(s)
                                                    </td>
                                                    <td className="p-3">
                                                        {u.is_active ? (
                                                            <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20">
                                                                Activa
                                                            </Badge>
                                                        ) : (
                                                            <Badge
                                                                variant="secondary"
                                                                className="text-muted-foreground"
                                                            >
                                                                Inactiva
                                                            </Badge>
                                                        )}
                                                    </td>
                                                    <td className="p-3 text-right">
                                                        <div className="flex items-center justify-end gap-1">
                                                            {can.manage_units &&
                                                                !is_read_only && (
                                                                    <>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            onClick={() =>
                                                                                openEditUnit(
                                                                                    u,
                                                                                )
                                                                            }
                                                                            className="h-8 px-2"
                                                                        >
                                                                            <Edit2 className="mr-1 h-3.5 w-3.5" />
                                                                            Editar
                                                                        </Button>

                                                                        {u.is_active ? (
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="sm"
                                                                                onClick={() =>
                                                                                    setUnitStatus(
                                                                                        u,
                                                                                        false,
                                                                                    )
                                                                                }
                                                                                className="h-8 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30"
                                                                                title="Desactivar unidad"
                                                                            >
                                                                                <X className="mr-1 h-3.5 w-3.5" />
                                                                                Desactivar
                                                                            </Button>
                                                                        ) : (
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="sm"
                                                                                onClick={() =>
                                                                                    setUnitStatus(
                                                                                        u,
                                                                                        true,
                                                                                    )
                                                                                }
                                                                                className="h-8 px-2 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/30"
                                                                                title="Activar unidad"
                                                                            >
                                                                                <Check className="mr-1 h-3.5 w-3.5" />
                                                                                Activar
                                                                            </Button>
                                                                        )}
                                                                    </>
                                                                )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* PRODUCT MODAL (Create / Edit con Precios y Fiscalidad SUNAT) */}
            <Dialog open={productModalOpen} onOpenChange={setProductModalOpen}>
                <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>
                            {editingProduct
                                ? `Editar Producto: ${editingProduct.sku}`
                                : 'Nuevo Producto / Servicio Comercial'}
                        </DialogTitle>
                        <DialogDescription>
                            Configure datos generales, clasificación fiscal
                            SUNAT, costos, escalas de precios, presentaciones de
                            empaque y atributos dinámicos.
                        </DialogDescription>
                    </DialogHeader>

                    {/* Explanatory Alerts for Inactive References */}
                    {hasCurrentInactiveCategory && (
                        <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                            <div>
                                <span className="font-semibold">
                                    Categoría Inactiva Asociada:
                                </span>{' '}
                                Este producto conserva la categoría &quot;
                                {editingProduct?.category?.name}&quot;. Puede
                                mantenerla o seleccionar otra categoría activa.
                            </div>
                        </div>
                    )}

                    {hasCurrentInactiveBrand && (
                        <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                            <div>
                                <span className="font-semibold">
                                    Marca Inactiva Asociada:
                                </span>{' '}
                                Este producto conserva la marca &quot;
                                {editingProduct?.brand?.name}&quot;. Puede
                                mantenerla o seleccionar otra marca activa.
                            </div>
                        </div>
                    )}

                    {hasCurrentInactiveUnit && (
                        <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                            <div>
                                <span className="font-semibold">
                                    Unidad de Medida Inactiva Asociada:
                                </span>{' '}
                                Este producto conserva la unidad &quot;
                                {editingProduct?.unit_of_measure?.name}&quot;.
                                Puede mantenerla o seleccionar otra unidad
                                activa.
                            </div>
                        </div>
                    )}

                    {/* Navigation Tabs for Product Modal */}
                    <div className="my-1 flex space-x-1 overflow-x-auto border-b border-border text-xs font-medium">
                        <button
                            type="button"
                            onClick={() => setProductModalTab('general')}
                            className={`flex items-center gap-1.5 border-b-2 px-3 py-2 whitespace-nowrap transition-colors ${
                                productModalTab === 'general'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <Package className="h-3.5 w-3.5" />
                            General y SUNAT
                        </button>
                        <button
                            type="button"
                            onClick={() => setProductModalTab('prices')}
                            className={`flex items-center gap-1.5 border-b-2 px-3 py-2 whitespace-nowrap transition-colors ${
                                productModalTab === 'prices'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <DollarSign className="h-3.5 w-3.5" />
                            Precios y Escalas ({productPricesState.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setProductModalTab('presentations')}
                            className={`flex items-center gap-1.5 border-b-2 px-3 py-2 whitespace-nowrap transition-colors ${
                                productModalTab === 'presentations'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <Layers className="h-3.5 w-3.5" />
                            Presentaciones ({productPresentationsState.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setProductModalTab('attributes')}
                            className={`flex items-center gap-1.5 border-b-2 px-3 py-2 whitespace-nowrap transition-colors ${
                                productModalTab === 'attributes'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <Sparkles className="h-3.5 w-3.5" />
                            Atributos por Rubro ({productAttributesState.length}
                            )
                        </button>
                        {editingProduct && (
                            <button
                                type="button"
                                onClick={() => setProductModalTab('media')}
                                className={`flex items-center gap-1.5 border-b-2 px-3 py-2 whitespace-nowrap transition-colors ${
                                    productModalTab === 'media'
                                        ? 'border-primary font-semibold text-primary'
                                        : 'border-transparent text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                <ImageIcon className="h-3.5 w-3.5" />
                                Galería Multimedia (
                                {editingProduct.images?.length || 0})
                            </button>
                        )}
                    </div>

                    <form onSubmit={submitProduct} className="space-y-4">
                        {productModalTab === 'general' && (
                            <div className="space-y-4">
                                {/* Datos Básicos */}
                                <div className="rounded-md border p-3">
                                    <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                        <Package className="h-3.5 w-3.5" />{' '}
                                        Identificación Comercial
                                    </h3>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <Label htmlFor="product-sku">
                                                SKU (Identificador Único) *
                                            </Label>
                                            <Input
                                                id="product-sku"
                                                value={productForm.data.sku}
                                                onChange={(e) =>
                                                    productForm.setData(
                                                        'sku',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="Ej. PROD-001"
                                                required
                                            />
                                            <InputError
                                                message={productForm.errors.sku}
                                                className="mt-1"
                                            />
                                        </div>

                                        <div>
                                            <Label htmlFor="product-barcode">
                                                Código de Barras (Opcional)
                                            </Label>
                                            <Input
                                                id="product-barcode"
                                                value={productForm.data.barcode}
                                                onChange={(e) =>
                                                    productForm.setData(
                                                        'barcode',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="Ej. 7751234567890"
                                            />
                                            <InputError
                                                message={
                                                    productForm.errors.barcode
                                                }
                                                className="mt-1"
                                            />
                                        </div>
                                    </div>

                                    <div className="mt-3">
                                        <Label htmlFor="product-name">
                                            Nombre del Producto / Servicio *
                                        </Label>
                                        <Input
                                            id="product-name"
                                            value={productForm.data.name}
                                            onChange={(e) =>
                                                productForm.setData(
                                                    'name',
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="Ej. Monitor LED 24 Pulgadas FHD o Servicio de Mantenimiento..."
                                            required
                                        />
                                        <InputError
                                            message={productForm.errors.name}
                                            className="mt-1"
                                        />
                                    </div>

                                    <div className="mt-3">
                                        <Label htmlFor="product-description">
                                            Descripción (Opcional)
                                        </Label>
                                        <Input
                                            id="product-description"
                                            value={productForm.data.description}
                                            onChange={(e) =>
                                                productForm.setData(
                                                    'description',
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="Especificaciones técnicas o detalles comerciales..."
                                        />
                                        <InputError
                                            message={
                                                productForm.errors.description
                                            }
                                            className="mt-1"
                                        />
                                    </div>

                                    <div className="mt-3 grid grid-cols-3 gap-3">
                                        <div>
                                            <Label htmlFor="product-category">
                                                Categoría
                                            </Label>
                                            <select
                                                id="product-category"
                                                value={
                                                    productForm.data.category_id
                                                }
                                                onChange={(e) =>
                                                    productForm.setData(
                                                        'category_id',
                                                        e.target.value,
                                                    )
                                                }
                                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus:ring-1 focus:ring-ring focus:outline-hidden"
                                            >
                                                <option value="">
                                                    (Ninguna)
                                                </option>
                                                {selectableCategories.map(
                                                    (c) => (
                                                        <option
                                                            key={c.id}
                                                            value={c.id}
                                                        >
                                                            {c.full_path ||
                                                                c.name}
                                                        </option>
                                                    ),
                                                )}
                                            </select>
                                            <InputError
                                                message={
                                                    productForm.errors
                                                        .category_id
                                                }
                                                className="mt-1"
                                            />
                                        </div>

                                        <div>
                                            <Label htmlFor="product-brand">
                                                Marca
                                            </Label>
                                            <select
                                                id="product-brand"
                                                value={
                                                    productForm.data.brand_id
                                                }
                                                onChange={(e) =>
                                                    productForm.setData(
                                                        'brand_id',
                                                        e.target.value,
                                                    )
                                                }
                                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus:ring-1 focus:ring-ring focus:outline-hidden"
                                            >
                                                <option value="">
                                                    (Ninguna)
                                                </option>
                                                {selectableBrands.map((b) => (
                                                    <option
                                                        key={b.id}
                                                        value={b.id}
                                                    >
                                                        {b.name}
                                                    </option>
                                                ))}
                                            </select>
                                            <InputError
                                                message={
                                                    productForm.errors.brand_id
                                                }
                                                className="mt-1"
                                            />
                                        </div>

                                        <div>
                                            <Label htmlFor="product-unit">
                                                Unidad de Medida *
                                            </Label>
                                            <select
                                                id="product-unit"
                                                value={
                                                    productForm.data
                                                        .unit_of_measure_id
                                                }
                                                onChange={(e) =>
                                                    productForm.setData(
                                                        'unit_of_measure_id',
                                                        e.target.value,
                                                    )
                                                }
                                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus:ring-1 focus:ring-ring focus:outline-hidden"
                                                required
                                            >
                                                <option value="" disabled>
                                                    Seleccione una unidad
                                                </option>
                                                {selectableUnits.map((u) => (
                                                    <option
                                                        key={u.id}
                                                        value={u.id}
                                                    >
                                                        {u.code} - {u.name}
                                                    </option>
                                                ))}
                                            </select>
                                            <InputError
                                                message={
                                                    productForm.errors
                                                        .unit_of_measure_id
                                                }
                                                className="mt-1"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Clasificación Fiscal SUNAT y Costo */}
                                <div className="rounded-md border p-3">
                                    <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                        <BadgePercent className="h-3.5 w-3.5" />{' '}
                                        Régimen Tributario & Costos
                                    </h3>
                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                        <div>
                                            <Label htmlFor="product-item-type">
                                                Naturaleza del Ítem
                                            </Label>
                                            <select
                                                id="product-item-type"
                                                value={
                                                    productForm.data.item_type
                                                }
                                                onChange={(e) =>
                                                    productForm.setData(
                                                        'item_type',
                                                        e.target.value as
                                                            | 'standard'
                                                            | 'service',
                                                    )
                                                }
                                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus:ring-1 focus:ring-ring focus:outline-hidden"
                                            >
                                                <option value="standard">
                                                    Producto Físico
                                                    (Inventariable)
                                                </option>
                                                <option value="service">
                                                    Servicio (Intangible)
                                                </option>
                                            </select>
                                            <InputError
                                                message={
                                                    productForm.errors.item_type
                                                }
                                                className="mt-1"
                                            />
                                        </div>

                                        <div>
                                            <Label htmlFor="product-tax">
                                                Régimen Fiscal IGV
                                            </Label>
                                            <select
                                                id="product-tax"
                                                value={
                                                    productForm.data
                                                        .tax_classification
                                                }
                                                onChange={(e) =>
                                                    productForm.setData(
                                                        'tax_classification',
                                                        e.target.value as
                                                            | 'taxable_18'
                                                            | 'exempt'
                                                            | 'unaffected',
                                                    )
                                                }
                                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus:ring-1 focus:ring-ring focus:outline-hidden"
                                            >
                                                <option value="taxable_18">
                                                    Gravado (IGV 18%)
                                                </option>
                                                <option value="exempt">
                                                    Exonerado (Pan, hortalizas,
                                                    libros)
                                                </option>
                                                <option value="unaffected">
                                                    Inafecto de IGV
                                                </option>
                                            </select>
                                            <InputError
                                                message={
                                                    productForm.errors
                                                        .tax_classification
                                                }
                                                className="mt-1"
                                            />
                                        </div>

                                        <div>
                                            <Label htmlFor="product-cost">
                                                Costo Referencial
                                            </Label>
                                            <Input
                                                id="product-cost"
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                value={
                                                    productForm.data.cost_price
                                                }
                                                onChange={(e) =>
                                                    productForm.setData(
                                                        'cost_price',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="0.00"
                                            />
                                            <InputError
                                                message={
                                                    productForm.errors
                                                        .cost_price
                                                }
                                                className="mt-1"
                                            />
                                        </div>

                                        <div className="flex flex-col justify-end pb-1">
                                            <div className="flex items-center space-x-2">
                                                <Checkbox
                                                    id="product-tax-inc"
                                                    checked={
                                                        productForm.data
                                                            .price_includes_tax
                                                    }
                                                    onCheckedChange={(val) =>
                                                        productForm.setData(
                                                            'price_includes_tax',
                                                            Boolean(val),
                                                        )
                                                    }
                                                />
                                                <Label
                                                    htmlFor="product-tax-inc"
                                                    className="cursor-pointer text-xs font-medium"
                                                >
                                                    Precio de venta incluye IGV
                                                </Label>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Listas de Precios y Escalas por Volumen */}
                        {productModalTab === 'prices' && (
                            <div className="rounded-md border p-3">
                                <div className="mb-2 flex items-center justify-between">
                                    <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                        <DollarSign className="h-3.5 w-3.5" />{' '}
                                        Precios de Venta & Escalas por Volumen
                                    </h3>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={addPriceTier}
                                        className="h-7 text-xs"
                                    >
                                        <Plus className="mr-1 h-3 w-3" /> Añadir
                                        Escala / Lista
                                    </Button>
                                </div>

                                {productPricesState.length === 0 ? (
                                    <p className="py-2 text-xs text-muted-foreground italic">
                                        No hay precios definidos para este
                                        producto. Haga clic en &quot;Añadir
                                        Escala / Lista&quot;.
                                    </p>
                                ) : (
                                    <div className="space-y-2">
                                        {productPricesState.map((tier, idx) => (
                                            <div
                                                key={idx}
                                                className="flex items-center gap-2 rounded-md bg-muted/40 p-2"
                                            >
                                                <div className="flex-1">
                                                    <Label className="text-[11px] text-muted-foreground">
                                                        Lista de Precios
                                                    </Label>
                                                    <select
                                                        value={
                                                            tier.price_list_id
                                                        }
                                                        onChange={(e) =>
                                                            updatePriceTier(
                                                                idx,
                                                                'price_list_id',
                                                                Number(
                                                                    e.target
                                                                        .value,
                                                                ),
                                                            )
                                                        }
                                                        className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs"
                                                    >
                                                        {price_lists.map(
                                                            (pl) => (
                                                                <option
                                                                    key={pl.id}
                                                                    value={
                                                                        pl.id
                                                                    }
                                                                >
                                                                    {pl.name} (
                                                                    {
                                                                        pl.currency_code
                                                                    }
                                                                    ){' '}
                                                                    {pl.is_default
                                                                        ? '★'
                                                                        : ''}
                                                                </option>
                                                            ),
                                                        )}
                                                    </select>
                                                </div>

                                                <div className="w-28">
                                                    <Label className="text-[11px] text-muted-foreground">
                                                        Cant. Mínima
                                                    </Label>
                                                    <Input
                                                        type="number"
                                                        min="1"
                                                        step="1"
                                                        value={
                                                            tier.min_quantity
                                                        }
                                                        onChange={(e) =>
                                                            updatePriceTier(
                                                                idx,
                                                                'min_quantity',
                                                                Number(
                                                                    e.target
                                                                        .value,
                                                                ),
                                                            )
                                                        }
                                                        className="h-8 text-xs"
                                                    />
                                                </div>

                                                <div className="w-32">
                                                    <Label className="text-[11px] text-muted-foreground">
                                                        Precio Unitario
                                                    </Label>
                                                    <Input
                                                        type="number"
                                                        min="0"
                                                        step="0.01"
                                                        value={tier.unit_price}
                                                        onChange={(e) =>
                                                            updatePriceTier(
                                                                idx,
                                                                'unit_price',
                                                                Number(
                                                                    e.target
                                                                        .value,
                                                                ),
                                                            )
                                                        }
                                                        className="h-8 text-xs font-semibold"
                                                    />
                                                </div>

                                                <div className="flex pt-4">
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={() =>
                                                            removePriceTier(idx)
                                                        }
                                                        className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </Button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Presentaciones y Empaques */}
                        {productModalTab === 'presentations' && (
                            <div className="space-y-3">
                                <div className="flex items-center justify-between rounded-md border bg-muted/30 p-3">
                                    <div>
                                        <h4 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                                            <Layers className="h-4 w-4 text-primary" />{' '}
                                            Presentaciones de Empaque y Venta
                                            Alternativa
                                        </h4>
                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                            Configure unidades de empaque
                                            comerciales (ej. Caja x 24, Blister
                                            x 10, Docena) con su factor de
                                            conversión a la unidad base.
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={addPresentation}
                                        className="h-8 gap-1 text-xs"
                                    >
                                        <Plus className="h-3.5 w-3.5" /> Añadir
                                        Presentación
                                    </Button>
                                </div>

                                {productPresentationsState.length === 0 ? (
                                    <div className="rounded-md border border-dashed p-8 text-center text-xs text-muted-foreground">
                                        <Layers className="mx-auto mb-2 h-8 w-8 text-muted-foreground/40" />
                                        No se han registrado presentaciones
                                        alternativas. Este producto se
                                        comercializa únicamente en su unidad de
                                        medida base.
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {productPresentationsState.map(
                                            (pres, idx) => (
                                                <div
                                                    key={idx}
                                                    className="flex flex-wrap items-center gap-2 rounded-md border bg-card p-2.5 shadow-2xs"
                                                >
                                                    <div className="min-w-[140px] flex-1">
                                                        <Label className="text-[11px] text-muted-foreground">
                                                            Nombre de Empaque *
                                                        </Label>
                                                        <Input
                                                            value={pres.name}
                                                            onChange={(e) =>
                                                                updatePresentation(
                                                                    idx,
                                                                    'name',
                                                                    e.target
                                                                        .value,
                                                                )
                                                            }
                                                            placeholder="Ej. Caja x 24"
                                                            className="h-8 text-xs font-medium"
                                                            required
                                                        />
                                                    </div>

                                                    <div className="w-36">
                                                        <Label className="text-[11px] text-muted-foreground">
                                                            Unidad de Empaque *
                                                        </Label>
                                                        <select
                                                            value={
                                                                pres.unit_of_measure_id
                                                            }
                                                            onChange={(e) =>
                                                                updatePresentation(
                                                                    idx,
                                                                    'unit_of_measure_id',
                                                                    Number(
                                                                        e.target
                                                                            .value,
                                                                    ),
                                                                )
                                                            }
                                                            className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                                                        >
                                                            {units.map((u) => (
                                                                <option
                                                                    key={u.id}
                                                                    value={u.id}
                                                                >
                                                                    {u.name} (
                                                                    {u.code})
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>

                                                    <div className="w-24">
                                                        <Label className="text-[11px] text-muted-foreground">
                                                            Factor Base *
                                                        </Label>
                                                        <Input
                                                            type="number"
                                                            min="0.0001"
                                                            step="any"
                                                            value={
                                                                pres.conversion_factor
                                                            }
                                                            onChange={(e) =>
                                                                updatePresentation(
                                                                    idx,
                                                                    'conversion_factor',
                                                                    Number(
                                                                        e.target
                                                                            .value,
                                                                    ),
                                                                )
                                                            }
                                                            className="h-8 text-xs font-semibold"
                                                            title="Cantidad de unidades base contenidas en este empaque"
                                                            required
                                                        />
                                                    </div>

                                                    <div className="w-32">
                                                        <Label className="text-[11px] text-muted-foreground">
                                                            Cód. Barras
                                                        </Label>
                                                        <Input
                                                            value={
                                                                pres.barcode ||
                                                                ''
                                                            }
                                                            onChange={(e) =>
                                                                updatePresentation(
                                                                    idx,
                                                                    'barcode',
                                                                    e.target
                                                                        .value,
                                                                )
                                                            }
                                                            placeholder="Opcional"
                                                            className="h-8 font-mono text-xs"
                                                        />
                                                    </div>

                                                    <div className="w-28">
                                                        <Label className="text-[11px] text-muted-foreground">
                                                            Precio Especial
                                                        </Label>
                                                        <Input
                                                            type="number"
                                                            min="0"
                                                            step="0.01"
                                                            value={
                                                                pres.unit_price ??
                                                                ''
                                                            }
                                                            onChange={(e) =>
                                                                updatePresentation(
                                                                    idx,
                                                                    'unit_price',
                                                                    e.target
                                                                        .value !==
                                                                        ''
                                                                        ? Number(
                                                                              e
                                                                                  .target
                                                                                  .value,
                                                                          )
                                                                        : null,
                                                                )
                                                            }
                                                            placeholder="Auto"
                                                            className="h-8 text-xs font-semibold"
                                                            title="Dejar vacío para calcular automáticamente: (Precio Base × Factor)"
                                                        />
                                                    </div>

                                                    <div className="flex pt-4">
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() =>
                                                                removePresentation(
                                                                    idx,
                                                                )
                                                            }
                                                            className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            ),
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Atributos Dinámicos por Rubro (JSONB) */}
                        {productModalTab === 'attributes' && (
                            <div className="space-y-3">
                                <div className="rounded-md border bg-muted/30 p-3">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <h4 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                                                <Sparkles className="h-4 w-4 text-amber-500" />{' '}
                                                Atributos Personalizados por
                                                Rubro (JSONB)
                                            </h4>
                                            <p className="mt-0.5 text-xs text-muted-foreground">
                                                Especifique especificaciones
                                                técnicas libres según el giro de
                                                negocio (Tecnología, Moda,
                                                Abarrotes, etc.).
                                            </p>
                                        </div>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={addAttribute}
                                            className="h-8 gap-1 text-xs"
                                        >
                                            <Plus className="h-3.5 w-3.5" />{' '}
                                            Añadir Atributo
                                        </Button>
                                    </div>

                                    {/* Quick Suggestions Pills */}
                                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t pt-1.5 text-[11px] text-muted-foreground">
                                        <span className="font-semibold">
                                            Sugerencias rápidas:
                                        </span>
                                        {[
                                            'color',
                                            'talla',
                                            'almacenamiento',
                                            'material',
                                            'garantia',
                                            'registro_sanitario',
                                            'temperatura',
                                            'genero',
                                        ].map((sug) => (
                                            <button
                                                key={sug}
                                                type="button"
                                                onClick={() => {
                                                    if (
                                                        !productAttributesState.some(
                                                            (a) =>
                                                                a.key === sug,
                                                        )
                                                    ) {
                                                        setProductAttributesState(
                                                            (prev) => [
                                                                ...prev,
                                                                {
                                                                    key: sug,
                                                                    value: '',
                                                                },
                                                            ],
                                                        );
                                                    }
                                                }}
                                                className="rounded border bg-background px-2 py-0.5 font-mono text-[10px] transition-colors hover:bg-accent"
                                            >
                                                +{sug}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {productAttributesState.length === 0 ? (
                                    <div className="rounded-md border border-dashed p-8 text-center text-xs text-muted-foreground">
                                        <Sparkles className="mx-auto mb-2 h-8 w-8 text-muted-foreground/40" />
                                        No se han registrado atributos
                                        específicos. Puede añadir pares
                                        clave-valor según el rubro comercial de
                                        la empresa.
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {productAttributesState.map(
                                            (attr, idx) => (
                                                <div
                                                    key={idx}
                                                    className="flex items-center gap-2 rounded-md border bg-card p-2.5 shadow-2xs"
                                                >
                                                    <div className="w-1/3">
                                                        <Label className="text-[11px] text-muted-foreground">
                                                            Clave / Propiedad *
                                                        </Label>
                                                        <Input
                                                            value={attr.key}
                                                            onChange={(e) =>
                                                                updateAttribute(
                                                                    idx,
                                                                    'key',
                                                                    e.target
                                                                        .value,
                                                                )
                                                            }
                                                            placeholder="Ej. color, talla, memoria"
                                                            className="h-8 font-mono text-xs"
                                                            required
                                                        />
                                                    </div>
                                                    <div className="flex-1">
                                                        <Label className="text-[11px] text-muted-foreground">
                                                            Valor *
                                                        </Label>
                                                        <Input
                                                            value={attr.value}
                                                            onChange={(e) =>
                                                                updateAttribute(
                                                                    idx,
                                                                    'value',
                                                                    e.target
                                                                        .value,
                                                                )
                                                            }
                                                            placeholder="Ej. Azul Marino, 512GB, Algodón Pima"
                                                            className="h-8 text-xs"
                                                            required
                                                        />
                                                    </div>
                                                    <div className="flex pt-4">
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() =>
                                                                removeAttribute(
                                                                    idx,
                                                                )
                                                            }
                                                            className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            ),
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Galería Multimedia */}
                        {editingProduct && productModalTab === 'media' && (
                            <div className="space-y-3">
                                <div className="flex flex-col justify-between gap-2 rounded-md border bg-muted/30 p-3 sm:flex-row sm:items-center">
                                    <div>
                                        <h4 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                                            <ImageIcon className="h-4 w-4 text-primary" />{' '}
                                            Galería Multimedia (
                                            {editingProduct.images?.length || 0}{' '}
                                            fotos)
                                        </h4>
                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                            Suba fotografías del producto. La
                                            imagen marcada con estrella se
                                            utiliza como portada principal.
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary/90">
                                            <Upload className="h-3.5 w-3.5" />
                                            {uploadingImage
                                                ? 'Subiendo...'
                                                : 'Subir Foto'}
                                            <input
                                                type="file"
                                                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                                className="hidden"
                                                disabled={uploadingImage}
                                                onChange={handleImageUpload}
                                            />
                                        </label>
                                    </div>
                                </div>

                                {!editingProduct.images ||
                                editingProduct.images.length === 0 ? (
                                    <div className="rounded-md border border-dashed p-10 text-center text-xs text-muted-foreground">
                                        <ImageIcon className="mx-auto mb-2 h-10 w-10 text-muted-foreground/40" />
                                        Este producto no cuenta con fotos en su
                                        galería. Haga clic en &quot;Subir
                                        Foto&quot; para añadir la primera
                                        imagen.
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                                        {editingProduct.images.map((img) => (
                                            <div
                                                key={img.id}
                                                className={`group relative overflow-hidden rounded-lg border bg-card transition-all ${
                                                    img.is_primary
                                                        ? 'border-amber-500 ring-2 ring-amber-500'
                                                        : 'hover:border-foreground/40'
                                                }`}
                                            >
                                                <div className="flex aspect-square w-full items-center justify-center overflow-hidden bg-muted">
                                                    <img
                                                        src={img.url}
                                                        alt={
                                                            img.alt_text ||
                                                            editingProduct.name
                                                        }
                                                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                                    />
                                                </div>

                                                {img.is_primary && (
                                                    <div className="absolute top-2 left-2 flex items-center gap-1 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                                                        <Star className="h-3 w-3 fill-white" />
                                                        Portada
                                                    </div>
                                                )}

                                                <div className="flex items-center justify-between border-t bg-card p-2 text-xs">
                                                    <span
                                                        className="max-w-[120px] truncate text-[11px] text-muted-foreground"
                                                        title={
                                                            img.file_name || ''
                                                        }
                                                    >
                                                        {img.file_name ||
                                                            'Imagen'}
                                                    </span>
                                                    <div className="flex items-center gap-1">
                                                        {!img.is_primary && (
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-7 w-7 text-amber-600 hover:bg-amber-50"
                                                                title="Establecer como Portada"
                                                                onClick={() =>
                                                                    handleSetPrimaryImage(
                                                                        img.id,
                                                                    )
                                                                }
                                                            >
                                                                <Star className="h-3.5 w-3.5" />
                                                            </Button>
                                                        )}
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-7 w-7 text-destructive hover:bg-destructive/10"
                                                            title="Eliminar Foto"
                                                            onClick={() =>
                                                                handleDeleteImage(
                                                                    img.id,
                                                                )
                                                            }
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="flex items-center space-x-2 pt-1">
                            <Checkbox
                                id="product-active"
                                checked={productForm.data.is_active}
                                onCheckedChange={(val) =>
                                    productForm.setData(
                                        'is_active',
                                        Boolean(val),
                                    )
                                }
                            />
                            <Label
                                htmlFor="product-active"
                                className="cursor-pointer text-sm font-medium"
                            >
                                Producto / Servicio activo para operaciones
                                comerciales
                            </Label>
                        </div>

                        <DialogFooter className="pt-4">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setProductModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={productForm.processing}
                            >
                                {productForm.processing
                                    ? 'Guardando...'
                                    : editingProduct
                                      ? 'Actualizar Producto'
                                      : 'Crear Producto'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* CATEGORY MODAL (Create / Edit with Hierarchy) */}
            <Dialog
                open={categoryModalOpen}
                onOpenChange={setCategoryModalOpen}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {editingCategory
                                ? `Editar Categoría: ${editingCategory.name}`
                                : 'Nueva Categoría Jerárquica'}
                        </DialogTitle>
                        <DialogDescription>
                            Organice sus productos en categorías y subcategorías
                            según el rubro de su empresa.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={submitCategory} className="space-y-4">
                        <div>
                            <Label htmlFor="cat-name">
                                Nombre de la Categoría *
                            </Label>
                            <Input
                                id="cat-name"
                                value={categoryForm.data.name}
                                onChange={(e) =>
                                    categoryForm.setData('name', e.target.value)
                                }
                                placeholder="Ej. Procesadores, Lácteos, Tornillería..."
                                required
                            />
                            <InputError
                                message={categoryForm.errors.name}
                                className="mt-1"
                            />
                        </div>

                        <div>
                            <Label htmlFor="cat-parent">
                                Categoría Superior / Padre (Opcional)
                            </Label>
                            <select
                                id="cat-parent"
                                value={categoryForm.data.parent_id}
                                onChange={(e) =>
                                    categoryForm.setData(
                                        'parent_id',
                                        e.target.value,
                                    )
                                }
                                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus:ring-1 focus:ring-ring focus:outline-hidden"
                            >
                                <option value="">
                                    (Ninguna - Es categoría principal raíz)
                                </option>
                                {eligibleParentCategories.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.full_path || c.name}
                                    </option>
                                ))}
                            </select>
                            <p className="mt-1 text-[11px] text-muted-foreground">
                                Permite anidar esta categoría como subnivel
                                dentro de otra.
                            </p>
                            <InputError
                                message={categoryForm.errors.parent_id}
                                className="mt-1"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <Label htmlFor="cat-sort">
                                    Orden de Clasificación
                                </Label>
                                <Input
                                    id="cat-sort"
                                    type="number"
                                    min="0"
                                    value={categoryForm.data.sort_order}
                                    onChange={(e) =>
                                        categoryForm.setData(
                                            'sort_order',
                                            Number(e.target.value),
                                        )
                                    }
                                    placeholder="0"
                                />
                                <InputError
                                    message={categoryForm.errors.sort_order}
                                    className="mt-1"
                                />
                            </div>

                            <div className="flex items-center space-x-2 pt-6">
                                <Checkbox
                                    id="cat-active"
                                    checked={categoryForm.data.is_active}
                                    onCheckedChange={(val) =>
                                        categoryForm.setData(
                                            'is_active',
                                            Boolean(val),
                                        )
                                    }
                                />
                                <Label
                                    htmlFor="cat-active"
                                    className="cursor-pointer text-sm font-medium"
                                >
                                    Categoría activa
                                </Label>
                            </div>
                        </div>

                        <div>
                            <Label htmlFor="cat-desc">
                                Descripción (Opcional)
                            </Label>
                            <Input
                                id="cat-desc"
                                value={categoryForm.data.description}
                                onChange={(e) =>
                                    categoryForm.setData(
                                        'description',
                                        e.target.value,
                                    )
                                }
                                placeholder="Detalles o especificación de la categoría..."
                            />
                            <InputError
                                message={categoryForm.errors.description}
                                className="mt-1"
                            />
                        </div>

                        <DialogFooter className="pt-4">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setCategoryModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={categoryForm.processing}
                            >
                                {categoryForm.processing
                                    ? 'Guardando...'
                                    : editingCategory
                                      ? 'Actualizar Categoría'
                                      : 'Crear Categoría'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* BRAND MODAL (Create / Edit) */}
            <Dialog open={brandModalOpen} onOpenChange={setBrandModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {editingBrand
                                ? `Editar Marca: ${editingBrand.name}`
                                : 'Nueva Marca Comercial'}
                        </DialogTitle>
                        <DialogDescription>
                            Registre marcas o fabricantes para asociar a los
                            productos.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={submitBrand} className="space-y-4">
                        <div>
                            <Label htmlFor="brand-name">
                                Nombre de la Marca *
                            </Label>
                            <Input
                                id="brand-name"
                                value={brandForm.data.name}
                                onChange={(e) =>
                                    brandForm.setData('name', e.target.value)
                                }
                                placeholder="Ej. Asus, Lenovo, Gloria, Stanley..."
                                required
                            />
                            <InputError
                                message={brandForm.errors.name}
                                className="mt-1"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <Label htmlFor="brand-slug">
                                    Slug / Identificador (Opcional)
                                </Label>
                                <Input
                                    id="brand-slug"
                                    value={brandForm.data.slug}
                                    onChange={(e) =>
                                        brandForm.setData(
                                            'slug',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="asus, lenovo..."
                                />
                                <InputError
                                    message={brandForm.errors.slug}
                                    className="mt-1"
                                />
                            </div>

                            <div>
                                <Label htmlFor="brand-website">
                                    Sitio Web (Opcional)
                                </Label>
                                <Input
                                    id="brand-website"
                                    value={brandForm.data.website}
                                    onChange={(e) =>
                                        brandForm.setData(
                                            'website',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="https://ejemplo.com"
                                />
                                <InputError
                                    message={brandForm.errors.website}
                                    className="mt-1"
                                />
                            </div>
                        </div>

                        <div>
                            <Label htmlFor="brand-desc">
                                Descripción (Opcional)
                            </Label>
                            <Input
                                id="brand-desc"
                                value={brandForm.data.description}
                                onChange={(e) =>
                                    brandForm.setData(
                                        'description',
                                        e.target.value,
                                    )
                                }
                                placeholder="Reseña o información del fabricante..."
                            />
                            <InputError
                                message={brandForm.errors.description}
                                className="mt-1"
                            />
                        </div>

                        <div className="flex items-center space-x-2 pt-2">
                            <Checkbox
                                id="brand-active"
                                checked={brandForm.data.is_active}
                                onCheckedChange={(val) =>
                                    brandForm.setData('is_active', Boolean(val))
                                }
                            />
                            <Label
                                htmlFor="brand-active"
                                className="cursor-pointer text-sm font-medium"
                            >
                                Marca activa
                            </Label>
                        </div>

                        <DialogFooter className="pt-4">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setBrandModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={brandForm.processing}
                            >
                                {brandForm.processing
                                    ? 'Guardando...'
                                    : editingBrand
                                      ? 'Actualizar Marca'
                                      : 'Crear Marca'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* PRICE LIST MODAL (Create / Edit) */}
            <Dialog
                open={priceListModalOpen}
                onOpenChange={setPriceListModalOpen}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {editingPriceList
                                ? `Editar Lista de Precios: ${editingPriceList.name}`
                                : 'Nueva Lista de Precios'}
                        </DialogTitle>
                        <DialogDescription>
                            Configure listas de precios para diferentes canales
                            o tipos de clientes (ej. B2C, Mayoristas, USD).
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={submitPriceList} className="space-y-4">
                        <div>
                            <Label htmlFor="pl-name">
                                Nombre de la Lista *
                            </Label>
                            <Input
                                id="pl-name"
                                value={priceListForm.data.name}
                                onChange={(e) =>
                                    priceListForm.setData(
                                        'name',
                                        e.target.value,
                                    )
                                }
                                placeholder="Ej. Precios Mayoristas, Canal Distribución..."
                                required
                            />
                            <InputError
                                message={priceListForm.errors.name}
                                className="mt-1"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <Label htmlFor="pl-code">Código Único *</Label>
                                <Input
                                    id="pl-code"
                                    value={priceListForm.data.code}
                                    onChange={(e) =>
                                        priceListForm.setData(
                                            'code',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="MAYORISTA, GENERAL..."
                                    required
                                />
                                <InputError
                                    message={priceListForm.errors.code}
                                    className="mt-1"
                                />
                            </div>

                            <div>
                                <Label htmlFor="pl-currency">Moneda *</Label>
                                <select
                                    id="pl-currency"
                                    value={priceListForm.data.currency_code}
                                    onChange={(e) =>
                                        priceListForm.setData(
                                            'currency_code',
                                            e.target.value,
                                        )
                                    }
                                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus:ring-1 focus:ring-ring focus:outline-hidden"
                                >
                                    <option value="PEN">
                                        PEN - Soles Peruanos (S/)
                                    </option>
                                    <option value="USD">
                                        USD - Dólares Americanos ($)
                                    </option>
                                </select>
                                <InputError
                                    message={priceListForm.errors.currency_code}
                                    className="mt-1"
                                />
                            </div>
                        </div>

                        <div>
                            <Label htmlFor="pl-desc">
                                Descripción (Opcional)
                            </Label>
                            <Input
                                id="pl-desc"
                                value={priceListForm.data.description}
                                onChange={(e) =>
                                    priceListForm.setData(
                                        'description',
                                        e.target.value,
                                    )
                                }
                                placeholder="Condiciones o alcance de esta lista de precios..."
                            />
                            <InputError
                                message={priceListForm.errors.description}
                                className="mt-1"
                            />
                        </div>

                        <div className="flex flex-col gap-2 pt-2">
                            <div className="flex items-center space-x-2">
                                <Checkbox
                                    id="pl-default"
                                    checked={priceListForm.data.is_default}
                                    onCheckedChange={(val) =>
                                        priceListForm.setData(
                                            'is_default',
                                            Boolean(val),
                                        )
                                    }
                                />
                                <Label
                                    htmlFor="pl-default"
                                    className="cursor-pointer text-sm font-medium"
                                >
                                    Establecer como lista de precios por defecto
                                    de la empresa
                                </Label>
                            </div>

                            <div className="flex items-center space-x-2">
                                <Checkbox
                                    id="pl-active"
                                    checked={priceListForm.data.is_active}
                                    onCheckedChange={(val) =>
                                        priceListForm.setData(
                                            'is_active',
                                            Boolean(val),
                                        )
                                    }
                                />
                                <Label
                                    htmlFor="pl-active"
                                    className="cursor-pointer text-sm font-medium"
                                >
                                    Lista activa
                                </Label>
                            </div>
                        </div>

                        <DialogFooter className="pt-4">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setPriceListModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={priceListForm.processing}
                            >
                                {priceListForm.processing
                                    ? 'Guardando...'
                                    : editingPriceList
                                      ? 'Actualizar Lista'
                                      : 'Crear Lista'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* UNIT OF MEASURE MODAL */}
            <Dialog open={unitModalOpen} onOpenChange={setUnitModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {editingUnit
                                ? `Editar Unidad: ${editingUnit.code}`
                                : 'Nueva Unidad de Medida'}
                        </DialogTitle>
                        <DialogDescription>
                            Código y configuración de unidad de uso
                            administrativo interno.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={submitUnit} className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <Label htmlFor="unit-code">
                                    Código Interno *
                                </Label>
                                <Input
                                    id="unit-code"
                                    value={unitForm.data.code}
                                    onChange={(e) =>
                                        unitForm.setData('code', e.target.value)
                                    }
                                    placeholder="Ej. NIU, KGM, MTK..."
                                    required
                                    disabled={Boolean(editingUnit)}
                                />
                                <InputError
                                    message={unitForm.errors.code}
                                    className="mt-1"
                                />
                            </div>

                            <div>
                                <Label htmlFor="unit-name">
                                    Nombre Descriptivo *
                                </Label>
                                <Input
                                    id="unit-name"
                                    value={unitForm.data.name}
                                    onChange={(e) =>
                                        unitForm.setData('name', e.target.value)
                                    }
                                    placeholder="Ej. Unidad, Kilogramo..."
                                    required
                                />
                                <InputError
                                    message={unitForm.errors.name}
                                    className="mt-1"
                                />
                            </div>
                        </div>

                        <div className="flex flex-col gap-3 pt-2">
                            <div className="flex items-center space-x-2">
                                <Checkbox
                                    id="unit-decimals"
                                    checked={unitForm.data.allows_decimal}
                                    onCheckedChange={(val) =>
                                        unitForm.setData(
                                            'allows_decimal',
                                            Boolean(val),
                                        )
                                    }
                                />
                                <Label
                                    htmlFor="unit-decimals"
                                    className="cursor-pointer text-sm font-medium"
                                >
                                    Permite cantidades con decimales
                                    (fraccionable)
                                </Label>
                            </div>

                            <div className="flex items-center space-x-2">
                                <Checkbox
                                    id="unit-active"
                                    checked={unitForm.data.is_active}
                                    onCheckedChange={(val) =>
                                        unitForm.setData(
                                            'is_active',
                                            Boolean(val),
                                        )
                                    }
                                />
                                <Label
                                    htmlFor="unit-active"
                                    className="cursor-pointer text-sm font-medium"
                                >
                                    Unidad activa
                                </Label>
                            </div>
                        </div>

                        <DialogFooter className="pt-4">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setUnitModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={unitForm.processing}
                            >
                                {unitForm.processing
                                    ? 'Guardando...'
                                    : editingUnit
                                      ? 'Actualizar Unidad'
                                      : 'Crear Unidad'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
