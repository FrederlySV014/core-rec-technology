<?php

namespace App\Modules\Licensing\Services;

use App\Modules\Companies\Models\Company;
use App\Modules\Licensing\DTOs\EffectiveLicenseResult;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Enums\LicenseValidityStatus;
use App\Modules\Licensing\Exceptions\LicenseOverlapException;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;

class LicenseResolverService
{
    /**
     * Validate that a proposed license interval [startsAt, effectiveEnd) does not overlap
     * with any existing active or suspended licenses for the same company.
     *
     * @throws LicenseOverlapException
     */
    public function validateNoOverlap(
        Company $company,
        CarbonInterface $startsAt,
        ?CarbonInterface $expiresAt,
        int $gracePeriodDays = 0,
        ?int $excludeLicenseId = null
    ): void {
        $proposedStart = Carbon::instance($startsAt);
        $proposedEnd = $expiresAt !== null
            ? Carbon::instance($expiresAt)->addDays($gracePeriodDays)
            : null;

        if ($proposedEnd !== null && $proposedEnd->lessThanOrEqualTo($proposedStart)) {
            throw new LicenseOverlapException('La fecha de vencimiento (incluyendo días de gracia) debe ser posterior a la fecha de inicio.');
        }

        $existingLicenses = $company->licenses()
            ->whereIn('administrative_status', [
                LicenseAdministrativeStatus::Active->value,
                LicenseAdministrativeStatus::Suspended->value,
            ])
            ->when($excludeLicenseId !== null, fn ($query) => $query->where('id', '!=', $excludeLicenseId))
            ->get();

        foreach ($existingLicenses as $existing) {
            $existingStart = Carbon::instance($existing->starts_at);
            $existingEnd = $existing->effectiveEndsAt();

            // Interval overlap check for half-open intervals [A, B) and [C, D):
            // Two intervals overlap if: A < D and C < B.
            $startsBeforeExistingEnds = $existingEnd === null || $proposedStart->lessThan($existingEnd);
            $existingStartsBeforeProposedEnds = $proposedEnd === null || $existingStart->lessThan($proposedEnd);

            if ($startsBeforeExistingEnds && $existingStartsBeforeProposedEnds) {
                throw new LicenseOverlapException(sprintf(
                    'El intervalo propuesto (%s a %s) se solapa con la licencia existente %s (%s a %s).',
                    $proposedStart->format('Y-m-d'),
                    $proposedEnd?->format('Y-m-d') ?? 'indefinida',
                    $existing->license_key,
                    $existingStart->format('Y-m-d'),
                    $existingEnd?->format('Y-m-d') ?? 'indefinida'
                ));
            }
        }
    }

    /**
     * If a renewal starts during a previous license's grace period, adjust the previous
     * license's grace period so it ends exactly when the new license starts.
     */
    public function adjustPreviousGracePeriodForRenewal(License $previousLicense, CarbonInterface $renewalStartsAt): License
    {
        if ($previousLicense->expires_at === null) {
            return $previousLicense;
        }

        $renewalStart = Carbon::instance($renewalStartsAt);
        $previousExpiry = Carbon::instance($previousLicense->expires_at);
        $previousEffectiveEnd = $previousLicense->effectiveEndsAt();

        // Check if renewal starts within the grace period: [expires_at, effectiveEndsAt)
        if ($previousEffectiveEnd !== null
            && $renewalStart->greaterThanOrEqualTo($previousExpiry)
            && $renewalStart->lessThan($previousEffectiveEnd)) {

            $adjustedDays = (int) ceil($previousExpiry->diffInHours($renewalStart) / 24);
            $previousLicense->grace_period_days = max(0, $adjustedDays);
            $previousLicense->effective_ends_at = $renewalStart;
            $previousLicense->save();
        }

        return $previousLicense;
    }

