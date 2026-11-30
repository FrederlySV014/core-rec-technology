import { router } from '@inertiajs/react';
import {
    CheckCircle2,
    KeyRound,
    RefreshCw,
    Trash2,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    destroy as destroyKeyRoute,
    rotate as rotateKeyRoute,
    toggle as toggleKeyRoute,
} from '@/routes/company/integrations/storefront/keys';
import type { ApiKeyItem } from './types';

interface ApiKeysTabProps {
    companySlug: string;
    apiKeys: ApiKeyItem[];
    isReadOnly: boolean;
}

export function ApiKeysTab({
    companySlug,
    apiKeys,
    isReadOnly,
}: ApiKeysTabProps) {
    const [rotateTarget, setRotateTarget] = useState<ApiKeyItem | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<ApiKeyItem | null>(null);
    const [busy, setBusy] = useState(false);

    const handleToggle = (key: ApiKeyItem) => {
        router.patch(
            toggleKeyRoute.url([companySlug, key.id]),
            {},
            {
                preserveScroll: true,
                onSuccess: () =>
                    toast.success(
                        key.is_active
                            ? `Credencial "${key.name}" suspendida.`
                            : `Credencial "${key.name}" activada.`,
                    ),
                onError: (errs) =>
                    toast.error(
                        Object.values(errs)[0] ||
                            'No se pudo actualizar la credencial.',
                    ),
            },
        );
    };

    const submitRotate = () => {
        if (!rotateTarget) {
            return;
        }
        setBusy(true);
        router.post(
            rotateKeyRoute.url([companySlug, rotateTarget.id]),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(
                        `Token de "${rotateTarget.name}" rotado. Copie la nueva clave del recuadro superior.`,
                    );
                    setRotateTarget(null);
                },
                onError: (errs) =>
                    toast.error(
                        Object.values(errs)[0] ||
                            'No se pudo rotar el token.',
                    ),
                onFinish: () => setBusy(false),
            },
        );
    };

    const submitDelete = () => {
        if (!deleteTarget) {
            return;
        }
        setBusy(true);
        router.delete(destroyKeyRoute.url([companySlug, deleteTarget.id]), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success(
                    `Credencial "${deleteTarget.name}" revocada y eliminada.`,
                );
                setDeleteTarget(null);
            },
            onError: (errs) =>
                toast.error(
                    Object.values(errs)[0] ||
                        'No se pudo eliminar la credencial.',
                ),
            onFinish: () => setBusy(false),
        });
    };

    return (
        <>
            <div className="rounded-md border bg-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                            <tr>
                                <th className="px-4 py-3">Integración</th>
                                <th className="px-4 py-3">Prefijo Token</th>
                                <th className="px-4 py-3">
                                    Almacén / Lista Precios
                                </th>
                                <th className="px-4 py-3">Último Uso</th>
                                <th className="px-4 py-3 text-center">
                                    Estado
                                </th>
                                <th className="px-4 py-3 text-center">
                                    Acciones
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {apiKeys.length > 0 ? (
                                apiKeys.map((k) => (
                                    <tr
                                        key={k.id}
                                        className="hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3">
                                            <div className="font-semibold">
                                                {k.name}
                                            </div>
                                            {k.expires_at && (
                                                <div className="font-mono text-[10px] text-muted-foreground">
                                                    Expira:{' '}
                                                    {new Date(
                                                        k.expires_at,
                                                    ).toLocaleDateString(
                                                        'es-PE',
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                            {k.key_prefix}••••••••
                                        </td>
                                        <td className="px-4 py-3 text-xs text-muted-foreground">
                                            <div>
                                                {k.default_warehouse_name ||
                                                    'Almacén predeterminado'}
                                            </div>
                                            <div>
                                                {k.default_price_list_name ||
                                                    'Tarifa predeterminada'}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                            {k.last_used_at
                                                ? new Date(
                                                      k.last_used_at,
                                                  ).toLocaleString('es-PE')
                                                : 'Nunca'}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {k.is_expired ? (
                                                <Badge
                                                    variant="outline"
                                                    className="border-rose-300 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                                                >
                                                    Expirada
                                                </Badge>
                                            ) : k.is_active ? (
                                                <Badge
                                                    variant="outline"
                                                    className="border-emerald-300 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                                >
                                                    Activa
                                                </Badge>
                                            ) : (
                                                <Badge variant="secondary">
                                                    Suspendida
                                                </Badge>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {!isReadOnly && (
                                                <div className="flex justify-center gap-1">
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8"
                                                        title={
                                                            k.is_active
                                                                ? 'Suspender credencial'
                                                                : 'Activar credencial'
                                                        }
                                                        onClick={() =>
                                                            handleToggle(k)
                                                        }
                                                    >
                                                        {k.is_active ? (
                                                            <XCircle className="h-4 w-4 text-amber-600" />
                                                        ) : (
                                                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                                        )}
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8"
                                                        title="Rotar Token (invalidar anterior y generar nuevo)"
                                                        onClick={() =>
                                                            setRotateTarget(k)
                                                        }
                                                    >
                                                        <RefreshCw className="h-4 w-4 text-primary" />
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8 text-destructive"
                                                        title="Revocar y eliminar credencial"
                                                        onClick={() =>
                                                            setDeleteTarget(k)
                                                        }
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td
                                        colSpan={6}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        No hay credenciales API generadas aún.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Rotate Confirmation Dialog */}
            <Dialog
                open={rotateTarget !== null}
                onOpenChange={(open) => !open && !busy && setRotateTarget(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <KeyRound className="h-5 w-5 text-primary" />
                            Rotar Token — {rotateTarget?.name}
                        </DialogTitle>
                        <DialogDescription>
                            Se generará un nuevo token Bearer y el anterior
                            dejará de funcionar inmediatamente. Deberá
                            actualizarlo en su tienda virtual externa.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => setRotateTarget(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            disabled={busy}
                            onClick={submitRotate}
                        >
                            {busy ? 'Rotando...' : 'Rotar Token Ahora'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation Dialog */}
            <Dialog
                open={deleteTarget !== null}
                onOpenChange={(open) => !open && !busy && setDeleteTarget(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            Revocar credencial &quot;{deleteTarget?.name}&quot;
                        </DialogTitle>
                        <DialogDescription>
                            Esta acción elimina permanentemente la llave API y
                            cualquier tienda virtual que la utilice perderá
                            acceso de inmediato.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => setDeleteTarget(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={busy}
                            onClick={submitDelete}
                        >
                            {busy ? 'Eliminando...' : 'Revocar y Eliminar'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
