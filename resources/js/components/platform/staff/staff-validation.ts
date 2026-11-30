const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLUG_REGEX = /^[a-z][a-z0-9_]*$/;

export function validateCreateOperator(data: {
    email: string;
    name: string;
    role_ids: number[];
}): Record<string, string> {
    const errors: Record<string, string> = {};
    const trimmedEmail = data.email.trim();
    const trimmedName = data.name.trim();

    if (!trimmedEmail) {
        errors.email = 'El correo electrónico es obligatorio.';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
        errors.email = 'Ingrese un correo electrónico válido.';
    }

    if (trimmedName && trimmedName.length < 2) {
        errors.name = 'Si indica un nombre, debe tener al menos 2 caracteres.';
    }

    if (data.role_ids.length === 0) {
        errors.role_ids = 'Debe seleccionar al menos un rol de plataforma.';
    }

    return errors;
}

export function validateRoleSelection(
    roleIds: number[],
): Record<string, string> {
    if (roleIds.length === 0) {
        return {
            role_ids: 'El operador debe mantener al menos un rol asignado.',
        };
    }

    return {};
}

export function validateActionReason(
    reason: string,
    required: boolean,
): Record<string, string> {
    const trimmed = reason.trim();

    if (required && !trimmed) {
        return {
            reason: 'El motivo de auditoría es obligatorio para esta acción.',
        };
    }

    if (trimmed && trimmed.length < 5) {
        return {
            reason: 'El motivo debe tener al menos 5 caracteres.',
        };
    }

    if (trimmed.length > 500) {
        return {
            reason: 'El motivo no puede superar los 500 caracteres.',
        };
    }

    return {};
}

export function validatePlatformRole(data: {
    name: string;
    slug?: string;
    requireSlug: boolean;
    permission_ids: number[];
}): Record<string, string> {
    const errors: Record<string, string> = {};
    const trimmedName = data.name.trim();

    if (!trimmedName || trimmedName.length < 3) {
        errors.name = 'El nombre del rol debe tener al menos 3 caracteres.';
    }

    if (data.requireSlug) {
        const cleanSlug = (data.slug ?? '').trim().toLowerCase();
        if (!cleanSlug || cleanSlug.length < 3) {
            errors.slug = 'El slug técnico debe tener al menos 3 caracteres.';
        } else if (!SLUG_REGEX.test(cleanSlug)) {
            errors.slug =
                'El slug debe iniciar con letra minúscula y usar solo minúsculas, números o guion bajo.';
        }
    }

    if (data.permission_ids.length === 0) {
        errors.permission_ids =
            'Debe asignar al menos un permiso del Core Administrativo.';
    }

    return errors;
}
