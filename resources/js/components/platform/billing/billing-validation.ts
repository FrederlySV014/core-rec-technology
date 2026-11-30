import { EXTRAORDINARY_CATEGORIES } from './types';
import {
    sanitizeGeneralTextInput,
    sanitizeMultilineInput,
} from '@/lib/fiscal-validation';

export function sanitizeInvoiceNumberInput(value: string): string {
    return value
        .replace(/<[^>]*>/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '')
        .slice(0, 50);
}

export function sanitizePlanCodeInput(value: string): string {
    return value
        .replace(/<[^>]*>/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '')
        .slice(0, 50);
}

export function sanitizeConceptInput(value: string): string {
    return sanitizeGeneralTextInput(value)
        .replace(/\s{2,}/g, ' ')
        .slice(0, 200);
}

export function sanitizeReferenceInput(value: string): string {
    return sanitizeGeneralTextInput(value)
        .replace(/\s{2,}/g, ' ')
        .slice(0, 100);
}

export function sanitizeBillingNotesInput(value: string): string {
    return sanitizeMultilineInput(value).slice(0, 1000);
}

export function computeIgvBreakdown(
    totalAmount: number,
    includeIgv: boolean,
): { subtotal: number; taxAmount: number; total: number } {
    const safeTotal =
        Number.isFinite(totalAmount) && totalAmount > 0
            ? Math.round(totalAmount * 100) / 100
            : 0;

    if (!includeIgv) {
        return { subtotal: safeTotal, taxAmount: 0, total: safeTotal };
    }

    const subtotal = Math.round((safeTotal / 1.18) * 100) / 100;
    const taxAmount = Math.round((safeTotal - subtotal) * 100) / 100;

    return { subtotal, taxAmount, total: safeTotal };
}

export function validateInvoiceForm(values: {
    company_id: number | '';
    companyAdminStatus?: string;
    invoice_number: string;
    extraordinary_category: string;
    concept: string;
    currency_code: string;
    total_amount: string;
    issued_at: string;
    due_at: string;
    notes: string;
}): Record<string, string> {
    const errors: Record<string, string> = {};

    if (!values.company_id) {
        errors.company_id = 'Debe seleccionar una empresa cliente.';
    } else if (values.companyAdminStatus === 'cancelled') {
        errors.company_id =
            'No es posible emitir comprobantes a una empresa cancelada.';
    }

    const allowedCategories = EXTRAORDINARY_CATEGORIES.map((c) => c.value);
    if (!allowedCategories.includes(values.extraordinary_category)) {
        errors.extraordinary_category =
            'Debe seleccionar una categoría de cargo extraordinario válida.';
    }

    const num = values.invoice_number.trim().toUpperCase();
    if (num !== '') {
        if (num.length < 3 || num.length > 50) {
            errors.invoice_number =
                'El N° de comprobante debe tener entre 3 y 50 caracteres.';
        } else if (!/^[A-Z0-9][A-Z0-9-]{2,49}$/.test(num)) {
            errors.invoice_number =
                'El N° de comprobante solo admite letras mayúsculas, números y guiones.';
        }
    }

    const concept = values.concept.trim();
    if (concept === '') {
        errors.concept = 'El concepto de facturación es obligatorio.';
    } else if (concept.length < 3) {
        errors.concept = 'El concepto debe tener al menos 3 caracteres.';
    } else if (!/[\p{L}\p{N}]/u.test(concept)) {
        errors.concept =
            'El concepto debe contener caracteres alfanuméricos válidos.';
    }

    if (!['PEN', 'USD'].includes(values.currency_code)) {
        errors.currency_code = 'La moneda debe ser PEN o USD.';
    }

    const amount = Number(values.total_amount);
    if (values.total_amount === '' || Number.isNaN(amount) || amount <= 0) {
        errors.total_amount = 'El importe total debe ser mayor a 0.';
    } else if (amount > 9999999) {
        errors.total_amount = 'El importe total excede el límite permitido.';
    }

    if (!values.issued_at) {
        errors.issued_at = 'La fecha de emisión es obligatoria.';
    }

    if (!values.due_at) {
        errors.due_at = 'La fecha de vencimiento es obligatoria.';
    } else if (values.issued_at && values.due_at < values.issued_at) {
        errors.due_at =
            'La fecha de vencimiento debe ser igual o posterior a la fecha de emisión.';
    }

    if (values.notes.length > 1000) {
        errors.notes = 'Las notas no pueden superar los 1,000 caracteres.';
    }

    return errors;
}

const ALLOWED_EVIDENCE_TYPES = [
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
];
const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;

