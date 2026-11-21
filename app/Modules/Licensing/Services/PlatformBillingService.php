<?php

namespace App\Modules\Licensing\Services;

use App\Models\User;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Licensing\Enums\BillingCycle;
use App\Modules\Licensing\Enums\InvoiceStatus;
use App\Modules\Licensing\Enums\LicenseValidityStatus;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\PlatformInvoice;
use App\Modules\Licensing\Models\SubscriptionPlan;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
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
     * Issue a new B2B platform invoice for a company (and optionally a specific license).
     *
     * @param  array{
     *     license_id?: int|null,
     *     invoice_number?: string|null,
     *     concept: string,
     *     currency_code?: string|null,
     *     total_amount: float|int|string,
     *     include_igv?: bool,
     *     issued_at?: string|null,
     *     due_at?: string|null,
     *     mark_as_paid?: bool,
     *     payment_method?: string|null,
     *     payment_reference?: string|null,
     *     notes?: string|null
     * }  $data
     */
    public function issueInvoice(Company $company, array $data, ?User $actor = null): PlatformInvoice
    {
        return DB::connection('central')->transaction(function () use ($company, $data, $actor): PlatformInvoice {
            $totalAmount = max(0.0, round((float) $data['total_amount'], 2));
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

            $markAsPaid = (bool) ($data['mark_as_paid'] ?? false);
            $status = $markAsPaid
                ? InvoiceStatus::Paid
                : ($dueAt->isPast() && ! $dueAt->isToday() ? InvoiceStatus::Overdue : InvoiceStatus::Pending);

            $invoiceNumber = ! empty($data['invoice_number'])
                ? strtoupper(trim($data['invoice_number']))
                : $this->generateUniqueInvoiceNumber();

            $invoice = PlatformInvoice::create([
                'company_id' => $company->id,
                'license_id' => ! empty($data['license_id']) ? (int) $data['license_id'] : null,
                'invoice_number' => $invoiceNumber,
                'concept' => trim($data['concept']),
                'currency_code' => strtoupper(trim($data['currency_code'] ?? 'PEN')),
                'subtotal' => $subtotal,
                'tax_amount' => $taxAmount,
                'total_amount' => $totalAmount,
                'status' => $status,
                'issued_at' => $issuedAt->toDateString(),
                'due_at' => $dueAt->toDateString(),
                'paid_at' => $markAsPaid ? now() : null,
                'payment_method' => $markAsPaid ? ($data['payment_method'] ?? 'transfer') : null,
                'payment_reference' => $markAsPaid && ! empty($data['payment_reference']) ? trim($data['payment_reference']) : null,
                'notes' => ! empty($data['notes']) ? trim($data['notes']) : null,
                'created_by_user_id' => $actor?->id,
            ]);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => $company->id,
                'action' => 'platform.invoice.issued',
                'auditable_type' => $invoice->getMorphClass(),
                'auditable_id' => (string) $invoice->id,
                'new_values' => [
                    'invoice_number' => $invoice->invoice_number,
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
     * Record a payment against a pending or overdue invoice.
     *
     * @param  array{
     *     payment_method: string,
     *     payment_reference?: string|null,
     *     paid_at?: string|null,
     *     notes?: string|null
     * }  $data
     *
     * @throws ValidationException
     */
    public function recordPayment(PlatformInvoice $invoice, array $data, ?User $actor = null): PlatformInvoice
    {
        return DB::connection('central')->transaction(function () use ($invoice, $data, $actor): PlatformInvoice {
            if ($invoice->status === InvoiceStatus::Paid) {
                throw ValidationException::withMessages([
                    'invoice' => "El documento {$invoice->invoice_number} ya se encuentra registrado como pagado.",
                ]);
            }

            if ($invoice->status === InvoiceStatus::Voided) {
                throw ValidationException::withMessages([
                    'invoice' => "No se puede registrar un pago sobre el documento anulado {$invoice->invoice_number}.",
                ]);
            }

            $previousStatus = $invoice->status->value;
            $paidAt = ! empty($data['paid_at']) ? Carbon::parse($data['paid_at']) : now();

            $invoice->update([
                'status' => InvoiceStatus::Paid,
                'paid_at' => $paidAt,
                'payment_method' => trim($data['payment_method']),
                'payment_reference' => ! empty($data['payment_reference']) ? trim($data['payment_reference']) : null,
                'notes' => ! empty($data['notes']) ? trim($data['notes']) : $invoice->notes,
            ]);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => $invoice->company_id,
                'action' => 'platform.invoice.paid',
                'auditable_type' => $invoice->getMorphClass(),
                'auditable_id' => (string) $invoice->id,
                'old_values' => [
                    'status' => $previousStatus,
                ],
                'new_values' => [
                    'invoice_number' => $invoice->invoice_number,
                    'status' => $invoice->status->value,
                    'total_amount' => (float) $invoice->total_amount,
                    'payment_method' => $invoice->payment_method,
                    'payment_reference' => $invoice->payment_reference,
                    'paid_at' => $invoice->paid_at?->toIso8601String(),
                ],
                'created_at' => now(),
            ]);

            return $invoice;
        });
    }

    /**
     * Void a pending or overdue invoice.
     *
     * @throws ValidationException
     */
    public function voidInvoice(PlatformInvoice $invoice, ?string $reason = null, ?User $actor = null): PlatformInvoice
    {
        return DB::connection('central')->transaction(function () use ($invoice, $reason, $actor): PlatformInvoice {
            if ($invoice->status === InvoiceStatus::Paid) {
                throw ValidationException::withMessages([
                    'invoice' => "No se puede anular directamente el documento {$invoice->invoice_number} porque ya se encuentra pagado.",
                ]);
            }

            if ($invoice->status === InvoiceStatus::Voided) {
                throw ValidationException::withMessages([
                    'invoice' => "El documento {$invoice->invoice_number} ya está anulado.",
                ]);
            }

            $previousStatus = $invoice->status->value;
            $updatedNotes = $reason
                ? trim(($invoice->notes ? $invoice->notes.' | ' : '').'Anulado: '.$reason)
                : $invoice->notes;

            $invoice->update([
                'status' => InvoiceStatus::Voided,
                'notes' => $updatedNotes,
            ]);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => $invoice->company_id,
                'action' => 'platform.invoice.voided',
                'auditable_type' => $invoice->getMorphClass(),
                'auditable_id' => (string) $invoice->id,
                'old_values' => [
                    'status' => $previousStatus,
                ],
                'new_values' => [
                    'invoice_number' => $invoice->invoice_number,
                    'status' => $invoice->status->value,
                    'reason' => $reason,
                ],
                'created_at' => now(),
            ]);

            return $invoice;
        });
    }

    /**
     * Calculate consolidated SaaS financial metrics (MRR, ARR, ARPU, Receivables, Revenue by Plan).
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
     *     revenue_by_plan: list<array{plan_name: string, companies_count: int, mrr: float}>
     * }
     */
    public function calculateFinancialSummary(): array
    {
        $activeCompanies = Company::where('administrative_status', CompanyStatus::Active)->get();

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

        $allInvoices = PlatformInvoice::all();
        $today = now()->startOfDay();
        $thirtyDaysAgo = now()->subDays(30);

        $collectedTotal = 0.0;
        $collectedLast30Days = 0.0;
        $pendingReceivables = 0.0;
        $overdueReceivables = 0.0;
        $paidCount = 0;
        $pendingCount = 0;
        $overdueCount = 0;

        foreach ($allInvoices as $invoice) {
            $amount = (float) $invoice->total_amount;

            if ($invoice->status === InvoiceStatus::Paid) {
                $collectedTotal += $amount;
                $paidCount++;
                if ($invoice->paid_at !== null && $invoice->paid_at->greaterThanOrEqualTo($thirtyDaysAgo)) {
                    $collectedLast30Days += $amount;
                }
            } elseif ($invoice->status === InvoiceStatus::Overdue || ($invoice->status === InvoiceStatus::Pending && $invoice->due_at->lessThan($today))) {
                $overdueReceivables += $amount;
                $overdueCount++;
            } elseif ($invoice->status === InvoiceStatus::Pending) {
                $pendingReceivables += $amount;
                $pendingCount++;
            }
        }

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
            'revenue_by_plan' => $revenueByPlanList,
        ];
    }

    /**
     * Generate a sequential-looking unique invoice number (e.g., F001-000005).
     */
    protected function generateUniqueInvoiceNumber(): string
    {
        $nextNumber = ((int) PlatformInvoice::max('id')) + 1;

        do {
            $candidate = sprintf('F001-%06d', $nextNumber);
            $nextNumber++;
        } while (PlatformInvoice::where('invoice_number', $candidate)->exists());

        return $candidate;
    }
}
