import InputError from '@/components/input-error';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    type FiscalCatalog,
    type FiscalCountry,
    sanitizeDigitsInput,
    sanitizeGeneralTextInput,
    sanitizeMultilineInput,
    sanitizePersonNameInput,
    sanitizePostalCodeInput,
    sanitizeRepDocNumberInput,
    sanitizeRoleTitleInput,
    sanitizeTerritorialInput,
} from '@/lib/fiscal-validation';

export interface CompanyLegalFormValues {
    legal_entity_type: string;
    tax_regime: string;
    tax_status: string;
    tax_condition: string;
    fiscal_address: string;
    ubigeo: string;
    state_region: string;
    city_province: string;
    district: string;
    postal_code: string;
    legal_rep_doc_type: string;
    legal_rep_doc_number: string;
    legal_rep_name: string;
    legal_rep_position: string;
    economic_activity: string;
    website_url: string;
    notes: string;
}

interface Props {
    prefix: string;
    country: FiscalCountry;
    catalog: FiscalCatalog;
    data: CompanyLegalFormValues;
    errors: Partial<Record<keyof CompanyLegalFormValues, string>>;
    onChange: (field: keyof CompanyLegalFormValues, value: string) => void;
    section?: 'all' | 'legal_address' | 'rep_notes';
}

const SELECT_CLASS =
    'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50';

