import {
    sanitizeGeneralTextInput,
    sanitizeMultilineInput,
} from '@/lib/fiscal-validation';
import type { CompanyOption, SelectableModuleItem } from './types';
import {
    addDurationToDate,
    todayDateInputValue,
    toDateInputValue,
} from './types';

export function sanitizeLicenseKeyInput(value: string): string {
    return value
        .replace(/<[^>]*>/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '')
        .slice(0, 64);
}

export function sanitizePlanNameInput(value: string): string {
    return sanitizeGeneralTextInput(value)
        .replace(/\s{2,}/g, ' ')
        .slice(0, 100);
}

export function sanitizeNotesInput(value: string): string {
    return sanitizeMultilineInput(value).slice(0, 1000);
}

export function sanitizeModuleNameInput(value: string): string {
    return sanitizeGeneralTextInput(value)
        .replace(/\s{2,}/g, ' ')
        .slice(0, 100);
}

export function parseNonNegativeNumber(value: string): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
        return 0;
    }

    return Math.round(parsed * 100) / 100;
}

export function parsePositiveInt(value: string, fallback = 1): number {
    const parsed = parseInt(value, 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
        return fallback;
    }

    return parsed;
}

export function computeNetPrice(price: number, discount: number): number {
    return Math.max(0, Math.round((price - discount) * 100) / 100);
}

export function computeMrrEquivalent(
    netPrice: number,
    billingCycle: string,
): number {
    if (billingCycle === 'one_time') {
        return 0;
    }

    if (billingCycle === 'annual') {
        return Math.round((netPrice / 12) * 100) / 100;
    }

    return netPrice;
}

