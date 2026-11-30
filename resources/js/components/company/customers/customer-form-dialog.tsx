import { useForm } from '@inertiajs/react';
import { type FormEventHandler, useEffect } from 'react';
import { toast } from 'sonner';
import { type CustomerItem } from '@/components/company/customers/types';
import InputError from '@/components/input-error';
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
    store as storeCustomerRoute,
    update as updateCustomerRoute,
} from '@/routes/company/customers';

interface CustomerFormDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companySlug: string;
    editingCustomer: CustomerItem | null;
}

export function CustomerFormDialog({
    open,
    onOpenChange,
    companySlug,
    editingCustomer,
}: CustomerFormDialogProps) {
    const form = useForm({
        document_type: 'dni',
        document_number: '',
        name: '',
        trade_name: '',
        email: '',
        phone: '',
        address: '',
        is_active: true,
    });

    useEffect(() => {
        if (!open) {
            return;
        }
        if (editingCustomer) {
            form.setData({
                document_type: editingCustomer.document_type,
                document_number: editingCustomer.document_number ?? '',
                name: editingCustomer.name,
                trade_name: editingCustomer.trade_name ?? '',
                email: editingCustomer.email ?? '',
                phone: editingCustomer.phone ?? '',
                address: editingCustomer.address ?? '',
                is_active: editingCustomer.is_active,
            });
        } else {
            form.setData({
                document_type: 'dni',
                document_number: '',
                name: '',
                trade_name: '',
                email: '',
                phone: '',
                address: '',
                is_active: true,
            });
        }
        form.clearErrors();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, editingCustomer?.id]);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        if (editingCustomer) {
            form.put(
                updateCustomerRoute.url([companySlug, editingCustomer.id]),
                {
                    preserveScroll: true,
                    onSuccess: () => {
                        toast.success(
                            'Cliente comercial actualizado exitosamente.',
                        );
                        onOpenChange(false);
                    },
                    onError: () => {
                        toast.error('Revise los datos del cliente.');
                    },
                },
            );
        } else {
            form.post(storeCustomerRoute.url(companySlug), {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Cliente comercial registrado exitosamente.');
                    onOpenChange(false);
                },
                onError: () => {
                    toast.error('Revise los datos del cliente.');
                },
            });
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>
                        {editingCustomer
                            ? 'Editar Cliente Comercial'
                            : 'Registrar Nuevo Cliente'}
                    </DialogTitle>
                    <DialogDescription>
                        Complete la información fiscal y de contacto del cliente
                        comercial.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={submit} className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="doc_type">
                                Tipo de Documento *
                            </Label>
                            <select
                                id="doc_type"
                                value={form.data.document_type}
                                onChange={(e) =>
                                    form.setData('document_type', e.target.value)
                                }
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                            >
                                <option value="dni">
                                    DNI (Persona Natural)
                                </option>
                                <option value="ruc">
                                    RUC (Persona Jurídica)
                                </option>
                                <option value="ce">Carné de Extranjería</option>
                                <option value="passport">Pasaporte</option>
                                <option value="other">Otro Documento</option>
                            </select>
                            <InputError message={form.errors.document_type} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="doc_number">
                                Número de Documento
                            </Label>
                            <Input
                                id="doc_number"
                                value={form.data.document_number}
                                onChange={(e) =>
                                    form.setData(
                                        'document_number',
                                        e.target.value,
                                    )
                                }
                                placeholder="Ej. 20601234567"
                            />
                            <InputError
                                message={form.errors.document_number}
                            />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="cust_name">
                            Razón Social o Nombre Completo *
                        </Label>
                        <Input
                            id="cust_name"
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                            placeholder="Ej. Corporación Tecnológica SAC"
                        />
                        <InputError message={form.errors.name} />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="cust_trade_name">
                            Nombre Comercial (Opcional)
                        </Label>
                        <Input
                            id="cust_trade_name"
                            value={form.data.trade_name}
                            onChange={(e) =>
                                form.setData('trade_name', e.target.value)
                            }
                            placeholder="Ej. Tienda Central"
                        />
                        <InputError message={form.errors.trade_name} />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="cust_phone">
                                Teléfono / Celular
                            </Label>
                            <Input
                                id="cust_phone"
                                value={form.data.phone}
                                onChange={(e) =>
                                    form.setData('phone', e.target.value)
                                }
                                placeholder="Ej. 987654321"
                            />
                            <InputError message={form.errors.phone} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="cust_email">
                                Correo Electrónico
                            </Label>
                            <Input
                                id="cust_email"
                                type="email"
                                value={form.data.email}
                                onChange={(e) =>
                                    form.setData('email', e.target.value)
                                }
                                placeholder="cliente@empresa.pe"
                            />
                            <InputError message={form.errors.email} />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="cust_address">
                            Dirección Fiscal / Entrega
                        </Label>
                        <Input
                            id="cust_address"
                            value={form.data.address}
                            onChange={(e) =>
                                form.setData('address', e.target.value)
                            }
                            placeholder="Ej. Av. República de Panamá 3500, San Isidro"
                        />
                        <InputError message={form.errors.address} />
                    </div>

                    <div className="flex items-center space-x-2 pt-1">
                        <Checkbox
                            id="cust_is_active"
                            checked={form.data.is_active}
                            onCheckedChange={(checked) =>
                                form.setData('is_active', Boolean(checked))
                            }
                        />
                        <Label
                            htmlFor="cust_is_active"
                            className="cursor-pointer text-sm leading-none font-medium"
                        >
                            Cliente activo para operaciones comerciales
                        </Label>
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
                                : editingCustomer
                                  ? 'Actualizar Cliente'
                                  : 'Guardar Cliente'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
