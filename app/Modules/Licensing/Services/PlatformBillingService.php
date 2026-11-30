<?php

namespace App\Modules\Licensing\Services;

use App\Models\User;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Licensing\Enums\BillingCycle;
use App\Modules\Licensing\Enums\InvoiceStatus;
use App\Modules\Licensing\Enums\InvoiceType;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Enums\LicenseValidityStatus;
use App\Modules\Licensing\Enums\PaymentSource;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\PlatformInvoice;
use App\Modules\Licensing\Models\SubscriptionPlan;
use Carbon\CarbonInterface;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PlatformBillingService
{
    public function __construct(
        protected LicenseResolverService $licenseResolver
    ) {}

    /**
     * Create or update a subscription plan in the central SaaS catalog.
     *
     * @param  array{
     *     name: string,
     *     code: string,
     *     description?: string|null,
     *     billing_cycle: string,
     *     currency_code?: string|null,
     *     price: float|int|string,
     *     default_max_users: int,
     *     default_max_branches: int,
     *     default_grace_days: int,
     *     is_active?: bool,
     *     module_ids?: array<int, int|string>
     * }  $data
     *
     * @throws ValidationException
     */
    public function savePlan(?SubscriptionPlan $plan, array $data, ?User $actor = null): SubscriptionPlan
    {
        return DB::connection('central')->transaction(function () use ($plan, $data, $actor): SubscriptionPlan {
            $moduleIds = $this->licenseResolver->validateModuleDependencies($data['module_ids'] ?? []);
            $cycle = BillingCycle::from($data['billing_cycle']);
            $currency = strtoupper(trim($data['currency_code'] ?? 'PEN'));
            $price = max(0.0, round((float) $data['price'], 2));

            $isCreating = $plan === null;
            $oldValues = $plan ? [
                'name' => $plan->name,
                'code' => $plan->code,
                'billing_cycle' => $plan->billing_cycle->value,
                'price' => (float) $plan->price,
                'is_active' => $plan->is_active,
            ] : null;

            $attributes = [
                'name' => trim($data['name']),
                'code' => strtolower(trim($data['code'])),
                'description' => ! empty($data['description']) ? trim($data['description']) : null,
                'billing_cycle' => $cycle,
                'currency_code' => $currency,
                'price' => $price,
                'default_max_users' => max(1, (int) $data['default_max_users']),
                'default_max_branches' => max(1, (int) $data['default_max_branches']),
                'default_grace_days' => max(0, (int) $data['default_grace_days']),
                'is_active' => isset($data['is_active']) ? (bool) $data['is_active'] : true,
            ];

            if ($plan === null) {
                $plan = SubscriptionPlan::create($attributes);
            } else {
                $plan->update($attributes);
            }

            $plan->modules()->sync($moduleIds);
            $plan->load('modules');

            /** @var list<string> $moduleSlugs */
            $moduleSlugs = array_values(array_map('strval', $plan->modules->pluck('slug')->all()));

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => null,
                'action' => $isCreating ? 'platform.plan.created' : 'platform.plan.updated',
                'auditable_type' => $plan->getMorphClass(),
                'auditable_id' => (string) $plan->id,
                'old_values' => $oldValues,
                'new_values' => [
                    'name' => $plan->name,
                    'code' => $plan->code,
                    'billing_cycle' => $plan->billing_cycle->value,
                    'currency_code' => $plan->currency_code,
                    'price' => (float) $plan->price,
                    'default_max_users' => $plan->default_max_users,
                    'default_max_branches' => $plan->default_max_branches,
                    'is_active' => $plan->is_active,
                    'modules' => $moduleSlugs,
                ],
                'created_at' => now(),
            ]);

            return $plan;
        });
    }

    /**
     * Issue a new B2B platform invoice for a company (automated subscription period or extraordinary charge).
     *
     * @param  array{
     *     license_id?: int|null,
     *     invoice_number?: string|null,
     *     invoice_type?: string|null,
     *     extraordinary_category?: string|null,
     *     billing_period_start?: string|null,
     *     billing_period_end?: string|null,
     *     concept: string,
     *     currency_code?: string|null,
     *     total_amount: float|int|string,
     *     include_igv?: bool,
     *     issued_at?: string|null,
     *     due_at?: string|null,
     *     notes?: string|null
     * }  $data
     *
     * @throws ValidationException
     */
    public function issueInvoice(Company $company, array $data, ?User $actor = null): PlatformInvoice
    {
        return DB::connection('central')->transaction(function () use ($company, $data, $actor): PlatformInvoice {
            /** @var Company $lockedCompany */
            $lockedCompany = Company::where('id', $company->id)->lockForUpdate()->firstOrFail();

            if ($lockedCompany->administrative_status === CompanyStatus::Cancelled) {
                throw ValidationException::withMessages([
                    'company_id' => "No se pueden emitir comprobantes B2B a la empresa cancelada [{$lockedCompany->legal_name}].",
                ]);
            }

            $licenseId = ! empty($data['license_id']) ? (int) $data['license_id'] : null;
            if ($licenseId !== null) {
                $belongsToCompany = License::where('id', $licenseId)
                    ->where('company_id', $lockedCompany->id)
                    ->exists();

                if (! $belongsToCompany) {
                    throw ValidationException::withMessages([
                        'license_id' => 'La licencia seleccionada no pertenece a la empresa cliente.',
                    ]);
                }
            }

            $invoiceType = ! empty($data['invoice_type'])
                ? InvoiceType::from((string) $data['invoice_type'])
                : ((! empty($data['billing_period_start']) && ! empty($data['billing_period_end']))
                    ? InvoiceType::Subscription
                    : InvoiceType::Extraordinary);

            $extraordinaryCategory = $invoiceType === InvoiceType::Extraordinary
                ? ($data['extraordinary_category'] ?? 'other')
                : null;

            $periodStart = ! empty($data['billing_period_start'])
                ? Carbon::parse($data['billing_period_start'])->toDateString()
                : null;
            $periodEnd = ! empty($data['billing_period_end'])
                ? Carbon::parse($data['billing_period_end'])->toDateString()
                : null;

            if ($invoiceType === InvoiceType::Subscription && $licenseId !== null && $periodStart !== null && $periodEnd !== null) {
                $duplicateExists = PlatformInvoice::query()
                    ->where('license_id', $licenseId)
                    ->where('invoice_type', InvoiceType::Subscription->value)
                    ->whereDate('billing_period_start', $periodStart)
                    ->whereDate('billing_period_end', $periodEnd)
                    ->where('status', '!=', InvoiceStatus::Voided->value)
                    ->exists();

                if ($duplicateExists) {
                    throw ValidationException::withMessages([
                        'license_id' => "Ya existe un comprobante de suscripción vigente para esta licencia en el periodo ({$periodStart} al {$periodEnd}).",
                    ]);
                }
            }

            $totalAmount = round((float) $data['total_amount'], 2);
            if ($totalAmount <= 0) {
                throw ValidationException::withMessages([
                    'total_amount' => 'El importe total del comprobante debe ser mayor a 0.',
                ]);
            }

            $includeIgv = $data['include_igv'] ?? true;

            if ($includeIgv) {
                $subtotal = round($totalAmount / 1.18, 2);
                $taxAmount = round($totalAmount - $subtotal, 2);
            } else {
                $subtotal = $totalAmount;
                $taxAmount = 0.00;
            }

            $issuedAt = ! empty($data['issued_at']) ? Carbon::parse($data['issued_at']) : now();
            $dueAt = ! empty($data['due_at']) ? Carbon::parse($data['due_at']) : Carbon::instance($issuedAt)->addDays(7);

            if ($dueAt->copy()->startOfDay()->lessThan($issuedAt->copy()->startOfDay())) {
                throw ValidationException::withMessages([
                    'due_at' => 'La fecha de vencimiento no puede ser anterior a la fecha de emisión.',
                ]);
            }

            $status = ($dueAt->isPast() && ! $dueAt->isToday())
                ? InvoiceStatus::Overdue
                : InvoiceStatus::Pending;

            $invoiceNumber = ! empty($data['invoice_number'])
                ? strtoupper(trim($data['invoice_number']))
                : $this->generateUniqueInvoiceNumber();

            $invoice = PlatformInvoice::create([
                'company_id' => $lockedCompany->id,
                'license_id' => $licenseId,
                'invoice_number' => $invoiceNumber,
                'invoice_type' => $invoiceType,
                'extraordinary_category' => $extraordinaryCategory,
                'billing_period_start' => $periodStart,
                'billing_period_end' => $periodEnd,
                'concept' => trim($data['concept']),
                'currency_code' => strtoupper(trim($data['currency_code'] ?? 'PEN')),
                'subtotal' => $subtotal,
                'tax_amount' => $taxAmount,
                'total_amount' => $totalAmount,
                'status' => $status,
                'issued_at' => $issuedAt->toDateString(),
                'due_at' => $dueAt->toDateString(),
                'payment_token' => $this->generateUniquePaymentToken(),
                'notes' => ! empty($data['notes']) ? trim($data['notes']) : null,
                'created_by_user_id' => $actor?->id,
            ]);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => $lockedCompany->id,
                'action' => 'platform.invoice.issued',
                'auditable_type' => $invoice->getMorphClass(),
                'auditable_id' => (string) $invoice->id,
                'new_values' => [
                    'invoice_number' => $invoice->invoice_number,
                    'invoice_type' => $invoice->invoice_type->value,
                    'extraordinary_category' => $invoice->extraordinary_category,
                    'billing_period_start' => $periodStart,
                    'billing_period_end' => $periodEnd,
                    'concept' => $invoice->concept,
                    'currency_code' => $invoice->currency_code,
                    'total_amount' => (float) $invoice->total_amount,
                    'status' => $invoice->status->value,
                    'due_at' => $invoice->due_at->toDateString(),
                ],
                'created_at' => now(),
            ]);

            return $invoice;
        });
    }

    /**
     * Reconcile an offline bank payment as an audited exception, requiring a unique bank
     * operation reference and mandatory supporting voucher file.
     *
     * @param  array{
     *     payment_method: string,
     *     payment_reference?: string|null,
     *     paid_at?: string|null,
     *     notes?: string|null,
     *     evidence?: UploadedFile|null
     * }  $data
     *
     * @throws ValidationException
     */
    public function recordPayment(PlatformInvoice $invoice, array $data, ?User $actor = null): PlatformInvoice
    {
        $settled = DB::connection('central')->transaction(function () use ($invoice, $data, $actor): PlatformInvoice {
            /** @var PlatformInvoice $lockedInvoice */
            $lockedInvoice = PlatformInvoice::where('id', $invoice->id)->lockForUpdate()->firstOrFail();

            if ($lockedInvoice->status === InvoiceStatus::Paid) {
                throw ValidationException::withMessages([
                    'invoice' => "El documento {$lockedInvoice->invoice_number} ya se encuentra registrado como pagado.",
                ]);
            }

            if ($lockedInvoice->status === InvoiceStatus::Voided) {
                throw ValidationException::withMessages([
                    'invoice' => "No se puede registrar un pago sobre el documento anulado {$lockedInvoice->invoice_number}.",
                ]);
            }

            $reference = trim((string) ($data['payment_reference'] ?? ''));
            if ($reference === '') {
                throw ValidationException::withMessages([
                    'payment_reference' => 'El número de operación bancaria es obligatorio para conciliar manualmente.',
                ]);
            }

            $refDuplicate = PlatformInvoice::query()
                ->where('id', '!=', $lockedInvoice->id)
                ->where('payment_source', PaymentSource::ManualReconciliation->value)
                ->where('status', InvoiceStatus::Paid->value)
                ->whereRaw('LOWER(payment_reference) = ?', [strtolower($reference)])
                ->exists();

            if ($refDuplicate) {
                throw ValidationException::withMessages([
                    'payment_reference' => "El número de operación [{$reference}] ya fue utilizado para conciliar otro comprobante.",
                ]);
            }

            $evidence = $data['evidence'] ?? null;
            if (! $evidence instanceof UploadedFile) {
                throw ValidationException::withMessages([
                    'evidence' => 'Debe adjuntar el comprobante o voucher bancario como evidencia obligatoria.',
                ]);
            }

            $realPath = $evidence->getRealPath();
            $evidenceHash = $realPath !== false ? hash_file('sha256', $realPath) : null;
            $extension = strtolower($evidence->getClientOriginalExtension() ?: $evidence->extension() ?: 'bin');
            $filename = Str::uuid()->toString().'.'.$extension;
            $directory = "billing/evidence/{$lockedInvoice->company_id}";
            $storedPath = Storage::disk('local')->putFileAs($directory, $evidence, $filename);

            if (! is_string($storedPath) || $storedPath === '') {
                throw ValidationException::withMessages([
                    'evidence' => 'No fue posible almacenar de forma segura el voucher bancario.',
                ]);
            }

            $previousStatus = $lockedInvoice->status->value;
            $paidAt = ! empty($data['paid_at']) ? Carbon::parse($data['paid_at']) : now();

            $lockedInvoice->update([
                'status' => InvoiceStatus::Paid,
                'paid_at' => $paidAt,
                'payment_source' => PaymentSource::ManualReconciliation,
                'payment_method' => trim($data['payment_method']),
                'payment_reference' => $reference,
                'evidence_path' => $storedPath,
                'evidence_original_name' => Str::limit($evidence->getClientOriginalName(), 180, ''),
                'evidence_hash' => is_string($evidenceHash) ? $evidenceHash : null,
                'reconciled_by_user_id' => $actor?->id,
                'notes' => ! empty($data['notes']) ? trim($data['notes']) : $lockedInvoice->notes,
            ]);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => $lockedInvoice->company_id,
                'action' => 'platform.invoice.paid',
                'auditable_type' => $lockedInvoice->getMorphClass(),
                'auditable_id' => (string) $lockedInvoice->id,
                'old_values' => [
                    'status' => $previousStatus,
                ],
                'new_values' => [
                    'invoice_number' => $lockedInvoice->invoice_number,
                    'status' => $lockedInvoice->status->value,
                    'payment_source' => PaymentSource::ManualReconciliation->value,
                    'total_amount' => (float) $lockedInvoice->total_amount,
                    'payment_method' => $lockedInvoice->payment_method,
                    'payment_reference' => $lockedInvoice->payment_reference,
                    'evidence_hash' => $lockedInvoice->evidence_hash,
                    'reconciled_by_user_id' => $actor?->id,
                    'paid_at' => $lockedInvoice->paid_at?->toIso8601String(),
                ],
                'created_at' => now(),
            ]);

            return $lockedInvoice;
        });

        $company = $settled->company;
        if ($company instanceof Company) {
            app(PlatformDunningService::class)->reactivateIfDunningCleared($company, $actor);
        }

        return $settled;
    }

    /**
     * Automatically confirm payment received from a verified digital payment gateway webhook.
     * Idempotent when re-delivered for the same (gateway, transactionId).
     *
     * @throws ValidationException
     */
    public function confirmGatewayPayment(
        PlatformInvoice $invoice,
        string $gateway,
        string $transactionId,
        string $paymentMethod = 'card',
        ?CarbonInterface $paidAt = null
    ): PlatformInvoice {
        $settled = DB::connection('central')->transaction(function () use ($invoice, $gateway, $transactionId, $paymentMethod, $paidAt): PlatformInvoice {
            /** @var PlatformInvoice $lockedInvoice */
            $lockedInvoice = PlatformInvoice::where('id', $invoice->id)->lockForUpdate()->firstOrFail();

            $normalizedGateway = strtolower(trim($gateway));
            $normalizedTxId = trim($transactionId);

            if (
                $lockedInvoice->status === InvoiceStatus::Paid
                && $lockedInvoice->payment_gateway === $normalizedGateway
                && $lockedInvoice->gateway_transaction_id === $normalizedTxId
            ) {
                return $lockedInvoice;
            }

            if ($lockedInvoice->status === InvoiceStatus::Paid) {
                throw ValidationException::withMessages([
                    'invoice' => "El documento {$lockedInvoice->invoice_number} ya fue pagado previamente por otra transacción.",
                ]);
            }

            if ($lockedInvoice->status === InvoiceStatus::Voided) {
                throw ValidationException::withMessages([
                    'invoice' => "No se puede confirmar un cobro digital sobre el comprobante anulado {$lockedInvoice->invoice_number}.",
                ]);
            }

            $previousStatus = $lockedInvoice->status->value;
            $resolvedPaidAt = $paidAt ? Carbon::instance($paidAt) : now();

            $lockedInvoice->update([
                'status' => InvoiceStatus::Paid,
                'paid_at' => $resolvedPaidAt,
                'payment_source' => PaymentSource::GatewayWebhook,
                'payment_gateway' => $normalizedGateway,
                'gateway_transaction_id' => $normalizedTxId,
                'payment_method' => trim($paymentMethod),
                'payment_reference' => $normalizedTxId,
            ]);

            CentralAuditLog::create([
                'user_id' => null,
                'company_id' => $lockedInvoice->company_id,
                'action' => 'platform.invoice.gateway_paid',
                'auditable_type' => $lockedInvoice->getMorphClass(),
                'auditable_id' => (string) $lockedInvoice->id,
                'old_values' => [
                    'status' => $previousStatus,
                ],
                'new_values' => [
                    'invoice_number' => $lockedInvoice->invoice_number,
                    'status' => InvoiceStatus::Paid->value,
                    'payment_source' => PaymentSource::GatewayWebhook->value,
                    'payment_gateway' => $normalizedGateway,
                    'gateway_transaction_id' => $normalizedTxId,
                    'total_amount' => (float) $lockedInvoice->total_amount,
                    'paid_at' => $resolvedPaidAt->toIso8601String(),
                ],
                'created_at' => now(),
            ]);

            return $lockedInvoice;
        });

        $company = $settled->company;
        if ($company instanceof Company) {
            app(PlatformDunningService::class)->reactivateIfDunningCleared($company);
        }

        return $settled;
    }

    /**
     * Run the automated idempotent B2B billing cycle:
     * 1. Marks overdue pending invoices whose due_at has passed.
     * 2. Generates at most one subscription invoice per active recurring license period within leadDays.
     *
     * @return array{
     *     invoices_generated: int,
     *     invoices_marked_overdue: int,
     *     skipped_existing: int,
     *     generated_numbers: list<string>
     * }
     */
    public function runAutomatedBillingCycle(?User $actor = null, int $leadDays = 5): array
    {
        $today = Carbon::now()->startOfDay();
        $horizon = Carbon::now()->addDays(max(0, $leadDays))->endOfDay();

        $markedOverdue = PlatformInvoice::query()
            ->where('status', InvoiceStatus::Pending->value)
            ->whereDate('due_at', '<', $today->toDateString())
            ->update([
                'status' => InvoiceStatus::Overdue->value,
                'updated_at' => now(),
            ]);

        $recurringLicenses = License::query()
            ->with('company')
            ->where('administrative_status', LicenseAdministrativeStatus::Active->value)
            ->whereIn('billing_cycle', [BillingCycle::Monthly->value, BillingCycle::Annual->value])
            ->get();

        $generated = 0;
        $skippedExisting = 0;
        /** @var list<string> $generatedNumbers */
        $generatedNumbers = [];

        foreach ($recurringLicenses as $license) {
            $company = $license->company;
            if ($company->administrative_status !== CompanyStatus::Active) {
                continue;
            }

            $netPrice = $license->netPrice();
            if ($netPrice <= 0) {
                continue;
            }

            $periodStart = Carbon::instance($license->starts_at)->startOfDay();
            $licenseExpiry = $license->expires_at !== null
                ? Carbon::instance($license->expires_at)->startOfDay()
                : null;

            while ($periodStart->lessThanOrEqualTo($horizon)) {
                if ($licenseExpiry !== null && $periodStart->greaterThanOrEqualTo($licenseExpiry)) {
                    break;
                }

                $nextBoundary = $license->billing_cycle === BillingCycle::Annual
                    ? $periodStart->copy()->addYearNoOverflow()
                    : $periodStart->copy()->addMonthNoOverflow();

                $periodEnd = ($licenseExpiry !== null && $nextBoundary->greaterThan($licenseExpiry))
                    ? $licenseExpiry->copy()
                    : $nextBoundary;

                // Only bill currently active or upcoming cycles within the lead horizon
                if ($periodEnd->greaterThan($today)) {
                    $startStr = $periodStart->toDateString();
                    $endStr = $periodEnd->toDateString();

                    $alreadyBilled = PlatformInvoice::query()
                        ->where('license_id', $license->id)
                        ->where('invoice_type', InvoiceType::Subscription->value)
                        ->whereDate('billing_period_start', $startStr)
                        ->whereDate('billing_period_end', $endStr)
                        ->where('status', '!=', InvoiceStatus::Voided->value)
                        ->exists();

                    if ($alreadyBilled) {
                        $skippedExisting++;
                    } else {
                        $dueAt = $periodStart->copy()->addDays(7);
                        $issued = $this->issueInvoice(
                            company: $company,
                            data: [
                                'license_id' => $license->id,
                                'invoice_type' => InvoiceType::Subscription->value,
                                'billing_period_start' => $startStr,
                                'billing_period_end' => $endStr,
                                'concept' => sprintf(
                                    'Suscripción %s (%s) — Periodo %s al %s',
                                    $license->plan_name,
                                    $license->license_key,
                                    $periodStart->format('d/m/Y'),
                                    $periodEnd->format('d/m/Y')
                                ),
                                'currency_code' => $license->currency_code,
                                'total_amount' => $netPrice,
                                'include_igv' => true,
                                'issued_at' => $today->toDateString(),
                                'due_at' => $dueAt->greaterThan($today) ? $dueAt->toDateString() : $today->copy()->addDays(7)->toDateString(),
                            ],
                            actor: $actor
                        );

                        $generated++;
                        $generatedNumbers[] = $issued->invoice_number;
                    }
                }

                $periodStart = $nextBoundary;
            }
        }

        if ($generated > 0 || $markedOverdue > 0) {
            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => null,
                'action' => 'platform.billing.cycle_executed',
                'auditable_type' => PlatformInvoice::class,
                'auditable_id' => 'cycle',
                'new_values' => [
                    'invoices_generated' => $generated,
                    'invoices_marked_overdue' => $markedOverdue,
                    'skipped_existing' => $skippedExisting,
                    'generated_numbers' => $generatedNumbers,
                ],
                'created_at' => now(),
            ]);
        }

        return [
            'invoices_generated' => $generated,
            'invoices_marked_overdue' => $markedOverdue,
            'skipped_existing' => $skippedExisting,
            'generated_numbers' => $generatedNumbers,
        ];
    }

    /**
     * Void a pending or overdue invoice.
     *
     * @throws ValidationException
     */
    public function voidInvoice(PlatformInvoice $invoice, ?string $reason = null, ?User $actor = null): PlatformInvoice
    {
        return DB::connection('central')->transaction(function () use ($invoice, $reason, $actor): PlatformInvoice {
            /** @var PlatformInvoice $lockedInvoice */
            $lockedInvoice = PlatformInvoice::where('id', $invoice->id)->lockForUpdate()->firstOrFail();

            if ($lockedInvoice->status === InvoiceStatus::Paid) {
                throw ValidationException::withMessages([
                    'invoice' => "No se puede anular directamente el documento {$lockedInvoice->invoice_number} porque ya se encuentra pagado.",
                ]);
            }

            if ($lockedInvoice->status === InvoiceStatus::Voided) {
                throw ValidationException::withMessages([
                    'invoice' => "El documento {$lockedInvoice->invoice_number} ya está anulado.",
                ]);
            }

            $previousStatus = $lockedInvoice->status->value;
            $updatedNotes = $reason
                ? trim(($lockedInvoice->notes ? $lockedInvoice->notes.' | ' : '').'Anulado: '.$reason)
                : $lockedInvoice->notes;

            $lockedInvoice->update([
                'status' => InvoiceStatus::Voided,
                'notes' => $updatedNotes,
            ]);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => $lockedInvoice->company_id,
                'action' => 'platform.invoice.voided',
                'auditable_type' => $lockedInvoice->getMorphClass(),
                'auditable_id' => (string) $lockedInvoice->id,
                'old_values' => [
                    'status' => $previousStatus,
                ],
                'new_values' => [
                    'invoice_number' => $lockedInvoice->invoice_number,
                    'status' => $lockedInvoice->status->value,
                    'reason' => $reason,
                ],
                'created_at' => now(),
            ]);

            return $lockedInvoice;
        });
    }

    /**
     * Calculate consolidated SaaS financial metrics (MRR, ARR, ARPU, Receivables, Aging, Revenue by Plan).
     *
     * @return array{
     *     currency_code: string,
     *     mrr: float,
     *     arr: float,
     *     arpu: float,
     *     active_paying_companies: int,
     *     collected_total: float,
     *     collected_last_30_days: float,
     *     pending_receivables: float,
     *     overdue_receivables: float,
     *     paid_invoices_count: int,
     *     pending_invoices_count: int,
     *     overdue_invoices_count: int,
     *     voided_invoices_count: int,
     *     collection_rate: float,
     *     aging: array{
     *         days_1_15: array{amount: float, count: int},
     *         days_16_30: array{amount: float, count: int},
     *         days_over_30: array{amount: float, count: int}
     *     },
     *     totals_by_currency: list<array{
     *         currency_code: string,
     *         collected_total: float,
     *         pending_receivables: float,
     *         overdue_receivables: float
     *     }>,
     *     revenue_by_plan: list<array{plan_name: string, companies_count: int, mrr: float}>
     * }
     */
    public function calculateFinancialSummary(): array
    {
        $activeCompanies = Company::query()
            ->where('administrative_status', CompanyStatus::Active)
            ->with([
                'licenses' => fn ($query) => $query
                    ->where('administrative_status', LicenseAdministrativeStatus::Active->value)
                    ->with(['modules' => fn ($mq) => $mq->where('status', 'active')]),
            ])
            ->get();

        $mrr = 0.0;
        $payingCompaniesCount = 0;
        /** @var array<string, array{plan_name: string, companies_count: int, mrr: float}> $byPlan */
        $byPlan = [];

        foreach ($activeCompanies as $company) {
            $effective = $this->licenseResolver->resolveEffectiveLicense($company);
            $license = $effective->license;

            if (
                $license instanceof License
                && in_array($effective->validityStatus, [LicenseValidityStatus::Active, LicenseValidityStatus::GracePeriod], true)
            ) {
                $licenseMrr = $license->mrrEquivalent();
                $mrr += $licenseMrr;

                if ($licenseMrr > 0) {
                    $payingCompaniesCount++;
                }

                $planKey = $license->plan_name;
                if (! isset($byPlan[$planKey])) {
                    $byPlan[$planKey] = [
                        'plan_name' => $planKey,
                        'companies_count' => 0,
                        'mrr' => 0.0,
                    ];
                }
                $byPlan[$planKey]['companies_count']++;
                $byPlan[$planKey]['mrr'] = round($byPlan[$planKey]['mrr'] + $licenseMrr, 2);
            }
        }

        $mrr = round($mrr, 2);
        $arr = round($mrr * 12, 2);
        $arpu = $payingCompaniesCount > 0 ? round($mrr / $payingCompaniesCount, 2) : 0.0;

        $todayStr = now()->toDateString();
        $thirtyDaysAgoStr = now()->subDays(30)->toIso8601String();
        $cutoff15Str = now()->subDays(15)->toDateString();
        $cutoff30Str = now()->subDays(30)->toDateString();

        $paidStatus = InvoiceStatus::Paid->value;
        $pendingStatus = InvoiceStatus::Pending->value;
        $overdueStatus = InvoiceStatus::Overdue->value;
        $voidedStatus = InvoiceStatus::Voided->value;

        $overduePredicate = "(status = '{$overdueStatus}' OR (status = '{$pendingStatus}' AND due_at < CAST(? AS date)))";
        $pendingPredicate = "(status = '{$pendingStatus}' AND due_at >= CAST(? AS date))";

        /** @var list<object{
         *     currency_code: string,
         *     collected_total: numeric-string|float,
         *     collected_last_30_days: numeric-string|float,
         *     pending_receivables: numeric-string|float,
         *     overdue_receivables: numeric-string|float,
         *     paid_invoices_count: int|numeric-string,
         *     pending_invoices_count: int|numeric-string,
         *     overdue_invoices_count: int|numeric-string,
         *     voided_invoices_count: int|numeric-string,
         *     aging_1_15_amount: numeric-string|float,
         *     aging_1_15_count: int|numeric-string,
         *     aging_16_30_amount: numeric-string|float,
         *     aging_16_30_count: int|numeric-string,
         *     aging_over_30_amount: numeric-string|float,
         *     aging_over_30_count: int|numeric-string
         * }> $aggregateRows */
        $aggregateRows = DB::connection('central')->select("
            SELECT
                currency_code,
                COALESCE(SUM(CASE WHEN status = '{$paidStatus}' THEN total_amount ELSE 0 END), 0) AS collected_total,
                COALESCE(SUM(CASE WHEN status = '{$paidStatus}' AND paid_at IS NOT NULL AND paid_at >= CAST(? AS timestamp with time zone) THEN total_amount ELSE 0 END), 0) AS collected_last_30_days,
                COALESCE(SUM(CASE WHEN {$pendingPredicate} THEN total_amount ELSE 0 END), 0) AS pending_receivables,
                COALESCE(SUM(CASE WHEN {$overduePredicate} THEN total_amount ELSE 0 END), 0) AS overdue_receivables,
                SUM(CASE WHEN status = '{$paidStatus}' THEN 1 ELSE 0 END) AS paid_invoices_count,
                SUM(CASE WHEN {$pendingPredicate} THEN 1 ELSE 0 END) AS pending_invoices_count,
                SUM(CASE WHEN {$overduePredicate} THEN 1 ELSE 0 END) AS overdue_invoices_count,
                SUM(CASE WHEN status = '{$voidedStatus}' THEN 1 ELSE 0 END) AS voided_invoices_count,
                COALESCE(SUM(CASE WHEN {$overduePredicate} AND due_at >= CAST(? AS date) THEN total_amount ELSE 0 END), 0) AS aging_1_15_amount,
                SUM(CASE WHEN {$overduePredicate} AND due_at >= CAST(? AS date) THEN 1 ELSE 0 END) AS aging_1_15_count,
                COALESCE(SUM(CASE WHEN {$overduePredicate} AND due_at < CAST(? AS date) AND due_at >= CAST(? AS date) THEN total_amount ELSE 0 END), 0) AS aging_16_30_amount,
                SUM(CASE WHEN {$overduePredicate} AND due_at < CAST(? AS date) AND due_at >= CAST(? AS date) THEN 1 ELSE 0 END) AS aging_16_30_count,
                COALESCE(SUM(CASE WHEN {$overduePredicate} AND due_at < CAST(? AS date) THEN total_amount ELSE 0 END), 0) AS aging_over_30_amount,
                SUM(CASE WHEN {$overduePredicate} AND due_at < CAST(? AS date) THEN 1 ELSE 0 END) AS aging_over_30_count
            FROM platform_invoices
            GROUP BY currency_code
            ORDER BY currency_code
        ", [
            $thirtyDaysAgoStr,
            $todayStr,
            $todayStr,
            $todayStr,
            $todayStr,
            $todayStr,
            $cutoff15Str,
            $todayStr,
            $cutoff15Str,
            $todayStr,
            $cutoff15Str,
            $cutoff30Str,
            $todayStr,
            $cutoff15Str,
            $cutoff30Str,
            $todayStr,
            $cutoff30Str,
            $todayStr,
            $cutoff30Str,
        ]);

        $collectedTotal = 0.0;
        $collectedLast30Days = 0.0;
        $pendingReceivables = 0.0;
        $overdueReceivables = 0.0;
        $paidCount = 0;
        $pendingCount = 0;
        $overdueCount = 0;
        $voidedCount = 0;
        $aging1to15Amount = 0.0;
        $aging1to15Count = 0;
        $aging16to30Amount = 0.0;
        $aging16to30Count = 0;
        $agingOver30Amount = 0.0;
        $agingOver30Count = 0;
        $totalsByCurrency = [];

        foreach ($aggregateRows as $row) {
            $curCollected = round((float) $row->collected_total, 2);
            $curPending = round((float) $row->pending_receivables, 2);
            $curOverdue = round((float) $row->overdue_receivables, 2);

            $collectedTotal += $curCollected;
            $collectedLast30Days += (float) $row->collected_last_30_days;
            $pendingReceivables += $curPending;
            $overdueReceivables += $curOverdue;

            $paidCount += (int) $row->paid_invoices_count;
            $pendingCount += (int) $row->pending_invoices_count;
            $overdueCount += (int) $row->overdue_invoices_count;
            $voidedCount += (int) $row->voided_invoices_count;

            $aging1to15Amount += (float) $row->aging_1_15_amount;
            $aging1to15Count += (int) $row->aging_1_15_count;
            $aging16to30Amount += (float) $row->aging_16_30_amount;
            $aging16to30Count += (int) $row->aging_16_30_count;
            $agingOver30Amount += (float) $row->aging_over_30_amount;
            $agingOver30Count += (int) $row->aging_over_30_count;

            $totalsByCurrency[] = [
                'currency_code' => $row->currency_code,
                'collected_total' => $curCollected,
                'pending_receivables' => $curPending,
                'overdue_receivables' => $curOverdue,
            ];
        }

        $totalActiveBilled = $collectedTotal + $pendingReceivables + $overdueReceivables;
        $collectionRate = $totalActiveBilled > 0
            ? round(($collectedTotal / $totalActiveBilled) * 100, 1)
            : 100.0;

        $revenueByPlanList = array_values($byPlan);
        usort($revenueByPlanList, fn (array $a, array $b): int => $b['mrr'] <=> $a['mrr']);

        return [
            'currency_code' => 'PEN',
            'mrr' => $mrr,
            'arr' => $arr,
            'arpu' => $arpu,
            'active_paying_companies' => $payingCompaniesCount,
            'collected_total' => round($collectedTotal, 2),
            'collected_last_30_days' => round($collectedLast30Days, 2),
            'pending_receivables' => round($pendingReceivables, 2),
            'overdue_receivables' => round($overdueReceivables, 2),
            'paid_invoices_count' => $paidCount,
            'pending_invoices_count' => $pendingCount,
            'overdue_invoices_count' => $overdueCount,
            'voided_invoices_count' => $voidedCount,
            'collection_rate' => $collectionRate,
            'aging' => [
                'days_1_15' => ['amount' => round($aging1to15Amount, 2), 'count' => $aging1to15Count],
                'days_16_30' => ['amount' => round($aging16to30Amount, 2), 'count' => $aging16to30Count],
                'days_over_30' => ['amount' => round($agingOver30Amount, 2), 'count' => $agingOver30Count],
            ],
            'totals_by_currency' => $totalsByCurrency,
            'revenue_by_plan' => $revenueByPlanList,
        ];
    }

    /**
     * Generate a sequential-looking unique invoice number (e.g., F001-000005)
     * protected by a PostgreSQL transaction-scoped advisory lock.
     */
    protected function generateUniqueInvoiceNumber(): string
    {
        $centralConn = DB::connection('central');
        if ($centralConn->getDriverName() === 'pgsql') {
            $centralConn->selectOne("SELECT pg_advisory_xact_lock(hashtext('rec_platform_invoice_seq'))");
        }

        $nextNumber = ((int) PlatformInvoice::max('id')) + 1;

        do {
            $candidate = sprintf('F001-%06d', $nextNumber);
            $nextNumber++;
        } while (PlatformInvoice::where('invoice_number', $candidate)->exists());

        return $candidate;
    }

    /**
     * Generate a unique payment token for customer-facing payment links and QRs.
     */
    protected function generateUniquePaymentToken(): string
    {
        do {
            $token = 'pay_'.Str::lower(Str::random(36));
        } while (PlatformInvoice::where('payment_token', $token)->exists());

        return $token;
    }
}