export function CompanyLegalFields({
    prefix,
    country,
    catalog,
    data,
    errors,
    onChange,
    section = 'all',
}: Props) {
    const showLegalAddress = section === 'all' || section === 'legal_address';
    const showRepNotes = section === 'all' || section === 'rep_notes';

    const repDocSpec =
        catalog.rep_doc_types.find((d) => d.code === data.legal_rep_doc_type) ??
        null;
    const isRepDocNumberEnabled = repDocSpec !== null;

    return (
        <div className="space-y-4">
            {showLegalAddress && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-1">
                        <Label htmlFor={`${prefix}-legal-entity-type`}>
                            Forma Societaria / Tipo de Entidad
                        </Label>
                        <select
                            id={`${prefix}-legal-entity-type`}
                            aria-invalid={Boolean(errors.legal_entity_type)}
                            className={SELECT_CLASS}
                            value={data.legal_entity_type}
                            onChange={(e) =>
                                onChange('legal_entity_type', e.target.value)
                            }
                        >
                            <option value="">Sin especificar</option>
                            {catalog.legal_entity_types.map((item) => (
                                <option key={item.code} value={item.code}>
                                    {item.label}
                                </option>
                            ))}
                        </select>
                        <InputError message={errors.legal_entity_type} />
                    </div>

                    <div className="space-y-1">
                        <Label htmlFor={`${prefix}-tax-regime`}>
                            Régimen Tributario ({country.code})
                        </Label>
                        <select
                            id={`${prefix}-tax-regime`}
                            aria-invalid={Boolean(errors.tax_regime)}
                            className={SELECT_CLASS}
                            value={data.tax_regime}
                            onChange={(e) =>
                                onChange('tax_regime', e.target.value)
                            }
                        >
                            <option value="">Sin especificar</option>
                            {country.tax_regimes.map((item) => (
                                <option key={item.code} value={item.code}>
                                    {item.label}
                                </option>
                            ))}
                        </select>
                        <InputError message={errors.tax_regime} />
                    </div>

                    {country.supports_sunat_fields && (
                        <>
                            <div className="space-y-1">
                                <Label htmlFor={`${prefix}-tax-status`}>
                                    Estado Contribuyente (Declarado)
                                </Label>
                                <select
                                    id={`${prefix}-tax-status`}
                                    aria-invalid={Boolean(errors.tax_status)}
                                    className={SELECT_CLASS}
                                    value={data.tax_status}
                                    onChange={(e) =>
                                        onChange('tax_status', e.target.value)
                                    }
                                >
                                    <option value="">
                                        Sin verificar ante SUNAT
                                    </option>
                                    {catalog.tax_statuses.map((item) => (
                                        <option
                                            key={item.code}
                                            value={item.code}
                                        >
                                            {item.label}
                                        </option>
                                    ))}
                                </select>
                                <InputError message={errors.tax_status} />
                            </div>

                            <div className="space-y-1">
                                <Label htmlFor={`${prefix}-tax-condition`}>
                                    Condición Domicilio (Declarado)
                                </Label>
                                <select
                                    id={`${prefix}-tax-condition`}
                                    aria-invalid={Boolean(errors.tax_condition)}
                                    className={SELECT_CLASS}
                                    value={data.tax_condition}
                                    onChange={(e) =>
                                        onChange(
                                            'tax_condition',
                                            e.target.value,
                                        )
                                    }
                                >
                                    <option value="">
                                        Sin verificar ante SUNAT
                                    </option>
                                    {catalog.tax_conditions.map((item) => (
                                        <option
                                            key={item.code}
                                            value={item.code}
                                        >
                                            {item.label}
                                        </option>
                                    ))}
                                </select>
                                <InputError message={errors.tax_condition} />
                            </div>
                        </>
                    )}

                    <div className="space-y-1 sm:col-span-2">
                        <Label htmlFor={`${prefix}-fiscal-address`}>
                            Domicilio Fiscal / Dirección Legal
                        </Label>
                        <Input
                            id={`${prefix}-fiscal-address`}
                            aria-invalid={Boolean(errors.fiscal_address)}
                            maxLength={300}
                            value={data.fiscal_address}
                            onChange={(e) =>
                                onChange(
                                    'fiscal_address',
                                    sanitizeGeneralTextInput(e.target.value),
                                )
                            }
                            placeholder="Ej. Av. Javier Prado Este 4200, Of. 501"
                        />
                        <InputError message={errors.fiscal_address} />
                    </div>

                    {country.territorial_labels.ubigeo && (
                        <div className="space-y-1">
                            <Label htmlFor={`${prefix}-ubigeo`}>
                                {country.territorial_labels.ubigeo}
                            </Label>
                            <Input
                                id={`${prefix}-ubigeo`}
                                aria-invalid={Boolean(errors.ubigeo)}
                                inputMode={
                                    country.code === 'PE' ? 'numeric' : 'text'
                                }
                                maxLength={country.code === 'PE' ? 6 : 12}
                                value={data.ubigeo}
                                onChange={(e) =>
                                    onChange(
                                        'ubigeo',
                                        country.code === 'PE'
                                            ? sanitizeDigitsInput(
                                                  e.target.value,
                                                  6,
                                              )
                                            : e.target.value
                                                  .toUpperCase()
                                                  .replace(/[^A-Z0-9-]/g, '')
                                                  .slice(0, 12),
                                    )
                                }
                                placeholder={
                                    country.code === 'PE' ? '150101' : ''
                                }
                            />
                            <InputError message={errors.ubigeo} />
                        </div>
                    )}

                    <div className="space-y-1">
                        <Label htmlFor={`${prefix}-state-region`}>
                            {country.territorial_labels.state_region}
                        </Label>
                        <Input
                            id={`${prefix}-state-region`}
                            aria-invalid={Boolean(errors.state_region)}
                            maxLength={100}
                            value={data.state_region}
                            onChange={(e) =>
                                onChange(
                                    'state_region',
                                    sanitizeTerritorialInput(e.target.value),
                                )
                            }
                            placeholder={
                                country.code === 'PE' ? 'Ej. Lima' : ''
                            }
                        />
                        <InputError message={errors.state_region} />
                    </div>

                    <div className="space-y-1">
                        <Label htmlFor={`${prefix}-city-province`}>
                            {country.territorial_labels.city_province}
                        </Label>
                        <Input
                            id={`${prefix}-city-province`}
                            aria-invalid={Boolean(errors.city_province)}
                            maxLength={100}
                            value={data.city_province}
                            onChange={(e) =>
                                onChange(
                                    'city_province',
                                    sanitizeTerritorialInput(e.target.value),
                                )
                            }
                            placeholder={
                                country.code === 'PE' ? 'Ej. Lima' : ''
                            }
                        />
                        <InputError message={errors.city_province} />
                    </div>

                    <div className="space-y-1">
                        <Label htmlFor={`${prefix}-district`}>
                            {country.territorial_labels.district}
                        </Label>
                        <Input
                            id={`${prefix}-district`}
                            aria-invalid={Boolean(errors.district)}
                            maxLength={100}
                            value={data.district}
                            onChange={(e) =>
                                onChange(
                                    'district',
                                    sanitizeTerritorialInput(e.target.value),
                                )
                            }
                            placeholder={
                                country.code === 'PE'
                                    ? 'Ej. Santiago de Surco'
                                    : ''
                            }
                        />
                        <InputError message={errors.district} />
                    </div>

                    <div className="space-y-1">
                        <Label htmlFor={`${prefix}-postal-code`}>
                            {country.territorial_labels.postal_code}
                        </Label>
                        <Input
                            id={`${prefix}-postal-code`}
                            aria-invalid={Boolean(errors.postal_code)}
                            inputMode={
                                country.code === 'PE' ? 'numeric' : 'text'
                            }
                            maxLength={country.code === 'PE' ? 5 : 12}
                            value={data.postal_code}
                            onChange={(e) =>
                                onChange(
                                    'postal_code',
                                    sanitizePostalCodeInput(
                                        e.target.value,
                                        country.code,
                                    ),
                                )
                            }
                            placeholder={
                                country.code === 'PE' ? '15023' : '110111'
                            }
                        />
                        <InputError message={errors.postal_code} />
                    </div>
                </div>
            )}

            {showRepNotes && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-1">
                        <Label htmlFor={`${prefix}-rep-doc-type`}>
                            Tipo Doc. Representante Legal
                        </Label>
                        <select
                            id={`${prefix}-rep-doc-type`}
                            aria-invalid={Boolean(errors.legal_rep_doc_type)}
                            className={SELECT_CLASS}
                            value={data.legal_rep_doc_type}
                            onChange={(e) => {
                                const nextType = e.target.value;
                                const nextSpec =
                                    catalog.rep_doc_types.find(
                                        (d) => d.code === nextType,
                                    ) ?? null;
                                onChange('legal_rep_doc_type', nextType);
                                onChange(
                                    'legal_rep_doc_number',
                                    nextSpec
                                        ? sanitizeRepDocNumberInput(
                                              data.legal_rep_doc_number,
                                              nextSpec,
                                          )
                                        : '',
                                );
                            }}
                        >
                            <option value="">Sin especificar</option>
                            {catalog.rep_doc_types.map((item) => (
                                <option key={item.code} value={item.code}>
                                    {item.label}
                                </option>
                            ))}
                        </select>
                        <InputError message={errors.legal_rep_doc_type} />
                    </div>

                    <div className="space-y-1">
                        <Label htmlFor={`${prefix}-rep-doc-number`}>
                            N° Documento Representante
                            {isRepDocNumberEnabled && (
                                <>
                                    {' '}
                                    <span className="text-destructive">*</span>
                                </>
                            )}
                        </Label>
                        <Input
                            id={`${prefix}-rep-doc-number`}
                            aria-invalid={Boolean(errors.legal_rep_doc_number)}
                            disabled={!isRepDocNumberEnabled}
                            inputMode={
                                repDocSpec?.numeric_only ? 'numeric' : 'text'
                            }
                            maxLength={repDocSpec?.max_length ?? 20}
                            value={data.legal_rep_doc_number}
                            onChange={(e) =>
                                onChange(
                                    'legal_rep_doc_number',
                                    sanitizeRepDocNumberInput(
                                        e.target.value,
                                        repDocSpec,
                                    ),
                                )
                            }
                            placeholder={
                                repDocSpec
                                    ? repDocSpec.placeholder
                                    : 'Seleccione primero el tipo de documento'
                            }
                        />
                        {repDocSpec && (
                            <p className="text-[11px] text-muted-foreground">
                                {repDocSpec.hint} (
                                {data.legal_rep_doc_number.length}/
                                {repDocSpec.max_length})
                            </p>
                        )}
                        <InputError message={errors.legal_rep_doc_number} />
                    </div>

                    <div className="space-y-1">
                        <Label htmlFor={`${prefix}-rep-position`}>
                            Cargo Legal
                        </Label>
                        <Input
                            id={`${prefix}-rep-position`}
                            aria-invalid={Boolean(errors.legal_rep_position)}
                            maxLength={100}
                            value={data.legal_rep_position}
                            onChange={(e) =>
                                onChange(
                                    'legal_rep_position',
                                    sanitizeRoleTitleInput(e.target.value),
                                )
                            }
                            placeholder="Ej. Gerente General"
                        />
                        <InputError message={errors.legal_rep_position} />
                    </div>

                    <div className="space-y-1">
                        <Label htmlFor={`${prefix}-rep-name`}>
                            Nombre Completo del Representante
                        </Label>
                        <Input
                            id={`${prefix}-rep-name`}
                            aria-invalid={Boolean(errors.legal_rep_name)}
                            maxLength={200}
                            value={data.legal_rep_name}
                            onChange={(e) =>
                                onChange(
                                    'legal_rep_name',
                                    sanitizePersonNameInput(e.target.value),
                                )
                            }
                            placeholder="Ej. María Mendoza Ríos"
                        />
                        <InputError message={errors.legal_rep_name} />
                    </div>

                    <div className="space-y-1">
                        <Label htmlFor={`${prefix}-economic-activity`}>
                            Actividad Económica / Giro (CIIU)
                        </Label>
                        <Input
                            id={`${prefix}-economic-activity`}
                            aria-invalid={Boolean(errors.economic_activity)}
                            maxLength={255}
                            value={data.economic_activity}
                            onChange={(e) =>
                                onChange(
                                    'economic_activity',
                                    sanitizeGeneralTextInput(e.target.value),
                                )
                            }
                            placeholder="Ej. 4711 - Venta al por menor"
                        />
                        <InputError message={errors.economic_activity} />
                    </div>

                    <div className="space-y-1">
                        <Label htmlFor={`${prefix}-website-url`}>
                            Sitio Web Corporativo
                        </Label>
                        <Input
                            id={`${prefix}-website-url`}
                            type="url"
                            aria-invalid={Boolean(errors.website_url)}
                            maxLength={255}
                            value={data.website_url}
                            onChange={(e) =>
                                onChange(
                                    'website_url',
                                    e.target.value.replace(/\s+/g, ''),
                                )
                            }
                            placeholder="https://empresa.pe"
                        />
                        <InputError message={errors.website_url} />
                    </div>

                    <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                        <Label htmlFor={`${prefix}-notes`}>
                            Observaciones / Notas Administrativas
                        </Label>
                        <textarea
                            id={`${prefix}-notes`}
                            rows={2}
                            aria-invalid={Boolean(errors.notes)}
                            maxLength={2000}
                            value={data.notes}
                            onChange={(e) =>
                                onChange(
                                    'notes',
                                    sanitizeMultilineInput(e.target.value),
                                )
                            }
                            placeholder="Notas internas del expediente SaaS..."
                            className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40"
                        />
                        <InputError message={errors.notes} />
                    </div>
                </div>
            )}
        </div>
    );
}