    /**
     * Resolve the effective license and access level at a given timestamp.
     */
    public function resolveEffectiveLicense(Company $company, ?CarbonInterface $at = null): EffectiveLicenseResult
    {
        $targetTime = $at !== null ? Carbon::instance($at) : Carbon::now();

        if ($company->relationLoaded('licenses')) {
            $activeLicenses = $company->licenses
                ->filter(fn (License $license): bool => $license->administrative_status === LicenseAdministrativeStatus::Active)
                ->values();

            $activeLicenses->loadMissing(['modules' => fn ($query) => $query->where('status', 'active')]);
        } else {
            $activeLicenses = $company->licenses()
                ->with(['modules' => fn ($query) => $query->where('status', 'active')])
                ->where('administrative_status', LicenseAdministrativeStatus::Active->value)
                ->get();
        }

        foreach ($activeLicenses as $license) {
            $start = Carbon::instance($license->starts_at);
            $expiry = $license->expires_at !== null ? Carbon::instance($license->expires_at) : null;
            $effectiveEnd = $license->effectiveEndsAt();

            // Check if targetTime falls within [starts_at, effectiveEndsAt)
            $isStarted = $targetTime->greaterThanOrEqualTo($start);
            $isNotEnded = $effectiveEnd === null || $targetTime->lessThan($effectiveEnd);

            if ($isStarted && $isNotEnded) {
                /** @var list<string> $enabledModuleSlugs */
                $enabledModuleSlugs = array_values(array_map(
                    'strval',
                    $license->modules
                        ->filter(fn (Module $module): bool => $module->status === 'active')
                        ->pluck('slug')
                        ->all()
                ));

                // Check whether it is in regular active window or grace period
                if ($expiry === null || $targetTime->lessThan($expiry)) {
                    return new EffectiveLicenseResult(
                        validityStatus: LicenseValidityStatus::Active,
                        license: $license,
                        enabledModuleSlugs: $enabledModuleSlugs,
                        isReadOnly: false
                    );
                }

                // In grace period: read-only access allowed
                return new EffectiveLicenseResult(
                    validityStatus: LicenseValidityStatus::GracePeriod,
                    license: $license,
                    enabledModuleSlugs: $enabledModuleSlugs,
                    isReadOnly: true
                );
            }
        }

        // If no matching current window, determine why: future vs expired
        $hasFuture = $activeLicenses->contains(fn ($l) => $targetTime->lessThan($l->starts_at));
        if ($hasFuture) {
            return new EffectiveLicenseResult(LicenseValidityStatus::Future);
        }

        $hasExpired = $activeLicenses->contains(fn ($l) => $l->effectiveEndsAt() !== null && $targetTime->greaterThanOrEqualTo($l->effectiveEndsAt()));
        if ($hasExpired) {
            return new EffectiveLicenseResult(LicenseValidityStatus::Expired);
        }

        return new EffectiveLicenseResult(LicenseValidityStatus::None);
    }

    /**
     * Determine whether a specific commercial module is enabled for the company at a given timestamp.
     */
    public function isModuleEnabled(Company $company, string $moduleSlug, ?CarbonInterface $at = null): bool
    {
        return $this->resolveEffectiveLicense($company, $at)->isModuleEnabled($moduleSlug);
    }

    /**
     * Resolve the temporal validity status of a single license instance at a given timestamp.
     */
    public function resolveLicenseValidityAt(License $license, ?CarbonInterface $at = null): LicenseValidityStatus
    {
        if ($license->administrative_status !== LicenseAdministrativeStatus::Active) {
            return LicenseValidityStatus::None;
        }

        $targetTime = $at !== null ? Carbon::instance($at) : Carbon::now();
        $start = Carbon::instance($license->starts_at);
        $expiry = $license->expires_at !== null ? Carbon::instance($license->expires_at) : null;
        $effectiveEnd = $license->effectiveEndsAt();

        if ($targetTime->lessThan($start)) {
            return LicenseValidityStatus::Future;
        }

        if ($effectiveEnd !== null && $targetTime->greaterThanOrEqualTo($effectiveEnd)) {
            return LicenseValidityStatus::Expired;
        }

        if ($expiry === null || $targetTime->lessThan($expiry)) {
            return LicenseValidityStatus::Active;
        }

        return LicenseValidityStatus::GracePeriod;
    }

    /**
     * Validate that all selected modules exist, are active in the central catalog,
     * include all active core modules, and satisfy their module_dependencies graph.
     *
     * @param  array<int, int|string>  $moduleIds
     * @return list<int>
     *
     * @throws ValidationException
     */
    public function validateModuleDependencies(array $moduleIds): array
    {
        $selectedIds = array_values(array_unique(array_map('intval', $moduleIds)));

        $allModules = Module::with('dependencies')->get()->keyBy('id');

        $coreModuleIds = $allModules
            ->filter(fn (Module $module): bool => $module->is_core && $module->status === 'active')
            ->keys()
            ->map(fn ($id): int => (int) $id)
            ->values()
            ->all();

        /** @var list<int> $resolvedIds */
        $resolvedIds = array_values(array_unique(array_merge($coreModuleIds, $selectedIds)));

        foreach ($resolvedIds as $moduleId) {
            /** @var Module|null $module */
            $module = $allModules->get($moduleId);

            if (! $module) {
                throw ValidationException::withMessages([
                    'module_ids' => "El módulo seleccionado (#{$moduleId}) no existe en el catálogo central.",
                ]);
            }

            if ($module->status !== 'active') {
                throw ValidationException::withMessages([
                    'module_ids' => "El módulo '{$module->name}' se encuentra inactivo en el catálogo SaaS y no puede asignarse a una licencia.",
                ]);
            }

            foreach ($module->dependencies as $dependency) {
                if (! in_array((int) $dependency->id, $resolvedIds, true)) {
                    throw ValidationException::withMessages([
                        'module_ids' => "El módulo '{$module->name}' requiere habilitar también el módulo '{$dependency->name}' ({$dependency->slug}).",
                    ]);
                }
            }
        }

        return $resolvedIds;
    }
}
