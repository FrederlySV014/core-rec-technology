import { router, useForm } from '@inertiajs/react';
import { Edit2, Loader2, Plus, Power, Save, Scale } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
    status as setUnitStatusRoute,
    store as storeUnitRoute,
    update as updateUnitRoute,
} from '@/routes/company/catalog/units';
import type { UnitItem } from './types';

interface UnitsTabProps {
    companySlug: string;
    units: UnitItem[];
    canManage: boolean;
    isReadOnly: boolean;
}

export function UnitsTab({
    companySlug,
    units,
    canManage,
    isReadOnly,
}: UnitsTabProps) {
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingUnit, setEditingUnit] = useState<UnitItem | null>(null);
    const [busyId, setBusyId] = useState<number | null>(null);

    const form = useForm({
        code: '',
        name: '',
        allows_decimal: false,
    });

    const canEdit = canManage && !isReadOnly;

    const openCreate = () => {
        setEditingUnit(null);
        form.clearErrors();
        form.setData({ code: '', name: '', allows_decimal: false });
        setDialogOpen(true);
    };

    const openEdit = (unit: UnitItem) => {
        setEditingUnit(unit);
        form.clearErrors();
        form.setData({
            code: unit.code,
            name: unit.name,
            allows_decimal: unit.allows_decimal,
        });
        setDialogOpen(true);
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        form.transform((data) => ({
            code: data.code.trim().toUpperCase(),
            name: data.name.trim(),
            allows_decimal: data.allows_decimal,
        }));

        const callbacks = {
            preserveScroll: true,
            onSuccess: () => {
                toast.success(
                    editingUnit
                        ? 'Unidad de medida actualizada.'
                        : 'Unidad de medida creada.',
                );
                setDialogOpen(false);
            },
            onError: (errors: Record<string, string>) =>
                toast.error(
                    Object.values(errors)[0] ??
                        'Revisa los errores de la unidad.',
                ),
        };

        if (editingUnit) {
            form.put(
                updateUnitRoute.url({
                    company: companySlug,
                    unit: editingUnit.id,
                }),
                callbacks,
            );
            return;
        }

        form.post(storeUnitRoute.url(companySlug), callbacks);
    };

    const handleToggleStatus = (unit: UnitItem) => {
        setBusyId(unit.id);
        router.patch(
            setUnitStatusRoute.url({
                company: companySlug,
                unit: unit.id,
            }),
            { is_active: !unit.is_active },
            {
                preserveScroll: true,
                onSuccess: () =>
                    toast.success(
                        unit.is_active
                            ? `Unidad "${unit.code}" desactivada.`
                            : `Unidad "${unit.code}" activada.`,
                    ),
                onFinish: () => setBusyId(null),
            },
        );
    };

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                    Define códigos estándar de unidad (SUNAT / ISO) para tus
                    productos y empaques.
                </p>
                {canEdit && (
                    <Button size="sm" className="gap-1.5" onClick={openCreate}>
                        <Plus className="h-4 w-4" />
                        Nueva Unidad
                    </Button>
                )}
            </div>

            {units.length > 0 ? (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {units.map((unit) => (
                        <Card
                            key={unit.id}
                            className={unit.is_active ? '' : 'opacity-75'}
                        >
                            <CardContent className="flex items-center justify-between gap-3 p-4">
                                <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Scale className="h-4 w-4 text-primary" />
                                        <span className="font-mono text-sm font-bold">
                                            {unit.code}
                                        </span>
                                        <span className="text-sm font-medium">
                                            {unit.name}
                                        </span>
                                        <Badge
                                            variant={
                                                unit.is_active
                                                    ? 'secondary'
                                                    : 'outline'
                                            }
                                            className="text-[10px]"
                                        >
                                            {unit.is_active
                                                ? 'Activa'
                                                : 'Inactiva'}
                                        </Badge>
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        {unit.allows_decimal
                                            ? 'Permite decimales'
                                            : 'Solo enteros'}{' '}
                                        • {unit.products_count ?? 0} producto(s)
                                    </p>
                                </div>

                                {canEdit && (
                                    <div className="flex items-center gap-1">
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            className="h-8 w-8"
                                            onClick={() => openEdit(unit)}
                                        >
                                            <Edit2 className="h-3.5 w-3.5" />
                                        </Button>
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            className="h-8 w-8"
                                            disabled={busyId === unit.id}
                                            onClick={() =>
                                                handleToggleStatus(unit)
                                            }
                                        >
                                            <Power className="h-3.5 w-3.5" />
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
                        Aún no hay unidades de medida registradas.
                    </CardContent>
                </Card>
            )}

            {/* Unit Form Dialog */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="sm:max-w-md">
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>
                                {editingUnit
                                    ? `Editar Unidad: ${editingUnit.code}`
                                    : 'Nueva Unidad de Medida'}
                            </DialogTitle>
                            <DialogDescription>
                                Usa códigos estándar como NIU, KGM, LTR, MTR o
                                ZZ.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-3">
                            <div className="grid gap-3 sm:grid-cols-3">
                                <div className="space-y-1.5">
                                    <Label htmlFor="unit-code">Código *</Label>
                                    <Input
                                        id="unit-code"
                                        value={form.data.code}
                                        onChange={(e) =>
                                            form.setData(
                                                'code',
                                                e.target.value.toUpperCase(),
                                            )
                                        }
                                        placeholder="NIU"
                                        maxLength={20}
                                        required
                                    />
                                    <InputError message={form.errors.code} />
                                </div>

                                <div className="space-y-1.5 sm:col-span-2">
                                    <Label htmlFor="unit-name">Nombre *</Label>
                                    <Input
                                        id="unit-name"
                                        value={form.data.name}
                                        onChange={(e) =>
                                            form.setData('name', e.target.value)
                                        }
                                        placeholder="Unidad (Bienes)"
                                        required
                                    />
                                    <InputError message={form.errors.name} />
                                </div>
                            </div>

                            <div className="flex items-center space-x-2 pt-1">
                                <Checkbox
                                    id="unit-decimal"
                                    checked={form.data.allows_decimal}
                                    onCheckedChange={(checked) =>
                                        form.setData(
                                            'allows_decimal',
                                            Boolean(checked),
                                        )
                                    }
                                />
                                <Label
                                    htmlFor="unit-decimal"
                                    className="cursor-pointer text-xs"
                                >
                                    Permitir cantidades fraccionadas
                                    (decimales)
                                </Label>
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
        </div>
    );
}
