export interface AttributeTemplateField {
    key: string;
    placeholder: string;
}

export interface IndustryAttributePreset {
    id: string;
    label: string;
    fields: AttributeTemplateField[];
}

export interface PresentationPreset {
    label: string;
    name: string;
    conversion_factor: number;
    preferred_unit_codes: string[];
}

export interface VariantAxisPreset {
    id: string;
    label: string;
    axisName: string;
    valuesText: string;
}

export const INDUSTRY_ATTRIBUTE_PRESETS: IndustryAttributePreset[] = [
    {
        id: 'fashion',
        label: 'Moda y Calzado',
        fields: [
            { key: 'talla', placeholder: 'Ej. S / M / 42' },
            { key: 'color', placeholder: 'Ej. Negro / Azul' },
            { key: 'material', placeholder: 'Ej. Algodón Pima' },
            { key: 'temporada', placeholder: 'Ej. Verano / Todo el año' },
        ],
    },
    {
        id: 'pharmacy',
        label: 'Farmacia / Botica',
        fields: [
            { key: 'principio_activo', placeholder: 'Ej. Paracetamol 500mg' },
            { key: 'laboratorio', placeholder: 'Ej. Genfar / Bayer' },
            { key: 'registro_sanitario', placeholder: 'Ej. EN-01234' },
            { key: 'condicion_venta', placeholder: 'Ej. Con receta / Venta libre' },
        ],
    },
    {
        id: 'tech',
        label: 'Tecnología',
        fields: [
            { key: 'modelo', placeholder: 'Ej. ProBook G10' },
            { key: 'capacidad', placeholder: 'Ej. 256GB / 16GB RAM' },
            { key: 'color', placeholder: 'Ej. Gris Espacial' },
            { key: 'garantia_meses', placeholder: 'Ej. 12 meses' },
        ],
    },
    {
        id: 'hardware',
        label: 'Ferretería',
        fields: [
            { key: 'medida', placeholder: 'Ej. 1/2 pulgada' },
            { key: 'material', placeholder: 'Ej. Acero inoxidable' },
            { key: 'acabado', placeholder: 'Ej. Galvanizado' },
            { key: 'resistencia', placeholder: 'Ej. 500W / Alta presión' },
        ],
    },
    {
        id: 'food',
        label: 'Alimentos / Bodega',
        fields: [
            { key: 'contenido_neto', placeholder: 'Ej. 1 Litro / 500 g' },
            { key: 'sabor', placeholder: 'Ej. Original / Fresa' },
            { key: 'registro_sanitario', placeholder: 'Ej. R.S. A12345' },
            { key: 'conservacion', placeholder: 'Ej. Refrigerado / Ambiente' },
        ],
    },
    {
        id: 'automotive',
        label: 'Automotriz',
        fields: [
            { key: 'codigo_oem', placeholder: 'Ej. OEM-90915' },
            { key: 'compatibilidad', placeholder: 'Ej. Toyota Hilux 2018-2024' },
            { key: 'posicion', placeholder: 'Ej. Delantero / Motor' },
            { key: 'origen', placeholder: 'Ej. Japón / Original' },
        ],
    },
];

export const PRESENTATION_PRESETS: PresentationPreset[] = [
    {
        label: 'Pack x 6',
        name: 'Pack x 6',
        conversion_factor: 6,
        preferred_unit_codes: ['PK', 'BX', 'NIU'],
    },
    {
        label: 'Blíster x 10',
        name: 'Blíster x 10',
        conversion_factor: 10,
        preferred_unit_codes: ['PK', 'BX', 'NIU'],
    },
    {
        label: 'Caja x 12',
        name: 'Caja x 12',
        conversion_factor: 12,
        preferred_unit_codes: ['BX', 'PK', 'NIU'],
    },
    {
        label: 'Docena x 12',
        name: 'Docena',
        conversion_factor: 12,
        preferred_unit_codes: ['DZN', 'BX', 'NIU'],
    },
    {
        label: 'Display x 24',
        name: 'Display x 24',
        conversion_factor: 24,
        preferred_unit_codes: ['BX', 'PK', 'NIU'],
    },
];

export const VARIANT_AXIS_PRESETS: VariantAxisPreset[] = [
    {
        id: 'apparel-sizes',
        label: 'Tallas Ropa (S-XL)',
        axisName: 'talla',
        valuesText: 'S, M, L, XL',
    },
    {
        id: 'shoe-sizes',
        label: 'Calzado (38-42)',
        axisName: 'talla',
        valuesText: '38, 39, 40, 41, 42',
    },
    {
        id: 'colors',
        label: 'Colores Básicos',
        axisName: 'color',
        valuesText: 'Negro, Blanco, Azul',
    },
    {
        id: 'storage',
        label: 'Capacidad (GB)',
        axisName: 'capacidad',
        valuesText: '64GB, 128GB, 256GB',
    },
    {
        id: 'volume',
        label: 'Volumen (ml/L)',
        axisName: 'presentacion',
        valuesText: '250ml, 500ml, 1L',
    },
];

export function normalizeSkuSegment(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 12);
}
