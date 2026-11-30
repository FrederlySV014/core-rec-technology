import { router } from '@inertiajs/react';
import {
    Grid2x2Plus,
    Image as ImageIcon,
    Layers,
    Loader2,
    Plus,
    Sparkles,
    Star,
    Trash2,
    Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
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
import { bulk as bulkVariantsRoute } from '@/routes/company/catalog/products/variants';
import {
    INDUSTRY_ATTRIBUTE_PRESETS,
    normalizeSkuSegment,
    PRESENTATION_PRESETS,
    VARIANT_AXIS_PRESETS,
} from './industry-presets';
import {
    type BrandItem,
    type CatalogCurrency,
    type CategoryItem,
    type PriceListItem,
    type UnitItem,
} from './types';

interface VariantMatrixDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companySlug: string;
    currency: CatalogCurrency;
    categories: CategoryItem[];
    brands: BrandItem[];
    units: UnitItem[];
    priceLists: PriceListItem[];
}

interface MatrixVariantRow {
    key: string;
    included: boolean;
    sku: string;
    name: string;
    barcode: string;
    cost_price: string;
    unit_price: string;
    attributes: Record<string, string>;
}

interface StagedImageItem {
    file: File;
    previewUrl: string;
}

interface SharedPresentationRow {
    name: string;
    unit_of_measure_id: number;
    conversion_factor: number;
    unit_price: string;
    is_active: boolean;
}

interface SharedAttributeRow {
    key: string;
    value: string;
}

const MAX_SHARED_IMAGES = 6;
const MAX_MATRIX_VARIANTS = 50;

function splitValues(raw: string): string[] {
    const seen = new Set<string>();
    const result: string[] = [];

    for (const part of raw.split(',')) {
        const clean = part.trim();
        const lower = clean.toLowerCase();
        if (clean !== '' && !seen.has(lower)) {
            seen.add(lower);
            result.push(clean);
        }
    }

    return result;
}

