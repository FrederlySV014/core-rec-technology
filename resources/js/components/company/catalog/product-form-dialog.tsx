import { router, useForm } from '@inertiajs/react';
import {
    BadgePercent,
    Image as ImageIcon,
    Layers,
    Loader2,
    Plus,
    Save,
    Sparkles,
    Star,
    Trash2,
    Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
    store as storeProductRoute,
    update as updateProductRoute,
} from '@/routes/company/catalog/products';
import {
    destroy as destroyImageRoute,
    primary as primaryImageRoute,
    store as storeImageRoute,
} from '@/routes/company/catalog/products/images';
import {
    INDUSTRY_ATTRIBUTE_PRESETS,
    PRESENTATION_PRESETS,
} from './industry-presets';
import {
    formatCatalogMoney,
    type BrandItem,
    type CatalogCurrency,
    type CategoryItem,
    type PriceListItem,
    type ProductItem,
    type UnitItem,
} from './types';

interface ProductFormDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companySlug: string;
    currency: CatalogCurrency;
    editingProduct: ProductItem | null;
    categories: CategoryItem[];
    brands: BrandItem[];
    units: UnitItem[];
    priceLists: PriceListItem[];
    canManagePrices: boolean;
    canEdit: boolean;
}

interface PriceRowState {
    price_list_id: number;
    min_quantity: number;
    unit_price: number;
}

interface PresentationRowState {
    id?: number;
    name: string;
    unit_of_measure_id: number;
    conversion_factor: number;
    barcode: string;
    unit_price: string;
    is_active: boolean;
}

interface AttributeRowState {
    key: string;
    value: string;
}

interface ProductFormData {
    sku: string;
    name: string;
    item_type: 'standard' | 'service';
    tax_classification: 'taxable_18' | 'exempt' | 'unaffected';
    price_includes_tax: boolean;
    cost_price: string;
    description: string;
    barcode: string;
    category_id: string;
    brand_id: string;
    unit_of_measure_id: string;
    prices: PriceRowState[];
    presentations: PresentationRowState[];
    attributes: Record<string, string>;
}

interface StagedImageItem {
    file: File;
    previewUrl: string;
}

const MAX_CREATE_IMAGES = 8;