export function validatePaymentForm(values: {
    payment_method: string;
    payment_reference: string;
    paid_at: string;
    issuedAt: string;
    today: string;
    evidence: File | null;
    notes: string;
}): Record<string, string> {
    const errors: Record<string, string> = {};

    if (
        !['transfer', 'card', 'yape_plin', 'cash', 'other'].includes(
            values.payment_method,
        )
    ) {
        errors.payment_method = 'Debe seleccionar un método de pago válido.';
    }

    const ref = values.payment_reference.trim();
    if (ref === '') {
        errors.payment_reference =
            'El número de operación bancaria es obligatorio.';
    } else if (ref.length < 4) {
        errors.payment_reference =
            'El número de operación debe tener al menos 4 caracteres.';
    } else if (ref.length > 100) {
        errors.payment_reference =
            'La referencia bancaria no puede superar los 100 caracteres.';
    }

    if (!values.evidence) {
        errors.evidence =
            'Debe adjuntar el voucher o constancia bancaria de respaldo.';
    } else {
        const lowerName = values.evidence.name.toLowerCase();
        const extValid = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'].some(
            (ext) => lowerName.endsWith(ext),
        );
        if (
            values.evidence.type &&
            !ALLOWED_EVIDENCE_TYPES.includes(values.evidence.type) &&
            !extValid
        ) {
            errors.evidence = 'Solo se aceptan archivos PDF, JPG, PNG o WEBP.';
        } else if (values.evidence.size > MAX_EVIDENCE_BYTES) {
            errors.evidence = 'El archivo de evidencia no debe superar 5 MB.';
        }
    }

    if (!values.paid_at) {
        errors.paid_at = 'La fecha de pago es obligatoria.';
    } else if (values.issuedAt && values.paid_at < values.issuedAt) {
        errors.paid_at =
            'La fecha de pago no puede ser anterior a la emisión del comprobante.';
    } else if (values.paid_at > values.today) {
        errors.paid_at = 'La fecha de pago no puede ser una fecha futura.';
    }

    if (values.notes.length > 1000) {
        errors.notes = 'Las notas no pueden superar los 1,000 caracteres.';
    }

    return errors;
}

export function validatePlanForm(values: {
    name: string;
    code: string;
    description: string;
    billing_cycle: string;
    currency_code: string;
    price: string;
    default_max_users: string;
    default_max_branches: string;
    default_grace_days: string;
}): Record<string, string> {
    const errors: Record<string, string> = {};

    const name = values.name.trim();
    if (name === '') {
        errors.name = 'El nombre comercial del plan es obligatorio.';
    } else if (name.length < 2) {
        errors.name = 'El nombre debe tener al menos 2 caracteres.';
    } else if (!/[\p{L}\p{N}]/u.test(name)) {
        errors.name = 'El nombre debe contener caracteres válidos.';
    }

    const code = values.code.trim().toLowerCase();
    if (code === '') {
        errors.code = 'El código técnico único es obligatorio.';
    } else if (!/^[a-z0-9][a-z0-9_-]{1,49}$/.test(code)) {
        errors.code =
            'El código solo admite minúsculas, números, guion y guion bajo (mín. 2 caracteres).';
    }

    if (values.description.length > 1000) {
        errors.description =
            'La descripción no puede superar los 1,000 caracteres.';
    }

    if (!['monthly', 'annual', 'one_time'].includes(values.billing_cycle)) {
        errors.billing_cycle = 'Seleccione un ciclo de facturación válido.';
    }

    if (!['PEN', 'USD'].includes(values.currency_code)) {
        errors.currency_code = 'La moneda debe ser PEN o USD.';
    }

    const price = Number(values.price);
    if (values.price === '' || Number.isNaN(price) || price < 0) {
        errors.price = 'El precio debe ser mayor o igual a 0.';
    } else if (price > 9999999) {
        errors.price = 'El precio excede el límite permitido.';
    }

    const users = Number(values.default_max_users);
    if (
        values.default_max_users === '' ||
        !Number.isInteger(users) ||
        users < 1 ||
        users > 10000
    ) {
        errors.default_max_users =
            'Debe ser un número entero entre 1 y 10,000.';
    }

    const branches = Number(values.default_max_branches);
    if (
        values.default_max_branches === '' ||
        !Number.isInteger(branches) ||
        branches < 1 ||
        branches > 1000
    ) {
        errors.default_max_branches =
            'Debe ser un número entero entre 1 y 1,000.';
    }

    const grace = Number(values.default_grace_days);
    if (
        values.default_grace_days === '' ||
        !Number.isInteger(grace) ||
        grace < 0 ||
        grace > 365
    ) {
        errors.default_grace_days =
            'Los días de gracia deben ser un entero entre 0 y 365.';
    }

    return errors;
}
