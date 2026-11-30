import { useForm } from '@inertiajs/react';
import { Loader2, UserPlus } from 'lucide-react';
import { useEffect, type FormEvent } from 'react';
import { toast } from 'sonner';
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
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { invite as inviteMemberRoute } from '@/routes/company/members';
import type {
    CompanyLocationOption,
    CompanyRoleOption,
} from './types';

interface InviteMemberDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    companySlug: string;
    availableRoles: CompanyRoleOption[];
    locations: CompanyLocationOption[];
    canInviteMore: boolean;
}

type InviteFormState = {
    email: string;
    role_ids: number[];
    default_location_id: string;
    license?: string;
};

export function InviteMemberDialog({
    open,
    onOpenChange,
    companySlug,
    availableRoles,
    locations,
    canInviteMore,
}: InviteMemberDialogProps) {
    const form = useForm<InviteFormState>({
        email: '',
        role_ids: [],
        default_location_id: '',
    });

    useEffect(() => {
        if (open) {
            form.reset();
            form.clearErrors();
            const primary = locations.find((l) => l.is_primary);
            if (primary) {
                form.setData('default_location_id', String(primary.id));
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const toggleRole = (roleId: number) => {
        if (form.data.role_ids.includes(roleId)) {
            form.setData(
                'role_ids',
                form.data.role_ids.filter((id) => id !== roleId),
            );
        } else {
            form.setData('role_ids', [...form.data.role_ids, roleId]);
        }
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();

        form.transform((data) => ({
            email: data.email.trim(),
            role_ids: data.role_ids,
            default_location_id: data.default_location_id
                ? Number(data.default_location_id)
                : null,
        }));

        form.post(inviteMemberRoute.url(companySlug), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Invitación emitida por correo electrónico.');
                onOpenChange(false);
                form.reset();
            },
            onError: (errors) => {
                const firstMsg =
                    errors.license ??
                    errors.email ??
                    errors.role_ids ??
                    errors.default_location_id ??
                    'No se pudo enviar la invitación.';
                toast.error(firstMsg);
            },
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                <form onSubmit={handleSubmit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <UserPlus className="h-5 w-5 text-primary" />
                            Invitar Miembro por Correo
                        </DialogTitle>
                        <DialogDescription>
                            Se enviará un enlace seguro de invitación única con
                            validez de 7 días.
                        </DialogDescription>
                    </DialogHeader>

                    {(!canInviteMore || form.errors.license) && (
                        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                            {form.errors.license ||
                                'La empresa alcanzó el límite de asientos activos/pendientes de su licencia.'}
                        </div>
                    )}

                    <div className="space-y-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="inv-email">
                                Correo electrónico{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="inv-email"
                                type="email"
                                value={form.data.email}
                                onChange={(e) =>
                                    form.setData('email', e.target.value)
                                }
                                required
                                placeholder="colaborador@empresa.com"
                            />
                            <InputError message={form.errors.email} />
                        </div>

                        {locations.length > 0 && (
                            <div className="space-y-1.5">
                                <Label htmlFor="inv-location">
                                    Sede Operativa Asignada
                                </Label>
                                <Select
                                    value={
                                        form.data.default_location_id ||
                                        '__none__'
                                    }
                                    onValueChange={(value) =>
                                        form.setData(
                                            'default_location_id',
                                            value === '__none__' ? '' : value,
                                        )
                                    }
                                >
                                    <SelectTrigger id="inv-location">
                                        <SelectValue placeholder="Seleccionar sede operativa" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="__none__">
                                            Sin sede fija (acceso general)
                                        </SelectItem>
                                        {locations.map((loc) => (
                                            <SelectItem
                                                key={loc.id}
                                                value={String(loc.id)}
                                            >
                                                {loc.name}
                                                {loc.is_primary
                                                    ? ' (Principal)'
                                                    : ''}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError
                                    message={form.errors.default_location_id}
                                />
                            </div>
                        )}

                        <div className="space-y-2 pt-1">
                            <Label>
                                Roles comerciales a asignar{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border p-3">
                                {availableRoles
                                    .filter(
                                        (role) => role.slug !== 'company_owner',
                                    )
                                    .map((role) => {
                                        const isSelected =
                                            form.data.role_ids.includes(
                                                role.id,
                                            );

                                        return (
                                            <div
                                                key={role.id}
                                                className="flex items-start space-x-2 rounded p-1.5 hover:bg-muted/50"
                                            >
                                                <Checkbox
                                                    id={`inv-role-${role.id}`}
                                                    checked={isSelected}
                                                    onCheckedChange={() =>
                                                        toggleRole(role.id)
                                                    }
                                                />
                                                <div className="grid gap-0.5 leading-none">
                                                    <label
                                                        htmlFor={`inv-role-${role.id}`}
                                                        className="cursor-pointer text-xs font-medium"
                                                    >
                                                        {role.name}
                                                    </label>
                                                    {role.description && (
                                                        <p className="text-[11px] text-muted-foreground">
                                                            {role.description}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                            </div>
                            <InputError message={form.errors.role_ids} />
                        </div>
                    </div>

                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            disabled={form.processing || !canInviteMore}
                            className="gap-1.5"
                        >
                            {form.processing && (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            )}
                            Emitir Invitación
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
