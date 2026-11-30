<?php

namespace App\Modules\Licensing\Services;

use App\Models\User;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Licensing\Enums\InvoiceStatus;
use App\Modules\Licensing\Models\PlatformInvoice;
use App\Modules\Licensing\Notifications\InvoiceDunningNotification;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;

class PlatformDunningService
{
    public const DUNNING_REASON_PREFIX = 'DUNNING:';

    /**
     * Execute automated B2B collections dunning:
     * - Level 1: Upcoming reminder (<= 5 days before due_at)
     * - Level 2: Overdue notice during grace period (due_at < today <= grace_end)
     * - Level 3: Auto-suspend company after grace period expires (today > grace_end)
     *
     * @return array{
     *     reminders_sent: int,
     *     overdue_notices_sent: int,
     *     companies_suspended: int,
     *     skipped: int
     * }
     */
    public function runDunningCycle(?User $actor = null): array
    {
        $today = Carbon::now()->startOfDay();

        $openInvoices = PlatformInvoice::query()
            ->with(['company', 'license'])
            ->whereIn('status', [InvoiceStatus::Pending->value, InvoiceStatus::Overdue->value])
            ->orderBy('due_at')
            ->get();

        $remindersSent = 0;
        $overdueNoticesSent = 0;
        $companiesSuspended = 0;
        $skipped = 0;

        foreach ($openInvoices as $invoice) {
            $company = $invoice->company;
            if (! $company instanceof Company || $company->administrative_status === CompanyStatus::Cancelled) {
                $skipped++;

                continue;
            }

            if (! is_string($invoice->payment_token) || $invoice->payment_token === '') {
                $skipped++;

                continue;
            }

            $dueDate = Carbon::instance($invoice->due_at)->startOfDay();
            $graceDays = $invoice->license !== null ? max(0, (int) $invoice->license->grace_period_days) : 5;
            $graceEnd = $dueDate->copy()->addDays($graceDays);
            $checkoutUrl = url("/pay/{$invoice->payment_token}");

            if ($today->greaterThan($graceEnd) && $invoice->dunning_level < 3) {
                $wasSuspendedHere = $this->applySuspensionStage($invoice, $company, $actor);
                if ($wasSuspendedHere) {
                    $companiesSuspended++;
                }

                $this->dispatchNotification(
                    $company,
                    new InvoiceDunningNotification(
                        invoice: $invoice,
                        stage: 'suspended',
                        daysDelta: (int) $dueDate->diffInDays($today),
                        checkoutUrl: $checkoutUrl,
                    )
                );

                continue;
            }

            if ($today->greaterThan($dueDate) && $today->lessThanOrEqualTo($graceEnd) && $invoice->dunning_level < 2) {
                $invoice->update([
                    'status' => InvoiceStatus::Overdue,
                    'dunning_level' => 2,
                    'last_dunning_sent_at' => now(),
                ]);

                $this->dispatchNotification(
                    $company,
                    new InvoiceDunningNotification(
                        invoice: $invoice,
                        stage: 'overdue',
                        daysDelta: (int) $dueDate->diffInDays($today),
                        checkoutUrl: $checkoutUrl,
                    )
                );

                $overdueNoticesSent++;

                continue;
            }

            if ($today->lessThanOrEqualTo($dueDate) && $today->diffInDays($dueDate) <= 5 && $invoice->dunning_level < 1) {
                $invoice->update([
                    'dunning_level' => 1,
                    'last_dunning_sent_at' => now(),
                ]);

                $this->dispatchNotification(
                    $company,
                    new InvoiceDunningNotification(
                        invoice: $invoice,
                        stage: 'upcoming',
                        daysDelta: (int) $today->diffInDays($dueDate),
                        checkoutUrl: $checkoutUrl,
                    )
                );

                $remindersSent++;

                continue;
            }

            $skipped++;
        }

        if ($remindersSent > 0 || $overdueNoticesSent > 0 || $companiesSuspended > 0) {
            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => null,
                'action' => 'platform.billing.dunning_executed',
                'auditable_type' => PlatformInvoice::class,
                'auditable_id' => 'dunning',
                'new_values' => [
                    'reminders_sent' => $remindersSent,
                    'overdue_notices_sent' => $overdueNoticesSent,
                    'companies_suspended' => $companiesSuspended,
                    'skipped' => $skipped,
                ],
                'created_at' => now(),
            ]);
        }

        return [
            'reminders_sent' => $remindersSent,
            'overdue_notices_sent' => $overdueNoticesSent,
            'companies_suspended' => $companiesSuspended,
            'skipped' => $skipped,
        ];
    }

    /**
     * Automatically reactivate a company that was suspended solely by automated dunning
     * once no invoices remain past their grace period.
     */
    public function reactivateIfDunningCleared(Company $company, ?User $actor = null): bool
    {
        return DB::connection('central')->transaction(function () use ($company, $actor): bool {
            /** @var Company $lockedCompany */
            $lockedCompany = Company::where('id', $company->id)->lockForUpdate()->firstOrFail();

            if (
                $lockedCompany->administrative_status !== CompanyStatus::Suspended
                || ! str_starts_with((string) $lockedCompany->status_reason, self::DUNNING_REASON_PREFIX)
            ) {
                return false;
            }

            $today = Carbon::now()->startOfDay();

            $remainingOpen = PlatformInvoice::query()
                ->with('license:id,grace_period_days')
                ->where('company_id', $lockedCompany->id)
                ->whereIn('status', [InvoiceStatus::Pending->value, InvoiceStatus::Overdue->value])
                ->get();

            foreach ($remainingOpen as $openInvoice) {
                $dueDate = Carbon::instance($openInvoice->due_at)->startOfDay();
                $graceDays = $openInvoice->license !== null ? max(0, (int) $openInvoice->license->grace_period_days) : 5;
                if ($today->greaterThan($dueDate->copy()->addDays($graceDays))) {
                    return false;
                }
            }

            $previousReason = $lockedCompany->status_reason;
            $lockedCompany->update([
                'administrative_status' => CompanyStatus::Active,
                'status_reason' => null,
            ]);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => $lockedCompany->id,
                'action' => 'platform.billing.dunning_auto_reactivated',
                'auditable_type' => $lockedCompany->getMorphClass(),
                'auditable_id' => (string) $lockedCompany->id,
                'old_values' => [
                    'administrative_status' => CompanyStatus::Suspended->value,
                    'status_reason' => $previousReason,
                ],
                'new_values' => [
                    'administrative_status' => CompanyStatus::Active->value,
                    'status_reason' => null,
                ],
                'created_at' => now(),
            ]);

            return true;
        });
    }

    /**
     * Persist Stage 3 invoice state and suspend an active company inside a central transaction.
     */
    protected function applySuspensionStage(PlatformInvoice $invoice, Company $company, ?User $actor): bool
    {
        return DB::connection('central')->transaction(function () use ($invoice, $company, $actor): bool {
            /** @var PlatformInvoice $lockedInvoice */
            $lockedInvoice = PlatformInvoice::where('id', $invoice->id)->lockForUpdate()->firstOrFail();
            /** @var Company $lockedCompany */
            $lockedCompany = Company::where('id', $company->id)->lockForUpdate()->firstOrFail();

            $lockedInvoice->update([
                'status' => InvoiceStatus::Overdue,
                'dunning_level' => 3,
                'last_dunning_sent_at' => now(),
            ]);

            if ($lockedCompany->administrative_status !== CompanyStatus::Active) {
                return false;
            }

            $reason = self::DUNNING_REASON_PREFIX." Suspensión automática por mora vencida ({$lockedInvoice->invoice_number})";
            $lockedCompany->update([
                'administrative_status' => CompanyStatus::Suspended,
                'status_reason' => $reason,
            ]);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => $lockedCompany->id,
                'action' => 'platform.billing.dunning_suspended',
                'auditable_type' => $lockedCompany->getMorphClass(),
                'auditable_id' => (string) $lockedCompany->id,
                'old_values' => [
                    'administrative_status' => CompanyStatus::Active->value,
                ],
                'new_values' => [
                    'administrative_status' => CompanyStatus::Suspended->value,
                    'status_reason' => $reason,
                    'invoice_number' => $lockedInvoice->invoice_number,
                ],
                'created_at' => now(),
            ]);

            return true;
        });
    }

    /**
     * Deliver dunning email to company contact email if present.
     */
    protected function dispatchNotification(Company $company, InvoiceDunningNotification $notification): void
    {
        if (trim($company->contact_email) === '') {
            return;
        }

        Notification::route('mail', trim($company->contact_email))->notify($notification);
    }
}