export function VariantMatrixDialog({
    open,
    onOpenChange,
    companySlug,
    currency,
    categories,
    brands,
    units,
    priceLists,
}: VariantMatrixDialogProps) {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const stagedImagesRef = useRef<StagedImageItem[]>([]);

    const activeCategories = useMemo(
        () => categories.filter((c) => c.is_active),
        [categories],
    );
    const activeBrands = useMemo(
        () => brands.filter((b) => b.is_active),
        [brands],
    );
    const activeUnits = useMemo(
        () => units.filter((u) => u.is_active),
        [units],
    );
    const activePriceLists = useMemo(
        () => priceLists.filter((pl) => pl.is_active),
        [priceLists],
    );

    const [skuPrefix, setSkuPrefix] = useState('');
    const [baseName, setBaseName] = useState('');
    const [variantGroup, setVariantGroup] = useState('');
    const [itemType, setItemType] = useState<'standard' | 'service'>('standard');
    const [taxClassification, setTaxClassification] = useState<
        'taxable_18' | 'exempt' | 'unaffected'
    >('taxable_18');
    const [priceIncludesTax, setPriceIncludesTax] = useState(true);
    const [categoryId, setCategoryId] = useState('');
    const [brandId, setBrandId] = useState('');
    const [unitOfMeasureId, setUnitOfMeasureId] = useState('');
    const [priceListId, setPriceListId] = useState('');
    const [defaultCostPrice, setDefaultCostPrice] = useState('');
    const [defaultUnitPrice, setDefaultUnitPrice] = useState('');
    const [description, setDescription] = useState('');

    const [axis1Name, setAxis1Name] = useState('talla');
    const [axis1Values, setAxis1Values] = useState('S, M, L');
    const [axis2Name, setAxis2Name] = useState('');
    const [axis2Values, setAxis2Values] = useState('');

    const [sharedAttributes, setSharedAttributes] = useState<
        SharedAttributeRow[]
    >([]);
    const [presentations, setPresentations] = useState<SharedPresentationRow[]>(
        [],
    );
    const [stagedImages, setStagedImages] = useState<StagedImageItem[]>([]);
    const [primaryImageIndex, setPrimaryImageIndex] = useState(0);
    const [matrixRows, setMatrixRows] = useState<MatrixVariantRow[]>([]);
    const [submitting, setSubmitting] = useState(false);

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

    useEffect(() => {
        if (!open) {
            return;
        }

        const defaultUnit =
            activeUnits.find((u) => u.code === 'NIU') ?? activeUnits[0];
        const defaultList =
            activePriceLists.find((pl) => pl.is_default) ?? activePriceLists[0];

        setSkuPrefix('');
        setBaseName('');
        setVariantGroup('');
        setItemType('standard');
        setTaxClassification('taxable_18');
        setPriceIncludesTax(true);
        setCategoryId('');
        setBrandId('');
        setUnitOfMeasureId(defaultUnit ? String(defaultUnit.id) : '');
        setPriceListId(defaultList ? String(defaultList.id) : '');
        setDefaultCostPrice('');
        setDefaultUnitPrice('');
        setDescription('');
        setAxis1Name('talla');
        setAxis1Values('S, M, L');
        setAxis2Name('');
        setAxis2Values('');
        setSharedAttributes([]);
        setPresentations([]);
        setStagedImages((prev) => {
            for (const item of prev) {
                URL.revokeObjectURL(item.previewUrl);
            }
            return [];
        });
        setPrimaryImageIndex(0);
    }, [open, activeUnits, activePriceLists]);

    // Regenerate cartesian matrix when axes, prefix, baseName, or default prices change
    useEffect(() => {
        if (!open) {
            return;
        }

        const vals1 = splitValues(axis1Values);
        const vals2 = splitValues(axis2Values);
        const cleanAxis1 = axis1Name.trim() || 'variante';
        const cleanAxis2 = axis2Name.trim();
        const prefix = normalizeSkuSegment(skuPrefix || baseName || 'VAR');
        const cleanBase = baseName.trim() || 'Producto';

        const combinations: Array<{
            labelParts: string[];
            skuParts: string[];
            attrs: Record<string, string>;
        }> = [];

        if (vals1.length > 0 && cleanAxis2 !== '' && vals2.length > 0) {
            for (const v1 of vals1) {
                for (const v2 of vals2) {
                    combinations.push({
                        labelParts: [v1, v2],
                        skuParts: [
                            normalizeSkuSegment(v1),
                            normalizeSkuSegment(v2),
                        ],
                        attrs: { [cleanAxis1]: v1, [cleanAxis2]: v2 },
                    });
                }
            }
        } else {
            for (const v1 of vals1) {
                combinations.push({
                    labelParts: [v1],
                    skuParts: [normalizeSkuSegment(v1)],
                    attrs: { [cleanAxis1]: v1 },
                });
            }
        }

        const limited = combinations.slice(0, MAX_MATRIX_VARIANTS);

        setMatrixRows((prev) => {
            const prevByKey = new Map(prev.map((row) => [row.key, row]));

            return limited.map((combo, index) => {
                const key = combo.labelParts.join('::');
                const existing = prevByKey.get(key);
                const suffix = combo.skuParts.filter(Boolean).join('-') || String(index + 1);

                return {
                    key,
                    included: existing?.included ?? true,
                    sku: `${prefix}-${suffix}`,
                    name: `${cleanBase} — ${combo.labelParts.join(' / ')}`,
                    barcode: existing?.barcode ?? '',
                    cost_price: existing?.cost_price ?? defaultCostPrice,
                    unit_price: existing?.unit_price ?? defaultUnitPrice,
                    attributes: combo.attrs,
                };
            });
        });
    }, [
        open,
        skuPrefix,
        baseName,
        axis1Name,
        axis1Values,
        axis2Name,
        axis2Values,
        defaultCostPrice,
        defaultUnitPrice,
    ]);

    const handleSelectImages = (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) {
            return;
        }

        const validFiles: StagedImageItem[] = [];
        for (const file of Array.from(fileList)) {
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
                toast.error(
                    `El archivo "${file.name}" no es JPEG, PNG o WEBP.`,
                );
                continue;
            }
            if (file.size > 5 * 1024 * 1024) {
                toast.error(`La imagen "${file.name}" supera los 5MB.`);
                continue;
            }
            validFiles.push({
                file,
                previewUrl: URL.createObjectURL(file),
            });
        }

        if (validFiles.length === 0) {
            return;
        }

        setStagedImages((prev) => {
            const available = Math.max(0, MAX_SHARED_IMAGES - prev.length);
            const accepted = validFiles.slice(0, available);
            for (const rejected of validFiles.slice(available)) {
                URL.revokeObjectURL(rejected.previewUrl);
            }
            if (validFiles.length > available) {
                toast.error(
                    `Máximo ${MAX_SHARED_IMAGES} imágenes compartidas permitidas.`,
                );
            }
            return [...prev, ...accepted];
        });

        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const removeStagedImage = (idx: number) => {
        setStagedImages((prev) => {
            const target = prev[idx];
            if (target) {
                URL.revokeObjectURL(target.previewUrl);
            }
            const next = prev.filter((_, i) => i !== idx);
            setPrimaryImageIndex((current) => {
                if (next.length === 0) {
                    return 0;
                }
                if (current === idx) {
                    return 0;
                }
                if (current > idx) {
                    return current - 1;
                }
                return current;
            });
            return next;
        });
    };

    const applyIndustryPreset = (presetId: string) => {
        const preset = INDUSTRY_ATTRIBUTE_PRESETS.find((p) => p.id === presetId);
        if (!preset) {
            return;
        }

        setSharedAttributes((prev) => {
            const existingKeys = new Set(
                prev.map((row) => row.key.trim().toLowerCase()),
            );
            const additions = preset.fields
                .filter((field) => !existingKeys.has(field.key.toLowerCase()))
                .map((field) => ({ key: field.key, value: '' }));

            if (additions.length === 0) {
                return prev;
            }

            return [...prev, ...additions];
        });
    };

    const includedVariants = matrixRows.filter((r) => r.included);

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();

        if (!baseName.trim()) {
            toast.error('Ingresa el nombre base del producto.');
            return;
        }
        if (!unitOfMeasureId) {
            toast.error('Selecciona una unidad de medida base.');
            return;
        }
        if (includedVariants.length === 0) {
            toast.error('Debes incluir al menos una variante en la matriz.');
            return;
        }

        const sharedAttrRecord: Record<string, string> = {};
        for (const row of sharedAttributes) {
            const k = row.key.trim();
            if (k !== '' && row.value.trim() !== '') {
                sharedAttrRecord[k] = row.value.trim();
            }
        }

        const payloadVariants = includedVariants.map((row) => ({
            sku: row.sku.trim().toUpperCase(),
            name: row.name.trim(),
            barcode: row.barcode.trim() || null,
            cost_price: row.cost_price === '' ? null : Number(row.cost_price),
            unit_price: row.unit_price === '' ? null : Number(row.unit_price),
            attributes: row.attributes,
        }));

        const payloadPresentations = presentations
            .filter((p) => p.name.trim() !== '')
            .map((p) => ({
                name: p.name.trim(),
                unit_of_measure_id: Number(p.unit_of_measure_id),
                conversion_factor: Number(p.conversion_factor),
                unit_price: p.unit_price === '' ? null : Number(p.unit_price),
                is_active: p.is_active,
            }));

        setSubmitting(true);

        router.post(
            bulkVariantsRoute.url(companySlug),
            {
                base_name: baseName.trim(),
                variant_group: variantGroup.trim() || baseName.trim(),
                item_type: itemType,
                tax_classification: taxClassification,
                price_includes_tax: priceIncludesTax,
                description: description.trim() || null,
                category_id: categoryId ? Number(categoryId) : null,
                brand_id: brandId ? Number(brandId) : null,
                unit_of_measure_id: Number(unitOfMeasureId),
                price_list_id: priceListId ? Number(priceListId) : null,
                shared_attributes: JSON.stringify(sharedAttrRecord),
                presentations: JSON.stringify(payloadPresentations),
                variants: JSON.stringify(payloadVariants),
                images: stagedImages.map((item) => item.file),
                primary_image_index: primaryImageIndex,
            },
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        `Se registraron ${payloadVariants.length} variantes exitosamente.`,
                    );
                    onOpenChange(false);
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudieron crear las variantes. Verifica los SKUs o códigos de barras.',
                    );
                },
                onFinish: () => setSubmitting(false),
            },
        );
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
                <form onSubmit={handleSubmit} className="space-y-5">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Grid2x2Plus className="h-5 w-5 text-primary" />
                            Generar Variantes en Lote (Matriz Multi-SKU)
                        </DialogTitle>
                        <DialogDescription>
                            Crea múltiples SKUs independientes (ej. Talla × Color
                            o Capacidad) compartiendo categoría, marca,
                            presentaciones e imágenes clonadas automáticamente.
                        </DialogDescription>
                    </DialogHeader>

                    {/* 1. Shared Base Info */}
                    <div className="grid gap-3 sm:grid-cols-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="var-sku-prefix">Prefijo SKU</Label>
                            <Input
                                id="var-sku-prefix"
                                value={skuPrefix}
                                onChange={(e) =>
                                    setSkuPrefix(e.target.value.toUpperCase())
                                }
                                placeholder="POLO-PIMA"
                            />
                        </div>

                        <div className="space-y-1.5 sm:col-span-2">
                            <Label htmlFor="var-base-name">
                                Nombre Base del Producto{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="var-base-name"
                                value={baseName}
                                onChange={(e) => setBaseName(e.target.value)}
                                placeholder="Ej. Polo Algodón Pima"
                                required
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="var-group">
                                Grupo de Variante (Opcional)
                            </Label>
                            <Input
                                id="var-group"
                                value={variantGroup}
                                onChange={(e) =>
                                    setVariantGroup(e.target.value)
                                }
                                placeholder="Por defecto: nombre base"
                            />
                        </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="var-unit">
                                Unidad Base{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Select
                                value={unitOfMeasureId}
                                onValueChange={setUnitOfMeasureId}
                            >
                                <SelectTrigger id="var-unit">
                                    <SelectValue placeholder="Seleccionar" />
                                </SelectTrigger>
                                <SelectContent>
                                    {activeUnits.map((u) => (
                                        <SelectItem
                                            key={u.id}
                                            value={String(u.id)}
                                        >
                                            {u.code} — {u.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="var-cat">Categoría</Label>
                            <Select
                                value={categoryId || '__none__'}
                                onValueChange={(v) =>
                                    setCategoryId(v === '__none__' ? '' : v)
                                }
                            >
                                <SelectTrigger id="var-cat">
                                    <SelectValue placeholder="Sin categoría" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="__none__">
                                        Sin categoría
                                    </SelectItem>
                                    {activeCategories.map((c) => (
                                        <SelectItem
                                            key={c.id}
                                            value={String(c.id)}
                                        >
                                            {c.full_path || c.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="var-brand">Marca</Label>
                            <Select
                                value={brandId || '__none__'}
                                onValueChange={(v) =>
                                    setBrandId(v === '__none__' ? '' : v)
                                }
                            >
                                <SelectTrigger id="var-brand">
                                    <SelectValue placeholder="Sin marca" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="__none__">
                                        Sin marca
                                    </SelectItem>
                                    {activeBrands.map((b) => (
                                        <SelectItem
                                            key={b.id}
                                            value={String(b.id)}
                                        >
                                            {b.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="var-type">Tipo</Label>
                            <Select
                                value={itemType}
                                onValueChange={(v) =>
                                    setItemType(v as 'standard' | 'service')
                                }
                            >
                                <SelectTrigger id="var-type">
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
                        </div>
                    </div>

                    <div className="grid gap-3 rounded-lg border bg-muted/20 p-3.5 sm:grid-cols-5">
                        <div className="space-y-1.5">
                            <Label htmlFor="var-tax">Afectación IGV</Label>
                            <Select
                                value={taxClassification}
                                onValueChange={(v) =>
                                    setTaxClassification(
                                        v as
                                            | 'taxable_18'
                                            | 'exempt'
                                            | 'unaffected',
                                    )
                                }
                            >
                                <SelectTrigger id="var-tax">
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
                            <Label htmlFor="var-price-list">
                                Lista de Precios
                            </Label>
                            <Select
                                value={priceListId || '__none__'}
                                onValueChange={(v) =>
                                    setPriceListId(v === '__none__' ? '' : v)
                                }
                            >
                                <SelectTrigger id="var-price-list">
                                    <SelectValue placeholder="Sin lista" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="__none__">
                                        Predeterminada
                                    </SelectItem>
                                    {activePriceLists.map((pl) => (
                                        <SelectItem
                                            key={pl.id}
                                            value={String(pl.id)}
                                        >
                                            {pl.name} ({pl.currency_code})
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="var-cost">
                                Costo Base ({currency.symbol})
                            </Label>
                            <Input
                                id="var-cost"
                                type="number"
                                step="0.01"
                                min="0"
                                value={defaultCostPrice}
                                onChange={(e) =>
                                    setDefaultCostPrice(e.target.value)
                                }
                                placeholder="0.00"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="var-price">
                                Precio Venta ({currency.symbol})
                            </Label>
                            <Input
                                id="var-price"
                                type="number"
                                step="0.01"
                                min="0"
                                value={defaultUnitPrice}
                                onChange={(e) =>
                                    setDefaultUnitPrice(e.target.value)
                                }
                                placeholder="0.00"
                            />
                        </div>

                        <div className="flex items-end pb-2">
                            <div className="flex items-center space-x-2">
                                <Checkbox
                                    id="var-inc-tax"
                                    checked={priceIncludesTax}
                                    onCheckedChange={(checked) =>
                                        setPriceIncludesTax(Boolean(checked))
                                    }
                                />
                                <Label
                                    htmlFor="var-inc-tax"
                                    className="cursor-pointer text-xs"
                                >
                                    Incluye IGV
                                </Label>
                            </div>
                        </div>
                    </div>

                    {/* 2. Variant Axes */}
                    <div className="space-y-3 rounded-lg border p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold">
                                Ejes de Combinación (hasta 2 ejes, máx.{' '}
                                {MAX_MATRIX_VARIANTS} SKUs)
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                                {VARIANT_AXIS_PRESETS.map((preset) => (
                                    <Button
                                        key={preset.id}
                                        type="button"
                                        size="sm"
                                        variant="secondary"
                                        className="h-6 px-2 text-[11px]"
                                        onClick={() => {
                                            if (
                                                axis1Name.trim() === '' ||
                                                axis1Name.trim() ===
                                                    preset.axisName
                                            ) {
                                                setAxis1Name(preset.axisName);
                                                setAxis1Values(
                                                    preset.valuesText,
                                                );
                                            } else {
                                                setAxis2Name(preset.axisName);
                                                setAxis2Values(
                                                    preset.valuesText,
                                                );
                                            }
                                        }}
                                    >
                                        {preset.label}
                                    </Button>
                                ))}
                            </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="grid gap-2 rounded-md border bg-muted/20 p-2.5 sm:grid-cols-3">
                                <div className="space-y-1">
                                    <Label className="text-[11px]">
                                        Eje 1 (Atributo)
                                    </Label>
                                    <Input
                                        className="h-8 text-xs"
                                        value={axis1Name}
                                        onChange={(e) =>
                                            setAxis1Name(e.target.value)
                                        }
                                        placeholder="Ej. talla"
                                    />
                                </div>
                                <div className="space-y-1 sm:col-span-2">
                                    <Label className="text-[11px]">
                                        Valores separados por coma
                                    </Label>
                                    <Input
                                        className="h-8 text-xs"
                                        value={axis1Values}
                                        onChange={(e) =>
                                            setAxis1Values(e.target.value)
                                        }
                                        placeholder="S, M, L, XL"
                                    />
                                </div>
                            </div>

                            <div className="grid gap-2 rounded-md border bg-muted/20 p-2.5 sm:grid-cols-3">
                                <div className="space-y-1">
                                    <Label className="text-[11px]">
                                        Eje 2 (Opcional)
                                    </Label>
                                    <Input
                                        className="h-8 text-xs"
                                        value={axis2Name}
                                        onChange={(e) =>
                                            setAxis2Name(e.target.value)
                                        }
                                        placeholder="Ej. color"
                                    />
                                </div>
                                <div className="space-y-1 sm:col-span-2">
                                    <Label className="text-[11px]">
                                        Valores separados por coma
                                    </Label>
                                    <Input
                                        className="h-8 text-xs"
                                        value={axis2Values}
                                        onChange={(e) =>
                                            setAxis2Values(e.target.value)
                                        }
                                        placeholder="Negro, Blanco"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* 3. Shared Attributes, Presentations & Images */}
                    <div className="grid gap-4 lg:grid-cols-2">
                        <div className="space-y-2.5 rounded-lg border p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="flex items-center gap-1.5 text-xs font-semibold">
                                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                                    Atributos Compartidos (Multi-Rubro)
                                </span>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 gap-1 text-xs"
                                    onClick={() =>
                                        setSharedAttributes((prev) => [
                                            ...prev,
                                            { key: '', value: '' },
                                        ])
                                    }
                                >
                                    <Plus className="h-3 w-3" />
                                    Agregar
                                </Button>
                            </div>

                            <div className="flex flex-wrap gap-1">
                                {INDUSTRY_ATTRIBUTE_PRESETS.map((preset) => (
                                    <Button
                                        key={preset.id}
                                        type="button"
                                        size="sm"
                                        variant="secondary"
                                        className="h-6 px-2 text-[10px]"
                                        onClick={() =>
                                            applyIndustryPreset(preset.id)
                                        }
                                    >
                                        + {preset.label}
                                    </Button>
                                ))}
                            </div>

                            {sharedAttributes.length > 0 && (
                                <div className="space-y-1.5">
                                    {sharedAttributes.map((attr, idx) => (
                                        <div
                                            key={idx}
                                            className="grid grid-cols-11 items-center gap-1.5"
                                        >
                                            <Input
                                                className="col-span-5 h-7 text-xs"
                                                value={attr.key}
                                                onChange={(e) => {
                                                    const next = [
                                                        ...sharedAttributes,
                                                    ];
                                                    next[idx] = {
                                                        ...next[idx],
                                                        key: e.target.value,
                                                    };
                                                    setSharedAttributes(next);
                                                }}
                                                placeholder="Clave"
                                            />
                                            <Input
                                                className="col-span-5 h-7 text-xs"
                                                value={attr.value}
                                                onChange={(e) => {
                                                    const next = [
                                                        ...sharedAttributes,
                                                    ];
                                                    next[idx] = {
                                                        ...next[idx],
                                                        value: e.target.value,
                                                    };
                                                    setSharedAttributes(next);
                                                }}
                                                placeholder="Valor"
                                            />
                                            <Button
                                                type="button"
                                                size="icon"
                                                variant="ghost"
                                                className="col-span-1 h-7 w-7 text-destructive"
                                                onClick={() =>
                                                    setSharedAttributes(
                                                        (prev) =>
                                                            prev.filter(
                                                                (_, i) =>
                                                                    i !== idx,
                                                            ),
                                                    )
                                                }
                                            >
                                                <Trash2 className="h-3 w-3" />
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="space-y-2.5 rounded-lg border p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="flex items-center gap-1.5 text-xs font-semibold">
                                    <Layers className="h-3.5 w-3.5 text-primary" />
                                    Empaques Compartidos
                                </span>
                                <div className="flex flex-wrap gap-1">
                                    {PRESENTATION_PRESETS.slice(0, 3).map(
                                        (preset) => (
                                            <Button
                                                key={preset.label}
                                                type="button"
                                                size="sm"
                                                variant="secondary"
                                                className="h-6 px-2 text-[10px]"
                                                disabled={
                                                    activeUnits.length === 0
                                                }
                                                onClick={() => {
                                                    const preferredUnit =
                                                        activeUnits.find((u) =>
                                                            preset.preferred_unit_codes.includes(
                                                                u.code,
                                                            ),
                                                        ) ?? activeUnits[0];
                                                    if (!preferredUnit) {
                                                        return;
                                                    }
                                                    setPresentations((prev) => [
                                                        ...prev,
                                                        {
                                                            name: preset.name,
                                                            unit_of_measure_id:
                                                                preferredUnit.id,
                                                            conversion_factor:
                                                                preset.conversion_factor,
                                                            unit_price: '',
                                                            is_active: true,
                                                        },
                                                    ]);
                                                }}
                                            >
                                                + {preset.label}
                                            </Button>
                                        ),
                                    )}
                                </div>
                            </div>

                            {presentations.length > 0 ? (
                                <div className="space-y-1.5">
                                    {presentations.map((pres, idx) => (
                                        <div
                                            key={idx}
                                            className="grid grid-cols-12 items-center gap-1.5"
                                        >
                                            <Input
                                                className="col-span-4 h-7 text-xs"
                                                value={pres.name}
                                                onChange={(e) => {
                                                    const next = [
                                                        ...presentations,
                                                    ];
                                                    next[idx] = {
                                                        ...next[idx],
                                                        name: e.target.value,
                                                    };
                                                    setPresentations(next);
                                                }}
                                                placeholder="Empaque"
                                            />
                                            <Select
                                                value={String(
                                                    pres.unit_of_measure_id,
                                                )}
                                                onValueChange={(v) => {
                                                    const next = [
                                                        ...presentations,
                                                    ];
                                                    next[idx] = {
                                                        ...next[idx],
                                                        unit_of_measure_id:
                                                            Number(v),
                                                    };
                                                    setPresentations(next);
                                                }}
                                            >
                                                <SelectTrigger className="col-span-3 h-7 text-xs">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {activeUnits.map((u) => (
                                                        <SelectItem
                                                            key={u.id}
                                                            value={String(u.id)}
                                                        >
                                                            {u.code}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            <Input
                                                type="number"
                                                min="0.0001"
                                                step="0.01"
                                                className="col-span-2 h-7 text-xs"
                                                value={pres.conversion_factor}
                                                onChange={(e) => {
                                                    const next = [
                                                        ...presentations,
                                                    ];
                                                    next[idx] = {
                                                        ...next[idx],
                                                        conversion_factor:
                                                            Number(
                                                                e.target.value,
                                                            ),
                                                    };
                                                    setPresentations(next);
                                                }}
                                                placeholder="Factor"
                                            />
                                            <Input
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                className="col-span-2 h-7 text-xs"
                                                value={pres.unit_price}
                                                onChange={(e) => {
                                                    const next = [
                                                        ...presentations,
                                                    ];
                                                    next[idx] = {
                                                        ...next[idx],
                                                        unit_price:
                                                            e.target.value,
                                                    };
                                                    setPresentations(next);
                                                }}
                                                placeholder="Precio"
                                            />
                                            <Button
                                                type="button"
                                                size="icon"
                                                variant="ghost"
                                                className="col-span-1 h-7 w-7 text-destructive"
                                                onClick={() =>
                                                    setPresentations((prev) =>
                                                        prev.filter(
                                                            (_, i) => i !== idx,
                                                        ),
                                                    )
                                                }
                                            >
                                                <Trash2 className="h-3 w-3" />
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-[11px] text-muted-foreground">
                                    Opcional: los empaques se replicarán en cada
                                    variante generada.
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Shared Gallery */}
                    <div className="space-y-2.5 rounded-lg border p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-xs font-semibold">
                                <ImageIcon className="h-3.5 w-3.5 text-primary" />
                                Imágenes Compartidas (se clonan en cada variante)
                            </span>
                            <div>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    multiple
                                    accept="image/jpeg,image/png,image/webp"
                                    className="hidden"
                                    onChange={(e) =>
                                        handleSelectImages(e.target.files)
                                    }
                                />
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 gap-1 text-xs"
                                    onClick={() =>
                                        fileInputRef.current?.click()
                                    }
                                >
                                    <Upload className="h-3 w-3" />
                                    Seleccionar Imágenes
                                </Button>
                            </div>
                        </div>

                        {stagedImages.length > 0 && (
                            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                                {stagedImages.map((img, idx) => (
                                    <div
                                        key={img.previewUrl}
                                        className="overflow-hidden rounded-md border bg-background"
                                    >
                                        <img
                                            src={img.previewUrl}
                                            alt={`Previsualización ${idx + 1}`}
                                            className="h-20 w-full object-cover"
                                        />
                                        <div className="flex items-center justify-between gap-1 p-1">
                                            {primaryImageIndex === idx ? (
                                                <Badge className="text-[9px]">
                                                    Principal
                                                </Badge>
                                            ) : (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-5 px-1 text-[9px]"
                                                    onClick={() =>
                                                        setPrimaryImageIndex(
                                                            idx,
                                                        )
                                                    }
                                                >
                                                    <Star className="mr-0.5 h-2.5 w-2.5" />
                                                    Portada
                                                </Button>
                                            )}
                                            <Button
                                                type="button"
                                                size="icon"
                                                variant="ghost"
                                                className="h-5 w-5 text-destructive"
                                                onClick={() =>
                                                    removeStagedImage(idx)
                                                }
                                            >
                                                <Trash2 className="h-2.5 w-2.5" />
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* 4. Matrix Preview Table */}
                    <div className="space-y-2 rounded-lg border p-3.5">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold">
                                Matriz Generada ({includedVariants.length}{' '}
                                variantes seleccionadas)
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                                Edita SKU, nombre, código de barras o precio
                                por variante
                            </span>
                        </div>

                        {matrixRows.length === 0 ? (
                            <p className="py-4 text-center text-xs text-muted-foreground">
                                Escribe valores separados por coma en el Eje 1
                                para previsualizar combinaciones.
                            </p>
                        ) : (
                            <div className="max-h-64 overflow-auto rounded-md border">
                                <table className="w-full text-left text-xs">
                                    <thead className="sticky top-0 border-b bg-muted text-muted-foreground">
                                        <tr>
                                            <th className="px-2.5 py-2">
                                                Incluir
                                            </th>
                                            <th className="px-2.5 py-2">SKU</th>
                                            <th className="px-2.5 py-2">
                                                Nombre
                                            </th>
                                            <th className="px-2.5 py-2">
                                                Cód. Barras
                                            </th>
                                            <th className="px-2.5 py-2">
                                                Costo
                                            </th>
                                            <th className="px-2.5 py-2">
                                                Precio
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {matrixRows.map((row, idx) => (
                                            <tr
                                                key={row.key}
                                                className={
                                                    row.included
                                                        ? ''
                                                        : 'bg-muted/30 opacity-60'
                                                }
                                            >
                                                <td className="px-2.5 py-1.5">
                                                    <Checkbox
                                                        checked={row.included}
                                                        onCheckedChange={(
                                                            checked,
                                                        ) => {
                                                            const next = [
                                                                ...matrixRows,
                                                            ];
                                                            next[idx] = {
                                                                ...next[idx],
                                                                included:
                                                                    Boolean(
                                                                        checked,
                                                                    ),
                                                            };
                                                            setMatrixRows(next);
                                                        }}
                                                    />
                                                </td>
                                                <td className="px-2 py-1.5">
                                                    <Input
                                                        className="h-7 font-mono text-xs"
                                                        value={row.sku}
                                                        onChange={(e) => {
                                                            const next = [
                                                                ...matrixRows,
                                                            ];
                                                            next[idx] = {
                                                                ...next[idx],
                                                                sku: e.target.value.toUpperCase(),
                                                            };
                                                            setMatrixRows(next);
                                                        }}
                                                    />
                                                </td>
                                                <td className="px-2 py-1.5">
                                                    <Input
                                                        className="h-7 text-xs"
                                                        value={row.name}
                                                        onChange={(e) => {
                                                            const next = [
                                                                ...matrixRows,
                                                            ];
                                                            next[idx] = {
                                                                ...next[idx],
                                                                name: e.target
                                                                    .value,
                                                            };
                                                            setMatrixRows(next);
                                                        }}
                                                    />
                                                </td>
                                                <td className="px-2 py-1.5">
                                                    <Input
                                                        className="h-7 font-mono text-xs"
                                                        value={row.barcode}
                                                        onChange={(e) => {
                                                            const next = [
                                                                ...matrixRows,
                                                            ];
                                                            next[idx] = {
                                                                ...next[idx],
                                                                barcode:
                                                                    e.target
                                                                        .value,
                                                            };
                                                            setMatrixRows(next);
                                                        }}
                                                        placeholder="Opcional"
                                                    />
                                                </td>
                                                <td className="px-2 py-1.5">
                                                    <Input
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        className="h-7 w-24 text-xs"
                                                        value={row.cost_price}
                                                        onChange={(e) => {
                                                            const next = [
                                                                ...matrixRows,
                                                            ];
                                                            next[idx] = {
                                                                ...next[idx],
                                                                cost_price:
                                                                    e.target
                                                                        .value,
                                                            };
                                                            setMatrixRows(next);
                                                        }}
                                                    />
                                                </td>
                                                <td className="px-2 py-1.5">
                                                    <Input
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        className="h-7 w-24 text-xs"
                                                        value={row.unit_price}
                                                        onChange={(e) => {
                                                            const next = [
                                                                ...matrixRows,
                                                            ];
                                                            next[idx] = {
                                                                ...next[idx],
                                                                unit_price:
                                                                    e.target
                                                                        .value,
                                                            };
                                                            setMatrixRows(next);
                                                        }}
                                                    />
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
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
                        <Button
                            type="submit"
                            disabled={
                                submitting || includedVariants.length === 0
                            }
                            className="gap-1.5"
                        >
                            {submitting ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Grid2x2Plus className="h-4 w-4" />
                            )}
                            Crear {includedVariants.length} Variante(s)
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
