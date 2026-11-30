import {
    Calculator,
    CalendarClock,
    Infinity as InfinityIcon,
    Info,
} from 'lucide-react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LicenseModuleSelector } from './license-module-selector';
import {
    computeEffectiveEndDate,
    computeMrrEquivalent,
    computeNetPrice,
    sanitizeLicenseKeyInput,
    sanitizeNotesInput,
    sanitizePlanNameInput,
    suggestedExpiryForCycle,
} from './license-validation';
import {
    addDurationToDate,
    billingCycleLabel,
    formatDateDisplay,
    formatMoney,
    type LicenseBillingCycle,
    type ModuleCatalogItem,
    SELECT_CLASS,
    type SubscriptionPlanOption,
    TEXTAREA_CLASS,
} from './types';

export interface ContractFieldsData {
    subscription_plan_id: number | '';
    license_key?: string;
    plan_name: string;
    billing_cycle: string;
    currency_code: string;
    price: string;
    discount_amount: string;
    starts_at: string;
    expires_at: string;
    grace_period_days: string;
    max_users: string;
    max_branches: string;
    notes: string;
    module_ids: number[];
}

interface LicenseContractFieldsProps {
    idPrefix: string;
    data: ContractFieldsData;
    getError: (field: string) => string | undefined;
    setField: <K extends keyof ContractFieldsData>(
        field: K,
        value: ContractFieldsData[K],
    ) => void;
    clearError: (field: string) => void;
    modulesCatalog: ModuleCatalogItem[];
    coreModuleIds: number[];
    subscriptionPlans?: SubscriptionPlanOption[];
    onApplyPlanPreset?: (planId: string) => void;
    showPlanPreset?: boolean;
    showLicenseKey?: boolean;
    occupiedSeats?: number;
    activeLocations?: number;
    disabled?: boolean;
}

