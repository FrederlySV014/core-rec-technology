<?php

namespace App\Modules\Licensing\Services;

use App\Models\User;
use App\Modules\Audit\Models\CentralAuditLog;
use App\Modules\Companies\Models\Company;
use App\Modules\Licensing\Enums\BillingCycle;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Exceptions\LicenseOverlapException;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Licensing\Models\SubscriptionPlan;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PlatformLicenseService
{
    public function __construct(
        protected LicenseResolverService $licenseResolver,
        protected PlatformBillingService $billingService
    ) {}

    /**
     * Issue a new license contract for a company, validating non-overlap and module dependencies.
     *
     * @param  array{
     *     subscription_plan_id?: int|null,
     *     license_key?: string|null,
     *     plan_name: string,
     *     billing_cycle?: string|null,
     *     currency_code?: string|null,
     *     price?: float|int|string|null,
     *     discount_amount?: float|int|string|null,
     *     generate_invoice?: bool|null,
     *     mark_invoice_paid?: bool|null,
     *     administrative_status?: string|null,
     *     starts_at: string,
     *     expires_at?: string|null,
     *     grace_period_days?: int|null,
     *     max_users?: int|null,
     *     max_branches?: int|null,
     *     notes?: string|null,
     *     module_ids?: array<int, int|string>
     * }  $data
     *
     * @throws ValidationException
     */
    public function issueLicense(Company $company, array $data, ?User $actor = null): License
    {
        return DB::connection('central')->transaction(function () use ($company, $data, $actor): License {
            Company::where('id', $company->id)->lockForUpdate()->first();

            /** @var SubscriptionPlan|null $plan */
            $plan = ! empty($data['subscription_plan_id'])
                ? SubscriptionPlan::with('modules')->find((int) $data['subscription_plan_id'])
                : null;

            $startsAt = Carbon::parse($data['starts_at']);
            $expiresAt = ! empty($data['expires_at']) ? Carbon::parse($data['expires_at']) : null;
            $gracePeriodDays = isset($data['grace_period_days'])
                ? (int) $data['grace_period_days']
                : ($plan ? $plan->default_grace_days : 0);

            $adminStatus = ! empty($data['administrative_status'])
                ? LicenseAdministrativeStatus::from($data['administrative_status'])
                : LicenseAdministrativeStatus::Active;

            if (in_array($adminStatus, [LicenseAdministrativeStatus::Active, LicenseAdministrativeStatus::Suspended], true)) {
                try {
                    $this->licenseResolver->validateNoOverlap(
                        company: $company,
                        startsAt: $startsAt,
                        expiresAt: $expiresAt,
                        gracePeriodDays: $gracePeriodDays
                    );
                } catch (LicenseOverlapException $e) {
                    throw ValidationException::withMessages([
                        'starts_at' => $e->getMessage(),
                    ]);
                }
            }

            $rawModuleIds = ! empty($data['module_ids'])
                ? $data['module_ids']
                : ($plan ? $plan->modules->pluck('id')->all() : []);

            $moduleIds = $this->licenseResolver->validateModuleDependencies($rawModuleIds);

            $licenseKey = ! empty($data['license_key'])
                ? strtoupper(trim($data['license_key']))
                : $this->generateUniqueLicenseKey($company);

            $billingCycle = ! empty($data['billing_cycle'])
                ? BillingCycle::from($data['billing_cycle'])
                : ($plan ? $plan->billing_cycle : BillingCycle::Monthly);

            $currencyCode = ! empty($data['currency_code'])
                ? strtoupper(trim($data['currency_code']))
                : ($plan ? $plan->currency_code : 'PEN');

            $price = isset($data['price']) && $data['price'] !== ''
                ? max(0.0, round((float) $data['price'], 2))
                : ($plan ? (float) $plan->price : 0.0);

            $discountAmount = isset($data['discount_amount']) && $data['discount_amount'] !== ''
                ? max(0.0, round((float) $data['discount_amount'], 2))
                : 0.0;

            $license = License::create([
                'company_id' => $company->id,
                'subscription_plan_id' => $plan?->id,
                'license_key' => $licenseKey,
                'plan_name' => trim($data['plan_name']),
                'billing_cycle' => $billingCycle,
                'currency_code' => $currencyCode,
                'price' => $price,
                'discount_amount' => $discountAmount,
                'administrative_status' => $adminStatus,
                'starts_at' => $startsAt,
                'expires_at' => $expiresAt,
                'grace_period_days' => $gracePeriodDays,
                'max_users' => max(1, (int) ($data['max_users'] ?? ($plan ? $plan->default_max_users : 5))),
                'max_branches' => max(1, (int) ($data['max_branches'] ?? ($plan ? $plan->default_max_branches : 1))),
                'notes' => ! empty($data['notes']) ? trim($data['notes']) : null,
            ]);

            $license->modules()->sync($moduleIds);
            $license->load('modules');

            if (! empty($data['generate_invoice']) && $license->netPrice() > 0) {
                $this->billingService->issueInvoice(
                    company: $company,
                    data: [
                        'license_id' => $license->id,
                        'concept' => "Emisión de Licencia {$license->plan_name} ({$license->license_key})",
                        'currency_code' => $license->currency_code,
                        'total_amount' => $license->netPrice(),
                        'issued_at' => $license->starts_at->toDateString(),
                        'due_at' => Carbon::instance($license->starts_at)->addDays(7)->toDateString(),
                        'mark_as_paid' => (bool) ($data['mark_invoice_paid'] ?? false),
                    ],
                    actor: $actor
                );
            }

            /** @var list<string> $enabledModuleSlugs */
            $enabledModuleSlugs = array_values(array_map('strval', $license->modules->pluck('slug')->all()));

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => $company->id,
                'action' => 'platform.license.issued',
                'auditable_type' => $license->getMorphClass(),
                'auditable_id' => (string) $license->id,
                'new_values' => [
                    'license_key' => $license->license_key,
                    'plan_name' => $license->plan_name,
                    'billing_cycle' => $license->billing_cycle->value,
                    'currency_code' => $license->currency_code,
                    'price' => (float) $license->price,
                    'discount_amount' => (float) $license->discount_amount,
                    'administrative_status' => $license->administrative_status->value,
                    'starts_at' => $license->starts_at->toIso8601String(),
                    'expires_at' => $license->expires_at?->toIso8601String(),
                    'grace_period_days' => $license->grace_period_days,
                    'effective_ends_at' => $license->effectiveEndsAt()?->toIso8601String(),
                    'max_users' => $license->max_users,
                    'max_branches' => $license->max_branches,
                    'modules' => $enabledModuleSlugs,
                ],
                'created_at' => now(),
            ]);

            return $license;
        });
    }

    /**
     * Renew a company's license contract, automatically truncating any previous license's
     * grace period if the renewal begins during its grace window.
     *
     * @param  array{
     *     subscription_plan_id?: int|null,
     *     license_key?: string|null,
     *     plan_name?: string|null,
     *     billing_cycle?: string|null,
     *     currency_code?: string|null,
     *     price?: float|int|string|null,
     *     discount_amount?: float|int|string|null,
     *     generate_invoice?: bool|null,
     *     mark_invoice_paid?: bool|null,
     *     starts_at?: string|null,
     *     expires_at?: string|null,
     *     grace_period_days?: int|null,
     *     max_users?: int|null,
     *     max_branches?: int|null,
     *     notes?: string|null,
     *     module_ids?: array<int, int|string>
     * }  $data
     *
     * @throws ValidationException
     */
    public function renewLicense(Company $company, array $data, ?User $actor = null): License
    {
        return DB::connection('central')->transaction(function () use ($company, $data, $actor): License {
            Company::where('id', $company->id)->lockForUpdate()->first();

            /** @var License|null $latestLicense */
            $latestLicense = $company->licenses()
                ->with('modules')
                ->whereIn('administrative_status', [
                    LicenseAdministrativeStatus::Active->value,
                    LicenseAdministrativeStatus::Suspended->value,
                ])
                ->orderByDesc('starts_at')
                ->first();

            /** @var SubscriptionPlan|null $plan */
            $plan = ! empty($data['subscription_plan_id'])
                ? SubscriptionPlan::with('modules')->find((int) $data['subscription_plan_id'])
                : ($latestLicense?->subscription_plan_id ? SubscriptionPlan::with('modules')->find($latestLicense->subscription_plan_id) : null);

            $startsAt = ! empty($data['starts_at'])
                ? Carbon::parse($data['starts_at'])
                : Carbon::now();

            $expiresAt = array_key_exists('expires_at', $data)
                ? (! empty($data['expires_at']) ? Carbon::parse($data['expires_at']) : null)
                : Carbon::instance($startsAt)->addYear();

            $gracePeriodDays = isset($data['grace_period_days'])
                ? (int) $data['grace_period_days']
                : ($plan ? $plan->default_grace_days : ($latestLicense ? (int) $latestLicense->grace_period_days : 5));

            // If renewal starts during the grace period of any active license, truncate that grace period cleanly
            $activeLicenses = $company->licenses()
                ->where('administrative_status', LicenseAdministrativeStatus::Active->value)
                ->get();

            foreach ($activeLicenses as $existing) {
                $this->licenseResolver->adjustPreviousGracePeriodForRenewal($existing, $startsAt);
            }

            try {
                $this->licenseResolver->validateNoOverlap(
                    company: $company,
                    startsAt: $startsAt,
                    expiresAt: $expiresAt,
                    gracePeriodDays: $gracePeriodDays
                );
            } catch (LicenseOverlapException $e) {
                throw ValidationException::withMessages([
                    'starts_at' => $e->getMessage(),
                ]);
            }

            $rawModuleIds = isset($data['module_ids'])
                ? $data['module_ids']
                : ($plan ? $plan->modules->pluck('id')->all() : ($latestLicense ? $latestLicense->modules->pluck('id')->all() : []));

            $moduleIds = $this->licenseResolver->validateModuleDependencies($rawModuleIds);

            $planName = ! empty($data['plan_name'])
                ? trim($data['plan_name'])
                : ($plan ? $plan->name : ($latestLicense ? $latestLicense->plan_name : 'Plan Comercial Renovado'));

            $billingCycle = ! empty($data['billing_cycle'])
                ? BillingCycle::from($data['billing_cycle'])
                : ($plan ? $plan->billing_cycle : ($latestLicense ? $latestLicense->billing_cycle : BillingCycle::Monthly));

            $currencyCode = ! empty($data['currency_code'])
                ? strtoupper(trim($data['currency_code']))
                : ($plan ? $plan->currency_code : ($latestLicense ? $latestLicense->currency_code : 'PEN'));

            $price = isset($data['price']) && $data['price'] !== ''
                ? max(0.0, round((float) $data['price'], 2))
                : ($plan ? (float) $plan->price : ($latestLicense ? (float) $latestLicense->price : 0.0));

            $discountAmount = isset($data['discount_amount']) && $data['discount_amount'] !== ''
                ? max(0.0, round((float) $data['discount_amount'], 2))
                : 0.0;

            $maxUsers = isset($data['max_users'])
                ? max(1, (int) $data['max_users'])
                : ($plan ? $plan->default_max_users : ($latestLicense ? $latestLicense->max_users : 5));

            $maxBranches = isset($data['max_branches'])
                ? max(1, (int) $data['max_branches'])
                : ($plan ? $plan->default_max_branches : ($latestLicense ? $latestLicense->max_branches : 1));

            $licenseKey = ! empty($data['license_key'])
                ? strtoupper(trim($data['license_key']))
                : $this->generateUniqueLicenseKey($company);

            $newLicense = License::create([
                'company_id' => $company->id,
                'subscription_plan_id' => $plan?->id,
                'license_key' => $licenseKey,
                'plan_name' => $planName,
                'billing_cycle' => $billingCycle,
                'currency_code' => $currencyCode,
                'price' => $price,
                'discount_amount' => $discountAmount,
                'administrative_status' => LicenseAdministrativeStatus::Active,
                'starts_at' => $startsAt,
                'expires_at' => $expiresAt,
                'grace_period_days' => $gracePeriodDays,
                'max_users' => $maxUsers,
                'max_branches' => $maxBranches,
                'notes' => ! empty($data['notes']) ? trim($data['notes']) : null,
            ]);

            $newLicense->modules()->sync($moduleIds);
            $newLicense->load('modules');

            if (! empty($data['generate_invoice']) && $newLicense->netPrice() > 0) {
                $this->billingService->issueInvoice(
                    company: $company,
                    data: [
                        'license_id' => $newLicense->id,
                        'concept' => "Renovación de Licencia {$newLicense->plan_name} ({$newLicense->license_key})",
                        'currency_code' => $newLicense->currency_code,
                        'total_amount' => $newLicense->netPrice(),
                        'issued_at' => $newLicense->starts_at->toDateString(),
                        'due_at' => Carbon::instance($newLicense->starts_at)->addDays(7)->toDateString(),
                        'mark_as_paid' => (bool) ($data['mark_invoice_paid'] ?? false),
                    ],
                    actor: $actor
                );
            }

            /** @var list<string> $enabledModuleSlugs */
            $enabledModuleSlugs = array_values(array_map('strval', $newLicense->modules->pluck('slug')->all()));

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => $company->id,
                'action' => 'platform.license.renewed',
                'auditable_type' => $newLicense->getMorphClass(),
                'auditable_id' => (string) $newLicense->id,
                'old_values' => $latestLicense ? [
                    'previous_license_id' => $latestLicense->id,
                    'previous_license_key' => $latestLicense->license_key,
                ] : null,
                'new_values' => [
                    'license_key' => $newLicense->license_key,
                    'plan_name' => $newLicense->plan_name,
                    'billing_cycle' => $newLicense->billing_cycle->value,
                    'currency_code' => $newLicense->currency_code,
                    'price' => (float) $newLicense->price,
                    'discount_amount' => (float) $newLicense->discount_amount,
                    'starts_at' => $newLicense->starts_at->toIso8601String(),
                    'expires_at' => $newLicense->expires_at?->toIso8601String(),
                    'grace_period_days' => $newLicense->grace_period_days,
                    'effective_ends_at' => $newLicense->effectiveEndsAt()?->toIso8601String(),
                    'max_users' => $newLicense->max_users,
                    'max_branches' => $newLicense->max_branches,
                    'modules' => $enabledModuleSlugs,
                ],
                'created_at' => now(),
            ]);

            return $newLicense;
        });
    }

    /**
     * Update an existing license's parameters and enabled modules.
     *
     * @param  array{
     *     subscription_plan_id?: int|null,
     *     plan_name: string,
     *     billing_cycle?: string|null,
     *     currency_code?: string|null,
     *     price?: float|int|string|null,
     *     discount_amount?: float|int|string|null,
     *     starts_at: string,
     *     expires_at?: string|null,
     *     grace_period_days: int,
     *     max_users: int,
     *     max_branches: int,
     *     notes?: string|null,
     *     module_ids?: array<int, int|string>
     * }  $data
     *
     * @throws ValidationException
     */
    public function updateLicense(License $license, array $data, ?User $actor = null): License
    {
        return DB::connection('central')->transaction(function () use ($license, $data, $actor): License {
            /** @var Company $company */
            $company = $license->company;
            Company::where('id', $company->id)->lockForUpdate()->first();

            $license->loadMissing('modules');

            $startsAt = Carbon::parse($data['starts_at']);
            $expiresAt = ! empty($data['expires_at']) ? Carbon::parse($data['expires_at']) : null;
            $gracePeriodDays = max(0, (int) $data['grace_period_days']);

            if (in_array($license->administrative_status, [LicenseAdministrativeStatus::Active, LicenseAdministrativeStatus::Suspended], true)) {
                try {
                    $this->licenseResolver->validateNoOverlap(
                        company: $company,
                        startsAt: $startsAt,
                        expiresAt: $expiresAt,
                        gracePeriodDays: $gracePeriodDays,
                        excludeLicenseId: $license->id
                    );
                } catch (LicenseOverlapException $e) {
                    throw ValidationException::withMessages([
                        'starts_at' => $e->getMessage(),
                    ]);
                }
            }

            $moduleIds = $this->licenseResolver->validateModuleDependencies($data['module_ids'] ?? []);

            /** @var list<string> $oldModules */
            $oldModules = array_values(array_map('strval', $license->modules->pluck('slug')->all()));

            $oldValues = [
                'plan_name' => $license->plan_name,
                'billing_cycle' => $license->billing_cycle->value,
                'price' => (float) $license->price,
                'discount_amount' => (float) $license->discount_amount,
                'starts_at' => $license->starts_at->toIso8601String(),
                'expires_at' => $license->expires_at?->toIso8601String(),
                'grace_period_days' => $license->grace_period_days,
                'effective_ends_at' => $license->effectiveEndsAt()?->toIso8601String(),
                'max_users' => $license->max_users,
                'max_branches' => $license->max_branches,
                'modules' => $oldModules,
            ];

            $billingCycle = ! empty($data['billing_cycle'])
                ? BillingCycle::from($data['billing_cycle'])
                : $license->billing_cycle;

            $currencyCode = ! empty($data['currency_code'])
                ? strtoupper(trim($data['currency_code']))
                : $license->currency_code;

            $price = isset($data['price']) && $data['price'] !== ''
                ? max(0.0, round((float) $data['price'], 2))
                : (float) $license->price;

            $discountAmount = isset($data['discount_amount']) && $data['discount_amount'] !== ''
                ? max(0.0, round((float) $data['discount_amount'], 2))
                : (float) $license->discount_amount;

            $license->update([
                'subscription_plan_id' => array_key_exists('subscription_plan_id', $data)
                    ? (! empty($data['subscription_plan_id']) ? (int) $data['subscription_plan_id'] : null)
                    : $license->subscription_plan_id,
                'plan_name' => trim($data['plan_name']),
                'billing_cycle' => $billingCycle,
                'currency_code' => $currencyCode,
                'price' => $price,
                'discount_amount' => $discountAmount,
                'starts_at' => $startsAt,
                'expires_at' => $expiresAt,
                'grace_period_days' => $gracePeriodDays,
                'max_users' => max(1, (int) $data['max_users']),
                'max_branches' => max(1, (int) $data['max_branches']),
                'notes' => ! empty($data['notes']) ? trim($data['notes']) : null,
            ]);

            $license->modules()->sync($moduleIds);
            $license->load('modules');

            /** @var list<string> $newModules */
            $newModules = array_values(array_map('strval', $license->modules->pluck('slug')->all()));

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => $company->id,
                'action' => 'platform.license.updated',
                'auditable_type' => $license->getMorphClass(),
                'auditable_id' => (string) $license->id,
                'old_values' => $oldValues,
                'new_values' => [
                    'plan_name' => $license->plan_name,
                    'billing_cycle' => $license->billing_cycle->value,
                    'price' => (float) $license->price,
                    'discount_amount' => (float) $license->discount_amount,
                    'starts_at' => $license->starts_at->toIso8601String(),
                    'expires_at' => $license->expires_at?->toIso8601String(),
                    'grace_period_days' => $license->grace_period_days,
                    'effective_ends_at' => $license->effectiveEndsAt()?->toIso8601String(),
                    'max_users' => $license->max_users,
                    'max_branches' => $license->max_branches,
                    'modules' => $newModules,
                ],
                'created_at' => now(),
            ]);

            return $license;
        });
    }

    /**
     * Change the administrative status of a license (Active, Suspended, Cancelled, Draft).
     *
     * @throws ValidationException
     */
    public function changeStatus(License $license, LicenseAdministrativeStatus $status, ?User $actor = null): License
    {
        return DB::connection('central')->transaction(function () use ($license, $status, $actor): License {
            /** @var Company $company */
            $company = $license->company;
            Company::where('id', $company->id)->lockForUpdate()->first();

            $previousStatus = $license->administrative_status->value;

            if (in_array($status, [LicenseAdministrativeStatus::Active, LicenseAdministrativeStatus::Suspended], true)) {
                try {
                    $this->licenseResolver->validateNoOverlap(
                        company: $company,
                        startsAt: $license->starts_at,
                        expiresAt: $license->expires_at,
                        gracePeriodDays: $license->grace_period_days,
                        excludeLicenseId: $license->id
                    );
                } catch (LicenseOverlapException $e) {
                    throw ValidationException::withMessages([
                        'administrative_status' => $e->getMessage(),
                    ]);
                }
            }

            $license->update([
                'administrative_status' => $status,
            ]);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => $company->id,
                'action' => 'platform.license.status_changed',
                'auditable_type' => $license->getMorphClass(),
                'auditable_id' => (string) $license->id,
                'old_values' => [
                    'administrative_status' => $previousStatus,
                ],
                'new_values' => [
                    'administrative_status' => $status->value,
                ],
                'created_at' => now(),
            ]);

            return $license;
        });
    }

    /**
     * Update the global status of a module in the central SaaS catalog.
     * Prevents deactivating core modules or modules that have active dependents.
     *
     * @throws ValidationException
     */
    public function updateModuleStatus(Module $module, string $status, ?User $actor = null): Module
    {
        return DB::connection('central')->transaction(function () use ($module, $status, $actor): Module {
            if ($module->is_core && $status !== 'active') {
                throw ValidationException::withMessages([
                    'status' => "El módulo núcleo '{$module->name}' es obligatorio para el funcionamiento del sistema y no puede desactivarse.",
                ]);
            }

            if ($status !== 'active') {
                /** @var list<string> $activeDependents */
                $activeDependents = array_values(array_map(
                    'strval',
                    $module->dependents()->where('status', 'active')->pluck('name')->all()
                ));

                if ($activeDependents !== []) {
                    throw ValidationException::withMessages([
                        'status' => sprintf(
                            "No se puede desactivar el módulo '%s' porque los siguientes módulos activos dependen de él: %s.",
                            $module->name,
                            implode(', ', $activeDependents)
                        ),
                    ]);
                }
            }

            $previousStatus = $module->status;

            $module->update([
                'status' => $status,
            ]);

            CentralAuditLog::create([
                'user_id' => $actor?->id,
                'company_id' => null,
                'action' => 'platform.module.status_changed',
                'auditable_type' => $module->getMorphClass(),
                'auditable_id' => (string) $module->id,
                'old_values' => [
                    'slug' => $module->slug,
                    'status' => $previousStatus,
                ],
                'new_values' => [
                    'slug' => $module->slug,
                    'status' => $module->status,
                ],
                'created_at' => now(),
            ]);

            return $module;
        });
    }

    /**
     * Generate a unique license key for a company.
     */
    protected function generateUniqueLicenseKey(Company $company): string
    {
        $prefix = strtoupper(substr(preg_replace('/[^a-zA-Z0-9]/', '', $company->slug) ?: 'COMP', 0, 6));
        $year = now()->format('Y');

        do {
            $random = strtoupper(Str::random(6));
            $key = "REC-{$prefix}-{$year}-{$random}";
        } while (License::where('license_key', $key)->exists());

        return $key;
    }
}