export function ProductFormDialog({
    open,
    onOpenChange,
    companySlug,
    currency,
    editingProduct,
    categories,
    brands,
    units,
    priceLists,
    canManagePrices,
    canEdit,
}: ProductFormDialogProps) {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const stagedImagesRef = useRef<StagedImageItem[]>([]);
    const [uploadingImage, setUploadingImage] = useState(false);
    const [submittingMultipart, setSubmittingMultipart] = useState(false);
    const [deletingImageId, setDeletingImageId] = useState<number | null>(null);
    const [stagedImages, setStagedImages] = useState<StagedImageItem[]>([]);
    const [stagedPrimaryIndex, setStagedPrimaryIndex] = useState(0);
    const [pricesRows, setPricesRows] = useState<PriceRowState[]>([]);
    const [presentationsRows, setPresentationsRows] = useState<
        PresentationRowState[]
    >([]);
    const [attributeRows, setAttributeRows] = useState<AttributeRowState[]>([]);

    useEffect(() => {
        stagedImagesRef.current = stagedImages;
    }, [stagedImages]);

    useEffect(() => {
        return () => {
            for (const item of stagedImagesRef.current) {
                URL.revokeObjectURL(item.previewUrl);
            }
        };
    }, []);

    const form = useForm<ProductFormData>({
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
        unit_of_measure_id: '',
        prices: [],
        presentations: [],
        attributes: {},
    });

    const selectableCategories = useMemo(
        () =>
            categories.filter(
                (c) => c.is_active || editingProduct?.category_id === c.id,
            ),
        [categories, editingProduct?.category_id],
    );

    const selectableBrands = useMemo(
        () =>
            brands.filter(
                (b) => b.is_active || editingProduct?.brand_id === b.id,
            ),
        [brands, editingProduct?.brand_id],
    );

    const selectableUnits = useMemo(
        () =>
            units.filter(
                (u) =>
                    u.is_active || editingProduct?.unit_of_measure_id === u.id,
            ),
        [units, editingProduct?.unit_of_measure_id],
    );

    const activePriceLists = useMemo(
        () => priceLists.filter((pl) => pl.is_active),
        [priceLists],
    );

    useEffect(() => {
        if (!open) {
            return;
        }

        form.clearErrors();
        setStagedImages((prev) => {
            for (const item of prev) {
                URL.revokeObjectURL(item.previewUrl);
            }
            return [];
        });
        setStagedPrimaryIndex(0);

        if (editingProduct) {
            form.setData({
                sku: editingProduct.sku,
                name: editingProduct.name,
                item_type: editingProduct.item_type,
                tax_classification: editingProduct.tax_classification,
                price_includes_tax: editingProduct.price_includes_tax,
                cost_price:
                    editingProduct.cost_price !== null
                        ? String(editingProduct.cost_price)
                        : '',
                description: editingProduct.description ?? '',
                barcode: editingProduct.barcode ?? '',
                category_id: editingProduct.category_id
                    ? String(editingProduct.category_id)
                    : '',
                brand_id: editingProduct.brand_id
                    ? String(editingProduct.brand_id)
                    : '',
                unit_of_measure_id: String(editingProduct.unit_of_measure_id),
                prices: [],
                presentations: [],
                attributes: {},
            });

            setPricesRows(
                editingProduct.prices.map((p) => ({
                    price_list_id: p.price_list_id,
                    min_quantity: p.min_quantity,
                    unit_price: p.unit_price,
                })),
            );

            setPresentationsRows(
                editingProduct.presentations.map((pres) => ({
                    id: pres.id,
                    name: pres.name,
                    unit_of_measure_id: pres.unit_of_measure_id,
                    conversion_factor: pres.conversion_factor,
                    barcode: pres.barcode ?? '',
                    unit_price:
                        pres.unit_price !== null && pres.unit_price !== undefined
                            ? String(pres.unit_price)
                            : '',
                    is_active: pres.is_active,
                })),
            );

            const attrsObj = editingProduct.attributes ?? {};
            setAttributeRows(
                Object.entries(attrsObj).map(([key, value]) => ({
                    key,
                    value: String(value ?? ''),
                })),
            );
            return;
        }

        const defaultUnit =
            units.find((u) => u.is_active && u.code === 'NIU') ??
            units.find((u) => u.is_active);
        const defaultList =
            priceLists.find((pl) => pl.is_default && pl.is_active) ??
            priceLists.find((pl) => pl.is_active);

        form.setData({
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
            unit_of_measure_id: defaultUnit ? String(defaultUnit.id) : '',
            prices: [],
            presentations: [],
            attributes: {},
        });

        setPricesRows(
            defaultList
                ? [
                      {
                          price_list_id: defaultList.id,
                          min_quantity: 1,
                          unit_price: 0,
                      },
                  ]
                : [],
        );
        setPresentationsRows([]);
        setAttributeRows([]);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, editingProduct?.id]);

    const handleUploadImages = async (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) {
            return;
        }

        const files = Array.from(fileList);

        if (!editingProduct) {
            const accepted: StagedImageItem[] = [];
            for (const file of files) {
                if (
                    !['image/jpeg', 'image/png', 'image/webp'].includes(
                        file.type,
                    )
                ) {
                    toast.error(
                        `El archivo "${file.name}" debe ser JPEG, PNG o WEBP.`,
                    );
                    continue;
                }
                if (file.size > 5 * 1024 * 1024) {
                    toast.error(`"${file.name}" supera el límite de 5MB.`);
                    continue;
                }
                accepted.push({
                    file,
                    previewUrl: URL.createObjectURL(file),
                });
            }

            if (accepted.length > 0) {
                setStagedImages((prev) => {
                    const remaining = Math.max(
                        0,
                        MAX_CREATE_IMAGES - prev.length,
                    );
                    const sliced = accepted.slice(0, remaining);
                    for (const extra of accepted.slice(remaining)) {
                        URL.revokeObjectURL(extra.previewUrl);
                    }
                    if (accepted.length > remaining) {
                        toast.error(
                            `Máximo ${MAX_CREATE_IMAGES} imágenes permitidas por producto.`,
                        );
                    }
                    return [...prev, ...sliced];
                });
            }

            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
            return;
        }

        setUploadingImage(true);
        const url = storeImageRoute.url({
            company: companySlug,
            product: editingProduct.id,
        });

        for (const file of files) {
            if (
                !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
            ) {
                toast.error(
                    `El archivo "${file.name}" debe ser JPEG, PNG o WEBP.`,
                );
                continue;
            }

            await new Promise<void>((resolve) => {
                router.post(
                    url,
                    { image: file },
                    {
                        forceFormData: true,
                        preserveScroll: true,
                        onSuccess: () =>
                            toast.success(`Imagen "${file.name}" subida.`),
                        onError: (errors) =>
                            toast.error(
                                Object.values(errors)[0] ??
                                    `No se pudo subir "${file.name}".`,
                            ),
                        onFinish: () => resolve(),
                    },
                );
            });
        }

        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
        setUploadingImage(false);
    };

    const removeStagedImage = (index: number) => {
        setStagedImages((prev) => {
            const target = prev[index];
            if (target) {
                URL.revokeObjectURL(target.previewUrl);
            }
            const next = prev.filter((_, i) => i !== index);
            setStagedPrimaryIndex((current) => {
                if (next.length === 0 || current === index) {
                    return 0;
                }
                if (current > index) {
                    return current - 1;
                }
                return current;
            });
            return next;
        });
    };

    const applyIndustryPreset = (presetId: string) => {
        const preset = INDUSTRY_ATTRIBUTE_PRESETS.find(
            (p) => p.id === presetId,
        );
        if (!preset) {
            return;
        }

        setAttributeRows((prev) => {
            const existing = new Set(
                prev.map((row) => row.key.trim().toLowerCase()),
            );
            const additions = preset.fields
                .filter((field) => !existing.has(field.key.toLowerCase()))
                .map((field) => ({ key: field.key, value: '' }));

            return additions.length > 0 ? [...prev, ...additions] : prev;
        });
    };

    const handleSetPrimaryImage = (imageId: number) => {
        if (!editingProduct) {
            return;
        }
        router.post(
            primaryImageRoute.url({
                company: companySlug,
                product: editingProduct.id,
                image: imageId,
            }),
            {},
            {
                preserveScroll: true,
                onSuccess: () => toast.success('Imagen principal actualizada.'),
            },
        );
    };

    const confirmDeleteImage = () => {
        if (!editingProduct || deletingImageId === null) {
            return;
        }
        const targetImageId = deletingImageId;
        router.delete(
            destroyImageRoute.url({
                company: companySlug,
                product: editingProduct.id,
                image: targetImageId,
            }),
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Imagen eliminada.');
                    setDeletingImageId(null);
                },
                onError: () =>
                    toast.error('No se pudo eliminar la imagen.'),
            },
        );
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();

        const attributesRecord: Record<string, string> = {};
        for (const row of attributeRows) {
            const cleanKey = row.key.trim();
            if (cleanKey) {
                attributesRecord[cleanKey] = row.value.trim();
            }
        }

        form.transform((data) => ({
            sku: data.sku.trim().toUpperCase(),
            name: data.name.trim(),
            item_type: data.item_type,
            tax_classification: data.tax_classification,
            price_includes_tax: data.price_includes_tax,
            cost_price: data.cost_price === '' ? null : Number(data.cost_price),
            description: data.description.trim() || null,
            barcode: data.barcode.trim() || null,
            category_id: data.category_id ? Number(data.category_id) : null,
            brand_id: data.brand_id ? Number(data.brand_id) : null,
            unit_of_measure_id: Number(data.unit_of_measure_id),
            prices: pricesRows.map((pr) => ({
                price_list_id: Number(pr.price_list_id),
                min_quantity: Number(pr.min_quantity),
                unit_price: Number(pr.unit_price),
            })),
            presentations: presentationsRows.map((pres) => ({
                id: pres.id,
                name: pres.name.trim(),
                unit_of_measure_id: Number(pres.unit_of_measure_id),
                conversion_factor: Number(pres.conversion_factor),
                barcode: pres.barcode.trim() || null,
                unit_price:
                    pres.unit_price === '' ? null : Number(pres.unit_price),
                is_active: pres.is_active,
            })),
            attributes:
                Object.keys(attributesRecord).length > 0
                    ? attributesRecord
                    : null,
        }));

        const callbacks = {
            preserveScroll: true,
            onSuccess: () => {
                toast.success(
                    editingProduct
                        ? 'Producto actualizado exitosamente.'
                        : 'Producto registrado exitosamente.',
                );
                onOpenChange(false);
            },
            onError: (errors: Record<string, string>) => {
                toast.error(
                    Object.values(errors)[0] ??
                        'Revisa los errores del producto.',
                );
            },
        };

        if (editingProduct) {
            form.put(
                updateProductRoute.url({
                    company: companySlug,
                    product: editingProduct.id,
                }),
                callbacks,
            );
            return;
        }

        if (stagedImages.length > 0) {
            const formattedPrices = pricesRows.map((pr) => ({
                price_list_id: Number(pr.price_list_id),
                min_quantity: Number(pr.min_quantity),
                unit_price: Number(pr.unit_price),
            }));

            const formattedPresentations = presentationsRows
                .filter((pres) => pres.name.trim() !== '')
                .map((pres) => ({
                    name: pres.name.trim(),
                    unit_of_measure_id: Number(pres.unit_of_measure_id),
                    conversion_factor: Number(pres.conversion_factor),
                    barcode: pres.barcode.trim() || null,
                    unit_price:
                        pres.unit_price === '' ? null : Number(pres.unit_price),
                    is_active: pres.is_active,
                }));

            setSubmittingMultipart(true);
            router.post(
                storeProductRoute.url(companySlug),
                {
                    sku: form.data.sku.trim().toUpperCase(),
                    name: form.data.name.trim(),
                    item_type: form.data.item_type,
                    tax_classification: form.data.tax_classification,
                    price_includes_tax: form.data.price_includes_tax,
                    cost_price:
                        form.data.cost_price === ''
                            ? null
                            : Number(form.data.cost_price),
                    description: form.data.description.trim() || null,
                    barcode: form.data.barcode.trim() || null,
                    category_id: form.data.category_id
                        ? Number(form.data.category_id)
                        : null,
                    brand_id: form.data.brand_id
                        ? Number(form.data.brand_id)
                        : null,
                    unit_of_measure_id: Number(form.data.unit_of_measure_id),
                    prices: JSON.stringify(formattedPrices),
                    presentations: JSON.stringify(formattedPresentations),
                    attributes: JSON.stringify(
                        Object.keys(attributesRecord).length > 0
                            ? attributesRecord
                            : {},
                    ),
                    images: stagedImages.map((item) => item.file),
                    primary_image_index: stagedPrimaryIndex,
                },
                {
                    forceFormData: true,
                    preserveScroll: true,
                    onSuccess: () => {
                        toast.success('Producto registrado exitosamente.');
                        onOpenChange(false);
                    },
                    onError: (errors) => {
                        toast.error(
                            Object.values(errors)[0] ??
                                'Revisa los errores del producto.',
                        );
                    },
                    onFinish: () => setSubmittingMultipart(false),
                },
            );
            return;
        }

        form.post(storeProductRoute.url(companySlug), callbacks);
    };

    const defaultList =
        priceLists.find((pl) => pl.is_default) ?? priceLists[0] ?? null;
    const basePricePreview = useMemo(() => {
        if (!defaultList) {
            return pricesRows[0]?.unit_price ?? null;
        }
        const match = pricesRows
            .filter(
                (r) =>
                    r.price_list_id === defaultList.id && r.min_quantity <= 1,
            )
            .sort((a, b) => b.min_quantity - a.min_quantity)[0];
        return match ? match.unit_price : null;
    }, [defaultList, pricesRows]);

    const taxSummary = useMemo(() => {
        if (basePricePreview === null || basePricePreview <= 0) {
            return null;
        }
        if (form.data.tax_classification !== 'taxable_18') {
            return {
                subtotal: basePricePreview,
                tax: 0,
                total: basePricePreview,
            };
        }
        if (form.data.price_includes_tax) {
            const subtotal = basePricePreview / 1.18;
            return {
                subtotal,
                tax: basePricePreview - subtotal,
                total: basePricePreview,
            };
        }
        const tax = basePricePreview * 0.18;
        return {
            subtotal: basePricePreview,
            tax,
            total: basePricePreview + tax,
        };
    }, [
        basePricePreview,
        form.data.price_includes_tax,
        form.data.tax_classification,
    ]);

    return (
        <>
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
                    <form onSubmit={handleSubmit} className="space-y-5">
                        <DialogHeader>
                            <DialogTitle>
                                {editingProduct
                                    ? `Editar Producto: ${editingProduct.name}`
                                    : 'Nuevo Producto o Servicio'}
                            </DialogTitle>
                            <DialogDescription>
                                Configura identificación, clasificación,
                                fiscalidad, listas de precios, presentaciones e
                                imágenes.
                            </DialogDescription>
                        </DialogHeader>

                        {/* 1. Core Identity */}
                        <div className="grid gap-3 sm:grid-cols-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="prod-sku">
                                    SKU / Código{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="prod-sku"
                                    disabled={!canEdit}
                                    value={form.data.sku}
                                    onChange={(e) =>
                                        form.setData(
                                            'sku',
                                            e.target.value.toUpperCase(),
                                        )
                                    }
                                    placeholder="PROD-001"
                                    required
                                />
                                <InputError message={form.errors.sku} />
                            </div>

                            <div className="space-y-1.5 sm:col-span-2">
                                <Label htmlFor="prod-name">
                                    Nombre del Producto{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="prod-name"
                                    disabled={!canEdit}
                                    value={form.data.name}
                                    onChange={(e) =>
                                        form.setData('name', e.target.value)
                                    }
                                    placeholder="Nombre comercial del producto"
                                    required
                                />
                                <InputError message={form.errors.name} />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="prod-item-type">Tipo</Label>
                                <Select
                                    disabled={!canEdit}
                                    value={form.data.item_type}
                                    onValueChange={(value) =>
                                        form.setData(
                                            'item_type',
                                            value as 'standard' | 'service',
                                        )
                                    }
                                >
                                    <SelectTrigger id="prod-item-type">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="standard">
                                            Bien / Mercadería
                                        </SelectItem>
                                        <SelectItem value="service">
                                            Servicio
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                                <InputError message={form.errors.item_type} />
                            </div>
                        </div>

                        {/* 2. Classification & Barcode */}
                        <div className="grid gap-3 sm:grid-cols-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="prod-unit">
                                    Unidad Base{' '}
                                    <span className="text-destructive">*</span>
                                </Label>
                                <Select
                                    disabled={!canEdit}
                                    value={form.data.unit_of_measure_id}
                                    onValueChange={(value) =>
                                        form.setData(
                                            'unit_of_measure_id',
                                            value,
                                        )
                                    }
                                >
                                    <SelectTrigger id="prod-unit">
                                        <SelectValue placeholder="Seleccionar" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {selectableUnits.map((u) => (
                                            <SelectItem
                                                key={u.id}
                                                value={String(u.id)}
                                            >
                                                {u.code} — {u.name}
                                                {!u.is_active
                                                    ? ' (Inactiva)'
                                                    : ''}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError
                                    message={form.errors.unit_of_measure_id}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="prod-category">Categoría</Label>
                                <Select
                                    disabled={!canEdit}
                                    value={form.data.category_id || '__none__'}
                                    onValueChange={(value) =>
                                        form.setData(
                                            'category_id',
                                            value === '__none__' ? '' : value,
                                        )
                                    }
                                >
                                    <SelectTrigger id="prod-category">
                                        <SelectValue placeholder="Sin categoría" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="__none__">
                                            Sin categoría
                                        </SelectItem>
                                        {selectableCategories.map((c) => (
                                            <SelectItem
                                                key={c.id}
                                                value={String(c.id)}
                                            >
                                                {c.full_path || c.name}
                                                {!c.is_active
                                                    ? ' (Inactiva)'
                                                    : ''}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError message={form.errors.category_id} />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="prod-brand">Marca</Label>
                                <Select
                                    disabled={!canEdit}
                                    value={form.data.brand_id || '__none__'}
                                    onValueChange={(value) =>
                                        form.setData(
                                            'brand_id',
                                            value === '__none__' ? '' : value,
                                        )
                                    }
                                >
                                    <SelectTrigger id="prod-brand">
                                        <SelectValue placeholder="Sin marca" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="__none__">
                                            Sin marca
                                        </SelectItem>
                                        {selectableBrands.map((b) => (
                                            <SelectItem
                                                key={b.id}
                                                value={String(b.id)}
                                            >
                                                {b.name}
                                                {!b.is_active
                                                    ? ' (Inactiva)'
                                                    : ''}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError message={form.errors.brand_id} />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="prod-barcode">
                                    Código de Barras
                                </Label>
                                <Input
                                    id="prod-barcode"
                                    disabled={!canEdit}
                                    value={form.data.barcode}
                                    onChange={(e) =>
                                        form.setData('barcode', e.target.value)
                                    }
                                    placeholder="EAN-13 / UPC"
                                />
                                <InputError message={form.errors.barcode} />
                            </div>
                        </div>

                        {/* 3. Taxation & Cost */}
                        <div className="rounded-lg border bg-muted/20 p-3.5">
                            <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold">
                                <BadgePercent className="h-4 w-4 text-primary" />
                                Tributación SUNAT y Costo Referencial
                            </div>
                            <div className="grid gap-3 sm:grid-cols-3">
                                <div className="space-y-1.5">
                                    <Label htmlFor="prod-tax">
                                        Afectación IGV
                                    </Label>
                                    <Select
                                        disabled={!canEdit}
                                        value={form.data.tax_classification}
                                        onValueChange={(value) =>
                                            form.setData(
                                                'tax_classification',
                                                value as
                                                    | 'taxable_18'
                                                    | 'exempt'
                                                    | 'unaffected',
                                            )
                                        }
                                    >
                                        <SelectTrigger id="prod-tax">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="taxable_18">
                                                Gravado IGV 18%
                                            </SelectItem>
                                            <SelectItem value="exempt">
                                                Exonerado (0%)
                                            </SelectItem>
                                            <SelectItem value="unaffected">
                                                Inafecto (0%)
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="prod-cost">
                                        Costo de Compra ({currency.symbol})
                                    </Label>
                                    <Input
                                        id="prod-cost"
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        disabled={!canEdit}
                                        value={form.data.cost_price}
                                        onChange={(e) =>
                                            form.setData(
                                                'cost_price',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="0.00"
                                    />
                                    <InputError
                                        message={form.errors.cost_price}
                                    />
                                </div>

                                <div className="flex items-end pb-2">
                                    <div className="flex items-center space-x-2">
                                        <Checkbox
                                            id="prod-inc-tax"
                                            disabled={!canEdit}
                                            checked={
                                                form.data.price_includes_tax
                                            }
                                            onCheckedChange={(checked) =>
                                                form.setData(
                                                    'price_includes_tax',
                                                    Boolean(checked),
                                                )
                                            }
                                        />
                                        <Label
                                            htmlFor="prod-inc-tax"
                                            className="cursor-pointer text-xs"
                                        >
                                            Precios incluyen IGV
                                        </Label>
                                    </div>
                                </div>
                            </div>

                            {taxSummary && (
                                <div className="mt-3 flex flex-wrap gap-4 border-t pt-2.5 text-[11px] text-muted-foreground">
                                    <span>
                                        Base:{' '}
                                        <strong className="text-foreground">
                                            {formatCatalogMoney(
                                                taxSummary.subtotal,
                                                currency,
                                            )}
                                        </strong>
                                    </span>
                                    <span>
                                        IGV:{' '}
                                        <strong className="text-foreground">
                                            {formatCatalogMoney(
                                                taxSummary.tax,
                                                currency,
                                            )}
                                        </strong>
                                    </span>
                                    <span>
                                        Total Venta:{' '}
                                        <strong className="text-foreground">
                                            {formatCatalogMoney(
                                                taxSummary.total,
                                                currency,
                                            )}
                                        </strong>
                                    </span>
                                </div>
                            )}
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="prod-desc">Descripción</Label>
                            <Input
                                id="prod-desc"
                                disabled={!canEdit}
                                value={form.data.description}
                                onChange={(e) =>
                                    form.setData('description', e.target.value)
                                }
                                placeholder="Detalles comerciales o especificaciones breves"
                            />
                        </div>

                        {/* 4. Volume Tier Pricing */}
                        <div className="space-y-2.5 rounded-lg border p-3.5">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold">
                                    Tarifas por Lista y Volumen
                                </span>
                                {canEdit &&
                                    canManagePrices &&
                                    activePriceLists.length > 0 && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="h-7 gap-1 text-xs"
                                            onClick={() =>
                                                setPricesRows((prev) => [
                                                    ...prev,
                                                    {
                                                        price_list_id:
                                                            activePriceLists[0]
                                                                .id,
                                                        min_quantity: 1,
                                                        unit_price: 0,
                                                    },
                                                ])
                                            }
                                        >
                                            <Plus className="h-3 w-3" />
                                            Agregar Tarifa
                                        </Button>
                                    )}
                            </div>

                            {pricesRows.length > 0 ? (
                                <div className="space-y-2">
                                    {pricesRows.map((row, idx) => (
                                        <div
                                            key={idx}
                                            className="grid items-center gap-2 sm:grid-cols-7"
                                        >
                                            <div className="sm:col-span-3">
                                                <Select
                                                    disabled={!canEdit}
                                                    value={String(
                                                        row.price_list_id,
                                                    )}
                                                    onValueChange={(value) => {
                                                        const next = [
                                                            ...pricesRows,
                                                        ];
                                                        next[idx] = {
                                                            ...next[idx],
                                                            price_list_id:
                                                                Number(value),
                                                        };
                                                        setPricesRows(next);
                                                    }}
                                                >
                                                    <SelectTrigger className="h-8 text-xs">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {priceLists.map(
                                                            (pl) => (
                                                                <SelectItem
                                                                    key={pl.id}
                                                                    value={String(
                                                                        pl.id,
                                                                    )}
                                                                >
                                                                    {pl.name} (
                                                                    {
                                                                        pl.currency_code
                                                                    }
                                                                    )
                                                                </SelectItem>
                                                            ),
                                                        )}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="sm:col-span-2">
                                                <Input
                                                    type="number"
                                                    min="0.0001"
                                                    step="0.01"
                                                    disabled={!canEdit}
                                                    className="h-8 text-xs"
                                                    value={row.min_quantity}
                                                    onChange={(e) => {
                                                        const next = [
                                                            ...pricesRows,
                                                        ];
                                                        next[idx] = {
                                                            ...next[idx],
                                                            min_quantity:
                                                                Number(
                                                                    e.target
                                                                        .value,
                                                                ),
                                                        };
                                                        setPricesRows(next);
                                                    }}
                                                    placeholder="Cant. mín."
                                                />
                                            </div>
                                            <div className="sm:col-span-1">
                                                <Input
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    disabled={!canEdit}
                                                    className="h-8 text-xs"
                                                    value={row.unit_price}
                                                    onChange={(e) => {
                                                        const next = [
                                                            ...pricesRows,
                                                        ];
                                                        next[idx] = {
                                                            ...next[idx],
                                                            unit_price: Number(
                                                                e.target.value,
                                                            ),
                                                        };
                                                        setPricesRows(next);
                                                    }}
                                                    placeholder="Precio"
                                                />
                                            </div>
                                            {canEdit && (
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="ghost"
                                                    className="h-8 w-8 text-destructive"
                                                    onClick={() =>
                                                        setPricesRows((prev) =>
                                                            prev.filter(
                                                                (_, i) =>
                                                                    i !== idx,
                                                            ),
                                                        )
                                                    }
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-xs text-muted-foreground">
                                    Sin tarifas registradas aún.
                                </p>
                            )}
                            <InputError message={form.errors.prices} />
                        </div>

                        {/* 5. Packaging Presentations */}
                        <div className="space-y-2.5 rounded-lg border p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="flex items-center gap-1.5 text-xs font-semibold">
                                    <Layers className="h-3.5 w-3.5 text-primary" />
                                    Presentaciones / Empaques
                                </span>
                                {canEdit && selectableUnits.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {PRESENTATION_PRESETS.slice(0, 3).map(
                                            (preset) => (
                                                <Button
                                                    key={preset.label}
                                                    type="button"
                                                    size="sm"
                                                    variant="secondary"
                                                    className="h-6 px-2 text-[10px]"
                                                    onClick={() => {
                                                        const preferredUnit =
                                                            selectableUnits.find(
                                                                (u) =>
                                                                    preset.preferred_unit_codes.includes(
                                                                        u.code,
                                                                    ),
                                                            ) ??
                                                            selectableUnits[0];
                                                        setPresentationsRows(
                                                            (prev) => [
                                                                ...prev,
                                                                {
                                                                    name: preset.name,
                                                                    unit_of_measure_id:
                                                                        preferredUnit.id,
                                                                    conversion_factor:
                                                                        preset.conversion_factor,
                                                                    barcode: '',
                                                                    unit_price:
                                                                        '',
                                                                    is_active: true,
                                                                },
                                                            ],
                                                        );
                                                    }}
                                                >
                                                    + {preset.label}
                                                </Button>
                                            ),
                                        )}
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="h-7 gap-1 text-xs"
                                            onClick={() =>
                                                setPresentationsRows((prev) => [
                                                    ...prev,
                                                    {
                                                        name: '',
                                                        unit_of_measure_id:
                                                            selectableUnits[0]
                                                                .id,
                                                        conversion_factor: 1,
                                                        barcode: '',
                                                        unit_price: '',
                                                        is_active: true,
                                                    },
                                                ])
                                            }
                                        >
                                            <Plus className="h-3 w-3" />
                                            Agregar Empaque
                                        </Button>
                                    </div>
                                )}
                            </div>

                            {form.data.item_type === 'service' && (
                                <p className="text-[11px] text-muted-foreground">
                                    Nota: Los servicios intangibles generalmente no
                                    requieren presentaciones físicas.
                                </p>
                            )}

                            {presentationsRows.length > 0 ? (
                                <div className="space-y-2">
                                    {presentationsRows.map((pres, idx) => {
                                        const baseUnitCode =
                                            selectableUnits.find(
                                                (u) =>
                                                    String(u.id) ===
                                                    form.data.unit_of_measure_id,
                                            )?.code ?? 'UND';

                                        return (
                                            <div
                                                key={idx}
                                                className="space-y-1 rounded-md border bg-muted/15 p-2"
                                            >
                                                <div className="grid items-center gap-2 sm:grid-cols-12">
                                                    <Input
                                                        disabled={!canEdit}
                                                        className="h-8 text-xs sm:col-span-3"
                                                        value={pres.name}
                                                        onChange={(e) => {
                                                            const next = [
                                                                ...presentationsRows,
                                                            ];
                                                            next[idx] = {
                                                                ...next[idx],
                                                                name: e.target
                                                                    .value,
                                                            };
                                                            setPresentationsRows(
                                                                next,
                                                            );
                                                        }}
                                                        placeholder="Ej. Caja x 12"
                                                    />
                                                    <div className="sm:col-span-2">
                                                        <Select
                                                            disabled={!canEdit}
                                                            value={String(
                                                                pres.unit_of_measure_id,
                                                            )}
                                                            onValueChange={(
                                                                value,
                                                            ) => {
                                                                const next = [
                                                                    ...presentationsRows,
                                                                ];
                                                                next[idx] = {
                                                                    ...next[
                                                                        idx
                                                                    ],
                                                                    unit_of_measure_id:
                                                                        Number(
                                                                            value,
                                                                        ),
                                                                };
                                                                setPresentationsRows(
                                                                    next,
                                                                );
                                                            }}
                                                        >
                                                            <SelectTrigger className="h-8 text-xs">
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                {selectableUnits.map(
                                                                    (u) => (
                                                                        <SelectItem
                                                                            key={
                                                                                u.id
                                                                            }
                                                                            value={String(
                                                                                u.id,
                                                                            )}
                                                                        >
                                                                            {
                                                                                u.code
                                                                            }
                                                                        </SelectItem>
                                                                    ),
                                                                )}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                    <Input
                                                        type="number"
                                                        min="0.0001"
                                                        step="0.01"
                                                        disabled={!canEdit}
                                                        className="h-8 text-xs sm:col-span-2"
                                                        value={
                                                            pres.conversion_factor
                                                        }
                                                        onChange={(e) => {
                                                            const next = [
                                                                ...presentationsRows,
                                                            ];
                                                            next[idx] = {
                                                                ...next[idx],
                                                                conversion_factor:
                                                                    Number(
                                                                        e.target
                                                                            .value,
                                                                    ),
                                                            };
                                                            setPresentationsRows(
                                                                next,
                                                            );
                                                        }}
                                                        placeholder="Factor"
                                                    />
                                                    <Input
                                                        disabled={!canEdit}
                                                        className="h-8 font-mono text-xs sm:col-span-2"
                                                        value={pres.barcode}
                                                        onChange={(e) => {
                                                            const next = [
                                                                ...presentationsRows,
                                                            ];
                                                            next[idx] = {
                                                                ...next[idx],
                                                                barcode:
                                                                    e.target
                                                                        .value,
                                                            };
                                                            setPresentationsRows(
                                                                next,
                                                            );
                                                        }}
                                                        placeholder="Cód. barras"
                                                    />
                                                    <Input
                                                        type="number"
                                                        min="0"
                                                        step="0.01"
                                                        disabled={!canEdit}
                                                        className="h-8 text-xs sm:col-span-2"
                                                        value={pres.unit_price}
                                                        onChange={(e) => {
                                                            const next = [
                                                                ...presentationsRows,
                                                            ];
                                                            next[idx] = {
                                                                ...next[idx],
                                                                unit_price:
                                                                    e.target
                                                                        .value,
                                                            };
                                                            setPresentationsRows(
                                                                next,
                                                            );
                                                        }}
                                                        placeholder="Precio fijo"
                                                    />
                                                    {canEdit && (
                                                        <Button
                                                            type="button"
                                                            size="icon"
                                                            variant="ghost"
                                                            className="h-8 w-8 text-destructive sm:col-span-1"
                                                            onClick={() =>
                                                                setPresentationsRows(
                                                                    (prev) =>
                                                                        prev.filter(
                                                                            (
                                                                                _,
                                                                                i,
                                                                            ) =>
                                                                                i !==
                                                                                idx,
                                                                        ),
                                                                )
                                                            }
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </Button>
                                                    )}
                                                </div>
                                                <div className="text-[10px] text-muted-foreground">
                                                    Equivalencia: 1{' '}
                                                    {pres.name || 'empaque'} ={' '}
                                                    {pres.conversion_factor ||
                                                        1}{' '}
                                                    {baseUnitCode}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <p className="text-xs text-muted-foreground">
                                    Sin presentaciones adicionales configuradas.
                                </p>
                            )}
                            <InputError message={form.errors.presentations} />
                        </div>

                        {/* 6. Dynamic Multi-Industry Attributes */}
                        <div className="space-y-2.5 rounded-lg border p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="flex items-center gap-1.5 text-xs font-semibold">
                                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                                    Atributos Técnicos / Ficha Multi-Rubro
                                </span>
                                {canEdit && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-7 gap-1 text-xs"
                                        onClick={() =>
                                            setAttributeRows((prev) => [
                                                ...prev,
                                                { key: '', value: '' },
                                            ])
                                        }
                                    >
                                        <Plus className="h-3 w-3" />
                                        Agregar Atributo
                                    </Button>
                                )}
                            </div>

                            {canEdit && (
                                <div className="flex flex-wrap gap-1.5">
                                    {INDUSTRY_ATTRIBUTE_PRESETS.map(
                                        (preset) => (
                                            <Button
                                                key={preset.id}
                                                type="button"
                                                size="sm"
                                                variant="secondary"
                                                className="h-6 px-2 text-[10px]"
                                                onClick={() =>
                                                    applyIndustryPreset(
                                                        preset.id,
                                                    )
                                                }
                                            >
                                                + {preset.label}
                                            </Button>
                                        ),
                                    )}
                                </div>
                            )}

                            {attributeRows.length > 0 && (
                                <div className="space-y-2">
                                    {attributeRows.map((attr, idx) => (
                                        <div
                                            key={idx}
                                            className="grid items-center gap-2 sm:grid-cols-11"
                                        >
                                            <Input
                                                disabled={!canEdit}
                                                className="h-8 text-xs sm:col-span-5"
                                                value={attr.key}
                                                onChange={(e) => {
                                                    const next = [
                                                        ...attributeRows,
                                                    ];
                                                    next[idx] = {
                                                        ...next[idx],
                                                        key: e.target.value,
                                                    };
                                                    setAttributeRows(next);
                                                }}
                                                placeholder="Ej. color, talla, garantia"
                                            />
                                            <Input
                                                disabled={!canEdit}
                                                className="h-8 text-xs sm:col-span-5"
                                                value={attr.value}
                                                onChange={(e) => {
                                                    const next = [
                                                        ...attributeRows,
                                                    ];
                                                    next[idx] = {
                                                        ...next[idx],
                                                        value: e.target.value,
                                                    };
                                                    setAttributeRows(next);
                                                }}
                                                placeholder="Valor"
                                            />
                                            {canEdit && (
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="ghost"
                                                    className="h-8 w-8 text-destructive sm:col-span-1"
                                                    onClick={() =>
                                                        setAttributeRows(
                                                            (prev) =>
                                                                prev.filter(
                                                                    (_, i) =>
                                                                        i !==
                                                                        idx,
                                                                ),
                                                        )
                                                    }
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* 7. Product Gallery (Create & Edit Modes) */}
                        <div className="space-y-3 rounded-lg border p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="flex items-center gap-1.5 text-xs font-semibold">
                                    <ImageIcon className="h-3.5 w-3.5 text-primary" />
                                    Galería de Imágenes (JPEG, PNG, WEBP)
                                </span>
                                {canEdit && (
                                    <div>
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            multiple
                                            accept="image/jpeg,image/png,image/webp"
                                            className="hidden"
                                            onChange={(e) =>
                                                void handleUploadImages(
                                                    e.target.files,
                                                )
                                            }
                                        />
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="h-7 gap-1 text-xs"
                                            disabled={uploadingImage}
                                            onClick={() =>
                                                fileInputRef.current?.click()
                                            }
                                        >
                                            {uploadingImage ? (
                                                <Loader2 className="h-3 w-3 animate-spin" />
                                            ) : (
                                                <Upload className="h-3 w-3" />
                                            )}
                                            {editingProduct
                                                ? 'Subir Imágenes'
                                                : 'Seleccionar Imágenes'}
                                        </Button>
                                    </div>
                                )}
                            </div>

                            {editingProduct ? (
                                editingProduct.images.length > 0 ? (
                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                        {editingProduct.images.map((img) => (
                                            <div
                                                key={img.id}
                                                className="overflow-hidden rounded-lg border bg-background"
                                            >
                                                <img
                                                    src={img.url}
                                                    alt={
                                                        img.alt_text ||
                                                        editingProduct.name
                                                    }
                                                    className="h-24 w-full object-cover"
                                                />
                                                <div className="flex items-center justify-between gap-1 p-1.5">
                                                    {img.is_primary ? (
                                                        <Badge className="text-[10px]">
                                                            Principal
                                                        </Badge>
                                                    ) : canEdit ? (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            className="h-6 px-1.5 text-[10px]"
                                                            onClick={() =>
                                                                handleSetPrimaryImage(
                                                                    img.id,
                                                                )
                                                            }
                                                        >
                                                            <Star className="mr-0.5 h-3 w-3" />
                                                            Principal
                                                        </Button>
                                                    ) : (
                                                        <span />
                                                    )}

                                                    {canEdit && (
                                                        <Button
                                                            type="button"
                                                            size="icon"
                                                            variant="ghost"
                                                            className="h-6 w-6 text-destructive"
                                                            onClick={() =>
                                                                setDeletingImageId(
                                                                    img.id,
                                                                )
                                                            }
                                                        >
                                                            <Trash2 className="h-3 w-3" />
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-xs text-muted-foreground">
                                        Este producto aún no tiene imágenes.
                                    </p>
                                )
                            ) : stagedImages.length > 0 ? (
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                    {stagedImages.map((img, idx) => (
                                        <div
                                            key={img.previewUrl}
                                            className="overflow-hidden rounded-lg border bg-background"
                                        >
                                            <img
                                                src={img.previewUrl}
                                                alt={`Previsualización ${idx + 1}`}
                                                className="h-24 w-full object-cover"
                                            />
                                            <div className="flex items-center justify-between gap-1 p-1.5">
                                                {stagedPrimaryIndex === idx ? (
                                                    <Badge className="text-[10px]">
                                                        Principal
                                                    </Badge>
                                                ) : (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-6 px-1.5 text-[10px]"
                                                        onClick={() =>
                                                            setStagedPrimaryIndex(
                                                                idx,
                                                            )
                                                        }
                                                    >
                                                        <Star className="mr-0.5 h-3 w-3" />
                                                        Principal
                                                    </Button>
                                                )}

                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="ghost"
                                                    className="h-6 w-6 text-destructive"
                                                    onClick={() =>
                                                        removeStagedImage(idx)
                                                    }
                                                >
                                                    <Trash2 className="h-3 w-3" />
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-xs text-muted-foreground">
                                    Opcional: selecciona hasta{' '}
                                    {MAX_CREATE_IMAGES} imágenes para publicar
                                    este producto desde el inicio.
                                </p>
                            )}
                        </div>

                        <DialogFooter className="gap-2 pt-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => onOpenChange(false)}
                            >
                                Cancelar
                            </Button>
                            {canEdit && (
                                <Button
                                    type="submit"
                                    disabled={
                                        form.processing || submittingMultipart
                                    }
                                    className="gap-1.5"
                                >
                                    {form.processing || submittingMultipart ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Save className="h-4 w-4" />
                                    )}
                                    {editingProduct
                                        ? 'Guardar Cambios'
                                        : 'Registrar Producto'}
                                </Button>
                            )}
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Delete Image Confirmation Dialog */}
            <Dialog
                open={deletingImageId !== null}
                onOpenChange={(isOpen) => !isOpen && setDeletingImageId(null)}
            >
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Eliminar Imagen</DialogTitle>
                        <DialogDescription>
                            ¿Confirmas eliminar esta imagen de la galería del
                            producto?
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDeletingImageId(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={confirmDeleteImage}
                        >
                            Eliminar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