export function LicenseContractFields({
    idPrefix,
    data,
    getError,
    setField,
    clearError,
    modulesCatalog,
    coreModuleIds,
    subscriptionPlans = [],
    onApplyPlanPreset,
    showPlanPreset = true,
    showLicenseKey = false,
    occupiedSeats = 0,
    activeLocations = 0,
    disabled = false,
}: LicenseContractFieldsProps) {
    const priceNum = Number(data.price || 0);
    const discountNum = Number(data.discount_amount || 0);
    const netPrice = computeNetPrice(
        Number.isFinite(priceNum) ? priceNum : 0,
        Number.isFinite(discountNum) ? discountNum : 0,
    );
    const mrrEquivalent = computeMrrEquivalent(netPrice, data.billing_cycle);
    const graceNum = parseInt(data.grace_period_days || '0', 10) || 0;
    const effectiveEnd = computeEffectiveEndDate(data.expires_at, graceNum);
    const isPerpetual = data.expires_at === '';

    return (
        <div className="grid gap-4 sm:grid-cols-2">
            {showPlanPreset && onApplyPlanPreset && (
                <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor={`${idPrefix}-plan-preset`}>
                        Plantilla de Plan del Catálogo (Autocompletar)
                    </Label>
                    <select
                        id={`${idPrefix}-plan-preset`}
                        disabled={disabled}
                        value={data.subscription_plan_id}
                        aria-invalid={Boolean(getError('subscription_plan_id'))}
                        onChange={(e) => {
                            clearError('subscription_plan_id');
                            onApplyPlanPreset(e.target.value);
                        }}
                        className={SELECT_CLASS}
                    >
                        <option value="">
                            — Contrato Personalizado (Sin plantilla) —
                        </option>
                        {subscriptionPlans.map((plan) => (
                            <option key={plan.id} value={plan.id}>
                                {plan.name} (
                                {formatMoney(plan.price, plan.currency_code)} /{' '}
                                {billingCycleLabel(plan.billing_cycle)} ·{' '}
                                {plan.default_max_users} usuarios ·{' '}
                                {plan.default_max_branches} sedes)
                            </option>
                        ))}
                    </select>
                    <InputError message={getError('subscription_plan_id')} />
                </div>
            )}

            <div
                className={
                    showLicenseKey ? 'space-y-1.5' : 'space-y-1.5 sm:col-span-2'
                }
            >
                <Label htmlFor={`${idPrefix}-plan`}>
                    Nombre del Plan Comercial{' '}
                    <span className="text-destructive">*</span>
                </Label>
                <Input
                    id={`${idPrefix}-plan`}
                    disabled={disabled}
                    maxLength={100}
                    aria-invalid={Boolean(getError('plan_name'))}
                    value={data.plan_name}
                    onChange={(e) => {
                        clearError('plan_name');
                        setField(
                            'plan_name',
                            sanitizePlanNameInput(e.target.value),
                        );
                    }}
                    placeholder="Ej. Plan Empresarial Pro"
                />
                <InputError message={getError('plan_name')} />
            </div>

            {showLicenseKey && (
                <div className="space-y-1.5">
                    <Label htmlFor={`${idPrefix}-key`}>
                        Clave de Licencia (Opcional)
                    </Label>
                    <Input
                        id={`${idPrefix}-key`}
                        disabled={disabled}
                        maxLength={64}
                        aria-invalid={Boolean(getError('license_key'))}
                        value={data.license_key ?? ''}
                        onChange={(e) => {
                            clearError('license_key');
                            setField(
                                'license_key',
                                sanitizeLicenseKeyInput(e.target.value),
                            );
                        }}
                        placeholder="Auto-generada si se deja vacío"
                        className="font-mono uppercase"
                    />
                    <InputError message={getError('license_key')} />
                </div>
            )}

            <div className="space-y-1.5">
                <Label htmlFor={`${idPrefix}-cycle`}>
                    Ciclo de Facturación{' '}
                    <span className="text-destructive">*</span>
                </Label>
                <select
                    id={`${idPrefix}-cycle`}
                    disabled={disabled}
                    aria-invalid={Boolean(getError('billing_cycle'))}
                    value={data.billing_cycle}
                    onChange={(e) => {
                        const nextCycle = e.target.value as LicenseBillingCycle;
                        clearError('billing_cycle');
                        clearError('expires_at');
                        setField('billing_cycle', nextCycle);
                        if (data.starts_at && nextCycle !== 'custom') {
                            const suggested = suggestedExpiryForCycle(
                                data.starts_at,
                                nextCycle,
                            );
                            setField('expires_at', suggested);
                            if (suggested === '') {
                                setField('grace_period_days', '0');
                            }
                        }
                    }}
                    className={SELECT_CLASS}
                >
                    <option value="monthly">Mensual</option>
                    <option value="annual">Anual</option>
                    <option value="one_time">Pago Único (Perpetua)</option>
                    <option value="custom">Personalizado</option>
                </select>
                <InputError message={getError('billing_cycle')} />
            </div>

            <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1.5">
                    <Label htmlFor={`${idPrefix}-currency`}>
                        Moneda <span className="text-destructive">*</span>
                    </Label>
                    <select
                        id={`${idPrefix}-currency`}
                        disabled={disabled}
                        aria-invalid={Boolean(getError('currency_code'))}
                        value={data.currency_code}
                        onChange={(e) => {
                            clearError('currency_code');
                            setField('currency_code', e.target.value);
                        }}
                        className={SELECT_CLASS}
                    >
                        <option value="PEN">PEN (S/)</option>
                        <option value="USD">USD ($)</option>
                    </select>
                    <InputError message={getError('currency_code')} />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor={`${idPrefix}-price`}>
                        Precio Base <span className="text-destructive">*</span>
                    </Label>
                    <Input
                        id={`${idPrefix}-price`}
                        disabled={disabled}
                        type="number"
                        step="0.01"
                        min={0}
                        max={9999999}
                        aria-invalid={Boolean(getError('price'))}
                        value={data.price}
                        onChange={(e) => {
                            clearError('price');
                            clearError('discount_amount');
                            setField('price', e.target.value);
                        }}
                    />
                    <InputError message={getError('price')} />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor={`${idPrefix}-discount`}>Descuento</Label>
                    <Input
                        id={`${idPrefix}-discount`}
                        disabled={disabled}
                        type="number"
                        step="0.01"
                        min={0}
                        max={9999999}
                        aria-invalid={Boolean(getError('discount_amount'))}
                        value={data.discount_amount}
                        onChange={(e) => {
                            clearError('discount_amount');
                            setField('discount_amount', e.target.value);
                        }}
                    />
                    <InputError message={getError('discount_amount')} />
                </div>
            </div>

            <div className="space-y-1.5">
                <Label htmlFor={`${idPrefix}-starts`}>
                    Fecha de Inicio <span className="text-destructive">*</span>
                </Label>
                <Input
                    id={`${idPrefix}-starts`}
                    disabled={disabled}
                    type="date"
                    aria-invalid={Boolean(getError('starts_at'))}
                    value={data.starts_at}
                    onChange={(e) => {
                        clearError('starts_at');
                        clearError('expires_at');
                        setField('starts_at', e.target.value);
                    }}
                />
                <InputError message={getError('starts_at')} />
            </div>

            <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1">
                    <Label htmlFor={`${idPrefix}-expires`}>
                        Vencimiento (Vacío = Perpetua)
                    </Label>
                    {!disabled && (
                        <div className="flex flex-wrap gap-1">
                            {[
                                { label: '+1m', months: 1 },
                                { label: '+3m', months: 3 },
                                { label: '+6m', months: 6 },
                                { label: '+1a', months: 12 },
                            ].map((preset) => (
                                <Button
                                    key={preset.label}
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-5 px-1.5 text-[11px]"
                                    onClick={() => {
                                        clearError('expires_at');
                                        setField(
                                            'expires_at',
                                            addDurationToDate(
                                                data.starts_at,
                                                preset.months,
                                            ),
                                        );
                                    }}
                                >
                                    {preset.label}
                                </Button>
                            ))}
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-5 px-1.5 text-[11px]"
                                onClick={() => {
                                    clearError('expires_at');
                                    clearError('grace_period_days');
                                    setField('expires_at', '');
                                    setField('grace_period_days', '0');
                                }}
                            >
                                Perpetua
                            </Button>
                        </div>
                    )}
                </div>
                <Input
                    id={`${idPrefix}-expires`}
                    disabled={disabled}
                    type="date"
                    aria-invalid={Boolean(getError('expires_at'))}
                    value={data.expires_at}
                    onChange={(e) => {
                        clearError('expires_at');
                        const val = e.target.value;
                        setField('expires_at', val);
                        if (val === '') {
                            setField('grace_period_days', '0');
                        }
                    }}
                />
                <InputError message={getError('expires_at')} />
            </div>

            <div className="space-y-1.5">
                <Label htmlFor={`${idPrefix}-grace`}>
                    Días de Gracia (Solo Lectura){' '}
                    <span className="text-destructive">*</span>
                </Label>
                <Input
                    id={`${idPrefix}-grace`}
                    disabled={disabled || isPerpetual}
                    type="number"
                    min={0}
                    max={365}
                    aria-invalid={Boolean(getError('grace_period_days'))}
                    value={isPerpetual ? '0' : data.grace_period_days}
                    onChange={(e) => {
                        clearError('grace_period_days');
                        setField('grace_period_days', e.target.value);
                    }}
                />
                {isPerpetual && (
                    <p className="text-[11px] text-muted-foreground">
                        Las licencias perpetuas no requieren días de gracia.
                    </p>
                )}
                <InputError message={getError('grace_period_days')} />
            </div>

            <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                    <Label htmlFor={`${idPrefix}-users`}>
                        Máx. Usuarios{' '}
                        <span className="text-destructive">*</span>
                    </Label>
                    <Input
                        id={`${idPrefix}-users`}
                        disabled={disabled}
                        type="number"
                        min={1}
                        max={10000}
                        aria-invalid={Boolean(getError('max_users'))}
                        value={data.max_users}
                        onChange={(e) => {
                            clearError('max_users');
                            setField('max_users', e.target.value);
                        }}
                    />
                    {occupiedSeats > 0 && (
                        <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                            <Info className="h-3 w-3 shrink-0" />
                            En uso: {occupiedSeats}
                        </p>
                    )}
                    <InputError message={getError('max_users')} />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor={`${idPrefix}-branches`}>
                        Máx. Sedes <span className="text-destructive">*</span>
                    </Label>
                    <Input
                        id={`${idPrefix}-branches`}
                        disabled={disabled}
                        type="number"
                        min={1}
                        max={1000}
                        aria-invalid={Boolean(getError('max_branches'))}
                        value={data.max_branches}
                        onChange={(e) => {
                            clearError('max_branches');
                            setField('max_branches', e.target.value);
                        }}
                    />
                    {activeLocations > 0 && (
                        <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                            <Info className="h-3 w-3 shrink-0" />
                            Activas: {activeLocations}
                        </p>
                    )}
                    <InputError message={getError('max_branches')} />
                </div>
            </div>

            {/* Live Financial & Coverage Preview */}
            <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 text-xs sm:col-span-2 sm:grid-cols-2">
                <div className="flex items-center gap-2">
                    <Calculator className="h-4 w-4 shrink-0 text-primary" />
                    <div>
                        <div className="text-muted-foreground">
                            Importe Neto Contractual
                        </div>
                        <div className="font-semibold text-foreground">
                            {formatMoney(netPrice, data.currency_code)} /{' '}
                            {billingCycleLabel(data.billing_cycle)}
                            {mrrEquivalent > 0 && (
                                <span className="ml-1.5 font-normal text-muted-foreground">
                                    (MRR:{' '}
                                    {formatMoney(
                                        mrrEquivalent,
                                        data.currency_code,
                                    )}
                                    )
                                </span>
                            )}
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 shrink-0 text-emerald-600" />
                    <div>
                        <div className="text-muted-foreground">
                            Cobertura Efectiva Total (incl. gracia)
                        </div>
                        <div className="font-semibold text-foreground">
                            {isPerpetual ? (
                                <span className="inline-flex items-center gap-1 text-emerald-600">
                                    <InfinityIcon className="h-3.5 w-3.5" />
                                    Perpetua (sin vencimiento)
                                </span>
                            ) : effectiveEnd ? (
                                `Hasta ${formatDateDisplay(effectiveEnd)}`
                            ) : (
                                'Por definir'
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
                <Label>
                    Módulos Comerciales Contratados (Resolución automática de
                    dependencias)
                </Label>
                <LicenseModuleSelector
                    modulesCatalog={modulesCatalog}
                    coreModuleIds={coreModuleIds}
                    selectedIds={data.module_ids}
                    disabled={disabled}
                    onChange={(nextIds) => {
                        clearError('module_ids');
                        setField('module_ids', nextIds);
                    }}
                />
                <InputError message={getError('module_ids')} />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor={`${idPrefix}-notes`}>Notas del Contrato</Label>
                <textarea
                    id={`${idPrefix}-notes`}
                    rows={2}
                    disabled={disabled}
                    maxLength={1000}
                    aria-invalid={Boolean(getError('notes'))}
                    value={data.notes}
                    onChange={(e) => {
                        clearError('notes');
                        setField('notes', sanitizeNotesInput(e.target.value));
                    }}
                    placeholder="Observaciones comerciales, orden de compra o acuerdos especiales..."
                    className={TEXTAREA_CLASS}
                />
                <InputError message={getError('notes')} />
            </div>
        </div>
    );
}
