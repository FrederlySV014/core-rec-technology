import { Copy, Globe } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface ApiDocsTabProps {
    apiBaseUrl: string;
}

const ENDPOINTS: Array<{
    method: 'GET' | 'POST';
    path: string;
    description: string;
}> = [
    {
        method: 'GET',
        path: '/products?in_stock=1&category_id=&brand_id=&updated_since=&per_page=20',
        description:
            'Catálogo activo con imágenes, presentaciones, categorías, marcas, atributos y stock.',
    },
    {
        method: 'GET',
        path: '/products/{sku}',
        description:
            'Ficha completa de un producto por SKU incluyendo galería de imágenes y stock por sede.',
    },
    {
        method: 'GET',
        path: '/categories',
        description:
            'Árbol jerárquico de categorías y subcategorías activas con conteo de productos.',
    },
    {
        method: 'GET',
        path: '/brands',
        description: 'Listado de marcas comerciales activas con conteo de productos.',
    },
    {
        method: 'GET',
        path: '/stock?skus=SKU1,SKU2',
        description:
            'Sincronización rápida de inventario disponible por almacén.',
    },
    {
        method: 'POST',
        path: '/orders',
        description:
            'Registro idempotente de pedido online (por external_reference) con descuento de stock.',
    },
    {
        method: 'GET',
        path: '/orders/{external_reference}',
        description:
            'Consulta de estado del pedido, detalle de líneas y comprobante electrónico SUNAT.',
    },
];

export function ApiDocsTab({ apiBaseUrl }: ApiDocsTabProps) {
    const copyText = (text: string, label: string) => {
        navigator.clipboard
            ?.writeText(text)
            .then(() => toast.success(`${label} copiado al portapapeles.`))
            .catch(() => toast.error('No se pudo copiar al portapapeles.'));
    };

    const curlSnippet = `curl -H "Authorization: Bearer rec_sf_TU_TOKEN" \\
     -H "Accept: application/json" \\
     "${apiBaseUrl}/products?in_stock=1"`;

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-sm">
                        <Globe className="h-4 w-4 text-primary" />
                        Endpoints REST v1 para tu Tienda Virtual Externa
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5">
                    {ENDPOINTS.map((ep) => {
                        const cleanPath = ep.path.split('?')[0];
                        return (
                            <div
                                key={ep.path}
                                className="flex flex-col justify-between gap-2 rounded-md border p-3 sm:flex-row sm:items-center"
                            >
                                <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                                        <Badge
                                            variant={
                                                ep.method === 'POST'
                                                    ? 'default'
                                                    : 'outline'
                                            }
                                        >
                                            {ep.method}
                                        </Badge>
                                        <span className="font-semibold text-foreground">
                                            {apiBaseUrl}
                                            {ep.path}
                                        </span>
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        {ep.description}
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 shrink-0 gap-1 text-xs"
                                    onClick={() =>
                                        copyText(
                                            `${apiBaseUrl}${cleanPath}`,
                                            'Endpoint',
                                        )
                                    }
                                >
                                    <Copy className="h-3 w-3" />
                                    Copiar URL
                                </Button>
                            </div>
                        );
                    })}
                </CardContent>
            </Card>

            <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-sm">
                        Ejemplo rápido (cURL / Header Bearer)
                    </CardTitle>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 text-xs"
                        onClick={() => copyText(curlSnippet, 'Ejemplo cURL')}
                    >
                        <Copy className="h-3 w-3" />
                        Copiar cURL
                    </Button>
                </CardHeader>
                <CardContent>
                    <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 font-mono text-xs">
                        {curlSnippet}
                    </pre>
                </CardContent>
            </Card>
        </div>
    );
}
