import { useForm } from '@inertiajs/react';
import { Loader2, MapPin, ShieldCheck } from 'lucide-react';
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
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { update as updateMemberLocationRoute } from '@/routes/company/members/location';
import { update as updateMemberRolesRoute } from '@/routes/company/members/roles';
import type {
    CompanyLocationOption,
    CompanyMemberItem,
    CompanyRoleOption,
} from './types';

interface EditMemberDialogProps {
    member: CompanyMemberItem | null;
    onClose: () => void;
    companySlug: string;
    companyName: string;
    availableRoles: CompanyRoleOption[];
    locations: CompanyLocationOption[];
    isExpired: boolean;
}

type EditMemberFormState = {
    role_ids: number[];
    default_location_id: string;
    member?: string;
    membership?: string;
    license?: string;
};

export function EditMemberDialog({
    member,
    onClose,
    companySlug,
    companyName,
    availableRoles,
    locations,
    isExpired,
}: EditMemberDialogProps) {
    const form = useForm<EditMemberFormState>({
        role_ids: [],
        default_location_id: '',
    });

    useEffect(() => {
        if (!member) {
            return;
        }
        form.clearErrors();
        form.setData({
            role_ids: member.roles.map((r) => r.id),
            default_location_id: member.default_location_id
                ? String(member.default_location_id)
                : '',
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [member?.id]);

    if (!member) {
        return null;
    }

    const canEditRoles = !member.is_owner && !member.is_current_user;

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

        const locationPayload = form.data.default_location_id
            ? Number(form.data.default_location_id)
            : null;

        if (!canEditRoles) {
            form.transform(() => ({
                default_location_id: locationPayload,
            }));
            form.patch(
                updateMemberLocationRoute.url({
                    company: companySlug,
                    membership: member.id,
                }),
                {
                    preserveScroll: true,
                    onSuccess: () => {
                        toast.success(
                            'Sede asignada actualizada correctamente.',
                        );
                        onClose();
                    },
                    onError: (errors) => {
                        toast.error(
                            Object.values(errors)[0] ??
                                'No se pudo actualizar la sede.',
                        );
                    },
                },
            );
            return;
        }

        form.transform((data) => ({
            role_ids: data.role_ids,
            default_location_id: locationPayload,
        }));
        form.put(
            updateMemberRolesRoute.url({
                company: companySlug,
                membership: member.id,
            }),
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Accesos y sede del miembro actualizados.');
                    onClose();
                },
                onError: (errors) => {
                    toast.error(
                        Object.values(errors)[0] ??
                            'No se pudieron guardar los cambios.',
                    );
                },
            },
        );
    };

    const bannerError =
        form.errors.member ?? form.errors.membership ?? form.errors.license;

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-lg">
                <form onSubmit={handleSubmit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            {canEditRoles ? (
                                <ShieldCheck className="h-5 w-5 text-primary" />
                            ) : (
                                <MapPin className="h-5 w-5 text-primary" />
                            )}
                            {canEditRoles
                                ? 'Configurar Roles y Sede del Miembro'
                                : 'Cambiar Sede Operativa'}
                        </DialogTitle>
                        <DialogDescription>
                            Ajusta los permisos y la sucursal operativa de{' '}
                            <strong>{member.user.name}</strong> en {companyName}
                            .
                        </DialogDescription>
                    </DialogHeader>

                    {bannerError && (
                        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                            {bannerError}
                        </div>
                    )}

                    {locations.length > 0 && (
                        <div className="space-y-1.5">
                            <Label htmlFor="edit-member-location">
                                Sede Operativa Asignada
                            </Label>
                            <Select
                                value={
                                    form.data.default_location_id || '__none__'
                                }
                                onValueChange={(value) =>
                                    form.setData(
                                        'default_location_id',
                                        value === '__none__' ? '' : value,
                                    )
                                }
                            >
                                <SelectTrigger id="edit-member-location">
                                    <SelectValue placeholder="Seleccionar sede" />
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

                    {canEditRoles ? (
                        <div className="space-y-2">
                            <Label>Roles Comerciales</Label>
                            {isExpired && (
                                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                                    Licencia vencida: solo se permite mantener o
                                    reducir roles actuales, no agregar nuevos.
                                </p>
                            )}
                            <div className="max-h-56 space-y-2 overflow-y-auto rounded-md border p-3">
                                {availableRoles
                                    .filter(
                                        (role) => role.slug !== 'company_owner',
                                    )
                                    .map((role) => (
                                        <div
                                            key={role.id}
                                            className="flex items-start space-x-2 rounded p-1 hover:bg-muted/40"
                                        >
                                            <Checkbox
                                                id={`edit-role-${role.id}`}
                                                checked={form.data.role_ids.includes(
                                                    role.id,
                                                )}
                                                onCheckedChange={() =>
                                                    toggleRole(role.id)
                                                }
                                            />
                                            <div className="grid gap-0.5 leading-none">
                                                <label
                                                    htmlFor={`edit-role-${role.id}`}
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
                                    ))}
                            </div>
                            <InputError message={form.errors.role_ids} />
                        </div>
                    ) : (
                        <p className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
                            {member.is_owner
                                ? 'Los roles del propietario titular son exclusivos de la titularidad. Aquí puedes ajustar únicamente su sede operativa.'
                                : 'Por seguridad de segregación de funciones no puedes modificar tus propios roles.'}
                        </p>
                    )}

                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            disabled={form.processing}
                            className="gap-1.5"
                        >
                            {form.processing && (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            )}
                            Guardar Cambios
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
