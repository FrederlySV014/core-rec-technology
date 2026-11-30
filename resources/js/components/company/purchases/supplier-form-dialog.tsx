import { useForm } from '@inertiajs/react';
import { type FormEventHandler, useEffect } from 'react';
import { toast } from 'sonner';
import { type SupplierItem } from '@/components/company/purchases/types';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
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
    store as storeSupplierRoute,
    update as updateSupplierRoute,
} from '@/routes/company/purchases/suppliers';

interface SupplierFormDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companySlug: string;
    editingSupplier: SupplierItem | null;
}

export function SupplierFormDialog({
    open,
    onOpenChange,
    companySlug,
    editingSupplier,
}: SupplierFormDialogProps) {
    const form = useForm({
        document_type: 'ruc',
        document_number: '',
        name: '',
        trade_name: '',
        email: '',
        phone: '',
        address: '',
        contact_name: '',
        payment_terms_days: '0',
    });

    useEffect(() => {
        if (!open) {
            return;
        }
        if (editingSupplier) {
            form.setData({
                document_type: editingSupplier.document_type,
                document_number: editingSupplier.document_number ?? '',
                name: editingSupplier.name,
                trade_name: editingSupplier.trade_name ?? '',
                email: editingSupplier.email ?? '',
                phone: editingSupplier.phone ?? '',
                address: editingSupplier.address ?? '',
                contact_name: editingSupplier.contact_name ?? '',
                payment_terms_days: String(editingSupplier.payment_terms_days),
            });
        } else {
            form.setData({
                document_type: 'ruc',
                document_number: '',
                name: '',
                trade_name: '',
                email: '',
                phone: '',
                address: '',
                contact_name: '',
                payment_terms_days: '0',
            });
        }
        form.clearErrors();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, editingSupplier?.id]);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        if (editingSupplier) {
            form.put(
                updateSupplierRoute.url([companySlug, editingSupplier.id]),
                {
                    preserveScroll: true,
                    onSuccess: () => {
                        toast.success('Proveedor actualizado exitosamente.');
                        onOpenChange(false);
                    },
                    onError: () => {
                        toast.error('Revise los datos del proveedor.');
                    },
                },
            );
        } else {
            form.post(storeSupplierRoute.url(companySlug), {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Proveedor registrado exitosamente.');
                    onOpenChange(false);
                },
                onError: () => {
                    toast.error('Revise los datos del proveedor.');
                },
            });
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>
                        {editingSupplier
                            ? 'Editar Proveedor'
                            : 'Registrar Proveedor'}
                    </DialogTitle>
                    <DialogDescription>
                        Directorio de proveedores para cotizaciones y órdenes de
                        compra.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <Label>Tipo Doc.</Label>
                            <select
                                value={form.data.document_type}
                                onChange={(e) =>
                                    form.setData('document_type', e.target.value)
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                            >
                                <option value="ruc">RUC</option>
                                <option value="dni">DNI</option>
                                <option value="ce">CE</option>
                                <option value="passport">Pasaporte</option>
                                <option value="other">Otro</option>
                            </select>
                            <InputError message={form.errors.document_type} />
                        </div>
                        <div className="space-y-1">
                            <Label>N° Documento</Label>
                            <Input
                                value={form.data.document_number}
                                onChange={(e) =>
                                    form.setData(
                                        'document_number',
                                        e.target.value,
                                    )
                                }
                                placeholder="Opcional"
                            />
                            <InputError
                                message={form.errors.document_number}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                            <Label>Razón Social / Nombre *</Label>
                            <Input
                                value={form.data.name}
                                onChange={(e) =>
                                    form.setData('name', e.target.value)
                                }
                            />
                            <InputError message={form.errors.name} />
                        </div>
                        <div className="space-y-1">
                            <Label>Nombre Comercial</Label>
                            <Input
                                value={form.data.trade_name}
                                onChange={(e) =>
                                    form.setData('trade_name', e.target.value)
                                }
                                placeholder="Opcional"
                            />
                            <InputError message={form.errors.trade_name} />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <Label>Persona de Contacto</Label>
                            <Input
                                value={form.data.contact_name}
                                onChange={(e) =>
                                    form.setData('contact_name', e.target.value)
                                }
                                placeholder="Ejecutivo de ventas"
                            />
                            <InputError message={form.errors.contact_name} />
                        </div>
                        <div className="space-y-1">
                            <Label>Teléfono</Label>
                            <Input
                                value={form.data.phone}
                                onChange={(e) =>
                                    form.setData('phone', e.target.value)
                                }
                            />
                            <InputError message={form.errors.phone} />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <Label>Correo Electrónico</Label>
                            <Input
                                type="email"
                                value={form.data.email}
                                onChange={(e) =>
                                    form.setData('email', e.target.value)
                                }
                            />
                            <InputError message={form.errors.email} />
                        </div>
                        <div className="space-y-1">
                            <Label>Días Crédito</Label>
                            <Input
                                type="number"
                                min="0"
                                max="365"
                                value={form.data.payment_terms_days}
                                onChange={(e) =>
                                    form.setData(
                                        'payment_terms_days',
                                        e.target.value,
                                    )
                                }
                            />
                            <InputError
                                message={form.errors.payment_terms_days}
                            />
                        </div>
                    </div>

                    <div className="space-y-1">
                        <Label>Dirección Fiscal</Label>
                        <Input
                            value={form.data.address}
                            onChange={(e) =>
                                form.setData('address', e.target.value)
                            }
                            placeholder="Av. / Calle / Distrito"
                        />
                        <InputError message={form.errors.address} />
                    </div>

                    <DialogFooter className="pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancelar
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing
                                ? 'Guardando...'
                                : 'Guardar Proveedor'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