export function computeEffectiveEndDate(
    expiresAt: string,
    gracePeriodDays: number,
): string | null {
    if (!expiresAt) {
        return null;
    }

    const [y, m, d] = expiresAt.split('-').map((n) => parseInt(n, 10));
    if (!y || !m || !d) {
        return null;
    }

    const safeDays = Math.max(
        0,
        Math.min(365, Math.floor(gracePeriodDays || 0)),
    );
    const date = new Date(y, m - 1, d + safeDays);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

export function computeSuggestedRenewStart(
    company?: CompanyOption | null,
): string {
    const today = todayDateInputValue();
    if (!company) {
        return today;
    }

    const eff = company.effective_license;
    const latest = company.latest_license;

    if (eff.validity_status === 'grace_period') {
        return today;
    }

    const rawExpiry = eff.expires_at ?? latest?.expires_at ?? null;
    if (rawExpiry) {
        const expDate = toDateInputValue(rawExpiry);
        if (expDate && expDate > today) {
            return expDate;
        }
    }

    return today;
}

export function suggestedExpiryForCycle(
    startsAt: string,
    billingCycle: string,
): string {
    if (billingCycle === 'one_time') {
        return '';
    }

    if (billingCycle === 'monthly') {
        return addDurationToDate(startsAt, 1);
    }

    return addDurationToDate(startsAt, 12);
}

/**
 * Compute cascading module selection:
 * - Checking a module recursively checks all its dependencies.
 * - Unchecking a module recursively unchecks all modules that depend on it.
 * - Core modules always remain checked.
 */
export function toggleModuleWithCascade(
    modulesCatalog: SelectableModuleItem[],
    coreModuleIds: number[],
    currentIds: number[],
    targetId: number,
    checked: boolean,
): number[] {
    const moduleById = new Map<number, SelectableModuleItem>();
    modulesCatalog.forEach((m) => moduleById.set(m.id, m));

    const set = new Set<number>([...coreModuleIds, ...currentIds]);

    if (checked) {
        const addWithDeps = (id: number) => {
            set.add(id);
            const mod = moduleById.get(id);
            if (mod) {
                mod.dependencies.forEach((dep) => {
                    if (!set.has(dep.id)) {
                        addWithDeps(dep.id);
                    }
                });
            }
        };
        addWithDeps(targetId);
    } else {
        const targetMod = moduleById.get(targetId);
        if (targetMod?.is_core) {
            return Array.from(set);
        }

        const removeWithDependents = (id: number) => {
            set.delete(id);
            const mod = moduleById.get(id);
            if (mod) {
                mod.dependents.forEach((dep) => {
                    if (set.has(dep.id)) {
                        removeWithDependents(dep.id);
                    }
                });
            }
        };
        removeWithDependents(targetId);
    }

    return Array.from(set);
}

export interface LicenseFormValidationInput {
    requireCompany?: boolean;
    company_id?: number | '';
    license_key?: string;
    plan_name: string;
    billing_cycle: string;
    currency_code: string;
    price: string | number;
    discount_amount: string | number;
    starts_at: string;
    expires_at: string;
    grace_period_days: string | number;
    max_users: string | number;
    max_branches: string | number;
    notes?: string;
    occupiedSeats?: number;
    activeLocations?: number;
    checkQuotas?: boolean;
    companyAdminStatus?: string;
}

export function validateLicenseForm(
    values: LicenseFormValidationInput,
): Record<string, string> {
    const errors: Record<string, string> = {};

    if (values.requireCompany && !values.company_id) {
        errors.company_id = 'Debe seleccionar una empresa cliente.';
    } else if (
        values.requireCompany &&
        values.companyAdminStatus === 'cancelled'
    ) {
        errors.company_id =
            'No es posible emitir ni activar licencias para una empresa cancelada.';
    }

    const planName = values.plan_name.trim();
    if (planName === '') {
        errors.plan_name = 'El nombre del plan comercial es obligatorio.';
    } else if (planName.length < 2) {
        errors.plan_name =
            'El nombre del plan debe tener al menos 2 caracteres.';
    } else if (!/[\p{L}\p{N}]/u.test(planName)) {
        errors.plan_name =
            'El nombre del plan debe contener caracteres alfanuméricos válidos.';
    }

    const key = (values.license_key ?? '').trim().toUpperCase();
    if (key !== '') {
        if (key.length < 4 || key.length > 64) {
            errors.license_key =
                'La clave de licencia debe tener entre 4 y 64 caracteres.';
        } else if (!/^[A-Z0-9][A-Z0-9-]{3,63}$/.test(key)) {
            errors.license_key =
                'La clave solo permite letras mayúsculas, números y guiones.';
        }
    }

    if (
        !['monthly', 'annual', 'one_time', 'custom'].includes(
            values.billing_cycle,
        )
    ) {
        errors.billing_cycle = 'Seleccione un ciclo de facturación válido.';
    }

    if (!['PEN', 'USD'].includes(values.currency_code)) {
        errors.currency_code = 'La moneda debe ser PEN o USD.';
    }

    const priceNum = Number(values.price);
    if (values.price === '' || Number.isNaN(priceNum) || priceNum < 0) {
        errors.price = 'El precio base debe ser mayor o igual a 0.';
    } else if (priceNum > 9999999) {
        errors.price = 'El precio base excede el límite permitido.';
    }

    const discountNum = Number(values.discount_amount || 0);
    if (Number.isNaN(discountNum) || discountNum < 0) {
        errors.discount_amount = 'El descuento no puede ser negativo.';
    } else if (!Number.isNaN(priceNum) && discountNum > priceNum) {
        errors.discount_amount =
            'El descuento no puede superar el precio base de la licencia.';
    }

    if (!values.starts_at) {
        errors.starts_at = 'La fecha de inicio de vigencia es obligatoria.';
    }

    if (
        values.expires_at &&
        values.starts_at &&
        values.expires_at <= values.starts_at
    ) {
        errors.expires_at =
            'La fecha de vencimiento debe ser posterior a la fecha de inicio.';
    }

    const graceNum = Number(values.grace_period_days);
    if (
        values.grace_period_days === '' ||
        Number.isNaN(graceNum) ||
        !Number.isInteger(graceNum) ||
        graceNum < 0 ||
        graceNum > 365
    ) {
        errors.grace_period_days =
            'Los días de gracia deben ser un número entero entre 0 y 365.';
    }

    const maxUsersNum = Number(values.max_users);
    if (
        values.max_users === '' ||
        Number.isNaN(maxUsersNum) ||
        !Number.isInteger(maxUsersNum) ||
        maxUsersNum < 1 ||
        maxUsersNum > 10000
    ) {
        errors.max_users =
            'El límite de usuarios debe ser un entero entre 1 y 10,000.';
    } else if (
        values.checkQuotas &&
        typeof values.occupiedSeats === 'number' &&
        maxUsersNum < values.occupiedSeats
    ) {
        errors.max_users = `No puede ser menor a los asientos actualmente ocupados (${values.occupiedSeats}).`;
    }

    const maxBranchesNum = Number(values.max_branches);
    if (
        values.max_branches === '' ||
        Number.isNaN(maxBranchesNum) ||
        !Number.isInteger(maxBranchesNum) ||
        maxBranchesNum < 1 ||
        maxBranchesNum > 1000
    ) {
        errors.max_branches =
            'El límite de sedes debe ser un entero entre 1 y 1,000.';
    } else if (
        values.checkQuotas &&
        typeof values.activeLocations === 'number' &&
        maxBranchesNum < values.activeLocations
    ) {
        errors.max_branches = `No puede ser menor a las sedes activas registradas (${values.activeLocations}).`;
    }

    if (values.notes && values.notes.length > 1000) {
        errors.notes = 'Las notas no pueden superar los 1,000 caracteres.';
    }

    return errors;
}
